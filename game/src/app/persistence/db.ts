/**
 * IndexedDB database "little-acres" — stores per docs/architecture.md.
 *
 * | Store      | Key                      | Content                                   |
 * |------------|--------------------------|-------------------------------------------|
 * | `profiles` | profileId                | `Profile`                                 |
 * | `worlds`   | profileId                | `Envelope<WorldSave>` (current + previous)|
 * | `learners` | profileId                | `Envelope<LearnerState>`                  |
 * | `items`    | [profileId, cueItemId]   | `ItemState`                               |
 * | `evidence` | [profileId, seq]         | `EvidenceRecord`, append-only             |
 * | `meta`     | key                      | schema versions, defect-log ring, misc    |
 * | `ttsCache` | cache key (string)       | `Blob` — synthesised speech clip, BYOK    |
 *
 * Versioning: the IDB version IS the save schema version. Migrations are
 * forward-only and registered per target version; records whose own
 * `schemaVersion` is newer than ours are preserved untouched, never dropped
 * (measuring brief decision 19).
 *
 * `ttsCache` (v2, @app/ai/ttsCache) is the one store that isn't a save: it's
 * a disposable cache of provider-synthesised speech clips, keyed by an
 * out-of-line string key (no `keyPath` — the key is passed explicitly on
 * `get`/`put`), never wrapped in the current/previous envelope below.
 *
 * Integrity: worlds/learners are wrapped in a `{current, previous}` envelope.
 * Saves are write-then-swap (the last valid current becomes previous); loads
 * validate and fall back to the previous-good copy on parse/validation failure.
 */

import type { LearnerState, ProfileId, WorldSave } from '@core/types'
import { MAX_FARM_PATHS } from '@core/farmLayout'
import { validGarden } from '@core/session/garden'

export const DB_NAME = 'little-acres'

/** The save schema version — also the IndexedDB database version. */
export const SAVE_SCHEMA_VERSION = 2

export const STORES = {
  profiles: 'profiles',
  worlds: 'worlds',
  learners: 'learners',
  items: 'items',
  evidence: 'evidence',
  meta: 'meta',
  ttsCache: 'ttsCache',
} as const

export type StoreName = (typeof STORES)[keyof typeof STORES]

/** Write-then-swap envelope for worlds/learners. */
export interface Envelope<T> {
  profileId: ProfileId
  /** Schema version the CURRENT copy was written at. */
  schemaVersion: number
  current: T
  /** The previous known-good copy — the recovery point. */
  previous: T | null
}

// ---------------------------------------------------------------------------
// Migrations — forward-only. `migrations[n]` upgrades version n-1 → n.
// Adding schema version 2 means: bump SAVE_SCHEMA_VERSION, add migrations[2].
// ---------------------------------------------------------------------------

type Migration = (db: IDBDatabase, tx: IDBTransaction) => void

const migrations: Record<number, Migration> = {
  1: (db) => {
    db.createObjectStore(STORES.profiles, { keyPath: 'profileId' })
    db.createObjectStore(STORES.worlds, { keyPath: 'profileId' })
    db.createObjectStore(STORES.learners, { keyPath: 'profileId' })
    db.createObjectStore(STORES.items, { keyPath: ['profileId', 'cueItemId'] })
    db.createObjectStore(STORES.evidence, { keyPath: ['profileId', 'seq'] })
    db.createObjectStore(STORES.meta, { keyPath: 'key' })
  },
  2: (db) => {
    // Out-of-line keys: the cache key is passed explicitly to get/put rather
    // than read off the stored value (a Blob has no key field to read).
    db.createObjectStore(STORES.ttsCache)
  },
}

// ---------------------------------------------------------------------------
// Promise helpers over the IDB event API
// ---------------------------------------------------------------------------

export function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'))
  })
}

export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
  })
}

/**
 * Key range covering every composite key beginning with `profileId`.
 * Array keys sort after strings/numbers, so `[id, []]` is an upper bound
 * above any `[id, string]` or `[id, number]` key.
 */
export function profileKeyRange(profileId: ProfileId): IDBKeyRange {
  return IDBKeyRange.bound([profileId], [profileId, []])
}

// ---------------------------------------------------------------------------
// Open
// ---------------------------------------------------------------------------

/** Injectable factory so tests run on fake-indexeddb; defaults to the global. */
export function openDatabase(factory?: IDBFactory): Promise<IDBDatabase> {
  const idb = factory ?? (typeof indexedDB !== 'undefined' ? indexedDB : null)
  if (!idb) {
    return Promise.reject(new Error('IndexedDB is not available in this environment'))
  }
  return new Promise((resolve, reject) => {
    const req = idb.open(DB_NAME, SAVE_SCHEMA_VERSION)
    req.onupgradeneeded = (event) => {
      const db = req.result
      const tx = req.transaction
      if (!tx) return
      // Forward-only: run each migration step from oldVersion+1 up to target.
      for (let v = event.oldVersion + 1; v <= SAVE_SCHEMA_VERSION; v++) {
        migrations[v]?.(db, tx)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Failed to open little-acres database'))
    req.onblocked = () => {
      // Another tab holds an OLDER version of this database open (a stale
      // tab from before a code update, still on v1 while this tab wants v2)
      // — distinct from `tabGuard.ts`'s application-level read-only lock,
      // which only arbitrates between tabs already on the SAME version. IDB
      // will not run the upgrade until that other connection closes, and the
      // previous no-op handler here left the promise permanently pending: a
      // genuinely stale or crashed tab meant `openDatabase()` — and every
      // caller awaiting it, including `startGame`'s own boot sequence —
      // never settled at all, with nothing in the console to explain why.
      // Reject instead, same shape as this function's other rejections
      // above: a caller-visible Error the boot sequence fails fast on,
      // rather than a silent, undiagnosable hang.
      reject(new Error('IndexedDB upgrade blocked: another tab has an older version open'))
    }
  })
}

// ---------------------------------------------------------------------------
// Load validation — structural checks, deliberately shallow. Their job is to
// catch corruption (truncated JSON structures, wrong shapes), not to be a
// full schema validator.
// ---------------------------------------------------------------------------

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/**
 * `typeof NaN === 'number'`, so a bare typeof check waves NaN and Infinity
 * straight through — and this store uses structured clone, not JSON, so a
 * NaN written once survives and is reloaded for ever. Downstream that meant
 * `visitorCountFor` returning undefined and a child sent to an empty value
 * box, which the payments module guarantees can never happen. Rejecting the
 * record here means the previous-good copy is loaded instead.
 */
function isRealNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

/** Shared by local loads and keeper-file restores. Reject broken geometry
 * before the renderer or path planner tries to walk a corrupt segment. */
function isFarmLayout(v: unknown): boolean {
  const coordinate = (n: unknown) => isRealNumber(n) && Math.abs(n) <= 32
  const point = (p: unknown) => isRecord(p) && coordinate(p.x) && coordinate(p.z)
  const homes = ['goat', 'chicken', 'rabbit', 'sheep', 'donkey', 'guinea-pig', 'duck']
  return isRecord(v) && v.version === 1 && isRecord(v.homes)
    && Object.entries(v.homes).every(([key, at]) => homes.includes(key) && point(at))
    && Array.isArray(v.paths) && v.paths.length <= MAX_FARM_PATHS
    && v.paths.every(path => isRecord(path) && point(path.from) && point(path.to))
}

export function isValidWorldSave(v: unknown): v is WorldSave {
  if (!isRecord(v)) return false
  return (
    isRealNumber(v['schemaVersion']) &&
    typeof v['profileId'] === 'string' &&
    isRecord(v['dayState']) &&
    isRecord(v['wallet']) &&
    isRecord(v['inventory']) &&
    (v.farmLayout === undefined || isFarmLayout(v.farmLayout)) &&
    (v.garden === undefined || validGarden(v.garden)) &&
    Array.isArray(v['animals']) &&
    isRecord(v['habitatCleanliness']) &&
    // The whole economy indexes tables by star rating; anything outside 1..5
    // (or fractional) reads off the end of them.
    isRealNumber(v['reputationStars']) &&
    Number.isInteger(v['reputationStars']) &&
    v['reputationStars'] >= 1 &&
    v['reputationStars'] <= 5 &&
    Array.isArray(v['unlockedSpecies']) &&
    Array.isArray(v['totalsHistory']) &&
    isRealNumber(v['lastPlayedUtc'])
  )
}

export function isValidLearnerState(v: unknown): v is LearnerState {
  if (!isRecord(v)) return false
  return (
    typeof v['schemaVersion'] === 'number' &&
    typeof v['profileId'] === 'string' &&
    isRecord(v['atoms']) &&
    isRecord(v['strategies']) &&
    isRecord(v['access']) &&
    isRecord(v['latencyBaselines']) &&
    typeof v['discoveryComplete'] === 'boolean'
  )
}

// ---------------------------------------------------------------------------
// Enveloped load/save (write-then-swap + previous-good recovery)
// ---------------------------------------------------------------------------

/**
 * Loads an enveloped value, preferring `current`, falling back to the
 * `previous` recovery copy when `current` fails validation. Records written
 * by a NEWER schema than ours are returned as-is and never rewritten
 * (forward-only migration; unknown-newer data is preserved untouched).
 */
export async function loadEnveloped<T>(
  db: IDBDatabase,
  store: StoreName,
  profileId: ProfileId,
  validate: (v: unknown) => v is T,
): Promise<T | null> {
  const tx = db.transaction(store, 'readonly')
  const raw = await requestToPromise(tx.objectStore(store).get(profileId))
  if (!raw || !isRecord(raw)) return null
  const envelope = raw as unknown as Envelope<unknown>
  if (validate(envelope.current)) return envelope.current
  if (validate(envelope.previous)) return envelope.previous
  return null
}

/**
 * Write-then-swap: the last valid `current` becomes `previous` in the same
 * readwrite transaction, so there is always at most one write between the
 * player and a known-good recovery point.
 */
export async function saveEnveloped<T>(
  db: IDBDatabase,
  store: StoreName,
  profileId: ProfileId,
  value: T,
  validate: (v: unknown) => v is T,
): Promise<void> {
  const tx = db.transaction(store, 'readwrite')
  stageEnvelope(tx, store, profileId, value, validate)
  await transactionDone(tx)
}

/** Enqueue on a caller-owned transaction, alongside the evidence append.
 * Keep the callback in the request's active transaction, including on WebKit. */
export function stageEnvelope<T>(
  tx: IDBTransaction,
  store: StoreName,
  key: string,
  value: T,
  validate: (v: unknown) => v is T,
): void {
  const os = tx.objectStore(store)
  const read = os.get(key)
  read.onsuccess = () => {
    try {
      const raw = read.result as Envelope<unknown> | undefined
      let previous: T | null = null
      if (raw && isRecord(raw)) {
        if (validate(raw.current)) previous = raw.current
        else if (validate(raw.previous)) previous = raw.previous
      }
      os.put({
        ...(store === STORES.meta ? { key } : { profileId: key }),
        schemaVersion: SAVE_SCHEMA_VERSION, current: value, previous,
      })
    } catch {
      // A synchronous error (e.g. a value which cannot be cloned) must also
      // roll back the evidence and any other stores in this transaction.
      tx.abort()
    }
  }
}

// ---------------------------------------------------------------------------
// Meta store helpers
// ---------------------------------------------------------------------------

export interface MetaEntry<T = unknown> {
  key: string
  value: T
}

export const journeyKey = (profileId: string): string => 'journey.' + profileId
export const tablePracticeKey = (profileId: string): string => 'tablePractice.' + profileId

export async function getMeta<T>(db: IDBDatabase, key: string): Promise<T | null> {
  const tx = db.transaction(STORES.meta, 'readonly')
  const entry = (await requestToPromise(tx.objectStore(STORES.meta).get(key))) as
    | MetaEntry<T>
    | undefined
  return entry ? entry.value : null
}

export async function putMeta<T>(db: IDBDatabase, key: string, value: T): Promise<void> {
  const tx = db.transaction(STORES.meta, 'readwrite')
  tx.objectStore(STORES.meta).put({ key, value } satisfies MetaEntry<T>)
  await transactionDone(tx)
}

// ---------------------------------------------------------------------------
// AI provider config (BYOK) — same profile-independent meta store as the
// parent PIN hash and display currency, never localStorage. The shape is
// validated by the provider store built on top (@app/ai/providerStore); here
// it is opaque, exactly like every other meta value.
// ---------------------------------------------------------------------------

const AI_CONFIG_KEY = 'aiConfig'
const AI_CAPABILITIES_KEY = 'aiCapabilities'

export function getAiConfig(db: IDBDatabase): Promise<unknown | null> {
  return getMeta<unknown>(db, AI_CONFIG_KEY)
}

export function setAiConfig(db: IDBDatabase, config: unknown): Promise<void> {
  return putMeta(db, AI_CONFIG_KEY, config)
}

export function getAiCapabilities(db: IDBDatabase): Promise<unknown | null> {
  return getMeta<unknown>(db, AI_CAPABILITIES_KEY)
}

export function setAiCapabilities(db: IDBDatabase, caps: unknown): Promise<void> {
  return putMeta(db, AI_CAPABILITIES_KEY, caps)
}
