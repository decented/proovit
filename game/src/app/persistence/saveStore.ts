/**
 * SaveStore port implementation over the little-acres IndexedDB database.
 *
 * - `commitOutcome` is atomic: evidence append + item put in ONE transaction
 *   (architecture.md data-flow step; adaptive-retrieval D15).
 * - World/learner saves are write-then-swap envelopes with a previous-good
 *   recovery copy (db.ts).
 * - The farm can ask for persistent storage after three days. A grown-up
 *   can also ask explicitly for any world from the device check.
 * - Multi-tab: the first tab is authoritative; this store exposes
 *   `isReadOnly` and silently skips writes in read-only tabs so a second
 *   window can never corrupt the first window's save. The shell shows the
 *   friendly notice (`app.tabs.readOnly`).
 */

import { EVERYDAY_ID, EVERYDAY_KEY, isEverydayLog, type EverydayLog } from '../everyday/state'
import { isJourneyLog, type JourneyLog } from '../adventures/state'
import type { SaveStore, StorageHealth } from '@core/ports'
import type { EvidenceRecord, ItemState, LearnerState, Profile, ProfileId, WorldSave } from '@core/types'
import { feel } from '@tuning/index'
import {
  isValidLearnerState,
  isValidWorldSave,
  loadEnveloped,
  openDatabase,
  profileKeyRange,
  requestToPromise,
  STORES,
  saveEnveloped,
  stageEnvelope,
  journeyKey,
  tablePracticeKey,
  transactionDone,
} from './db'
import { removeKeeperSettings } from './practiceRegister'
import type { TabGuard } from './tabGuard'
import { acquireTabGuard } from './tabGuard'

export interface IdbSaveStoreOptions {
  /** Injectable for tests (fake-indexeddb). Defaults to the global factory. */
  factory?: IDBFactory
  /** Injectable for tests; defaults to acquiring the real guard. */
  tabGuard?: TabGuard
}

function reportedBytes(value: number | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

/** A restricted browser can throw even on property access or never answer
 * an optional check. Limit the read, never a permission prompt. */
async function checkStorage<T>(read: () => Promise<T> | undefined): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      read(),
      new Promise<undefined>(resolve => {
        timer = setTimeout(() => resolve(undefined), feel.shell.offlineCheckTimeoutMs)
      }),
    ])
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}

export class IdbSaveStore implements SaveStore {
  private constructor(
    private readonly db: IDBDatabase,
    private readonly guard: TabGuard,
  ) {}

  static async open(options: IdbSaveStoreOptions = {}): Promise<IdbSaveStore> {
    const guard = options.tabGuard ?? (await acquireTabGuard())
    const db = await openDatabase(options.factory)
    return new IdbSaveStore(db, guard)
  }

  /** True in every tab after the first — the shell shows a friendly notice. */
  get isReadOnly(): boolean {
    return this.guard.isReadOnly
  }

  onReadOnlyChange(listener: (isReadOnly: boolean) => void): () => void {
    return this.guard.subscribe(listener)
  }

  /** Read-only tabs never write; play in them is watch-only, never an error. */
  private canWrite(): boolean {
    if (this.guard.isReadOnly) {
      console.warn('[little-acres] write skipped: this tab is read-only (farm open elsewhere)')
      return false
    }
    return true
  }

  // -- Profiles -------------------------------------------------------------

  async listProfiles(): Promise<readonly Profile[]> {
    const tx = this.db.transaction(STORES.profiles, 'readonly')
    const all = await requestToPromise(tx.objectStore(STORES.profiles).getAll())
    return all as Profile[]
  }

  async putProfile(profile: Profile): Promise<void> {
    if (!this.canWrite()) return
    if (profile.profileId === EVERYDAY_ID) throw new Error('Reserved ID')
    const tx = this.db.transaction(STORES.profiles, 'readwrite')
    tx.objectStore(STORES.profiles).put(profile)
    await transactionDone(tx)
  }

  /** Cascades: world save, learner state, item states AND evidence log. */
  async deleteProfile(profileId: ProfileId): Promise<void> {
    if (!this.canWrite()) return
    const stores = [STORES.profiles, STORES.worlds, STORES.learners, STORES.items, STORES.evidence, STORES.meta]
    const tx = this.db.transaction(stores, 'readwrite')
    removeKeeperSettings(tx, profileId)
    tx.objectStore(STORES.meta).delete(tablePracticeKey(profileId))
    tx.objectStore(STORES.meta).delete(journeyKey(profileId))
    if (profileId === EVERYDAY_ID) tx.objectStore(STORES.meta).delete(EVERYDAY_KEY)
    tx.objectStore(STORES.profiles).delete(profileId)
    tx.objectStore(STORES.worlds).delete(profileId)
    tx.objectStore(STORES.learners).delete(profileId)
    tx.objectStore(STORES.items).delete(profileKeyRange(profileId))
    tx.objectStore(STORES.evidence).delete(profileKeyRange(profileId))
    await transactionDone(tx)
  }

  // -- World & learner (enveloped, recovery-point protected) ----------------

  loadWorld(profileId: ProfileId): Promise<WorldSave | null> {
    return loadEnveloped(this.db, STORES.worlds, profileId, isValidWorldSave)
  }

  async saveWorld(save: WorldSave): Promise<void> {
    if (!this.canWrite()) return
    await saveEnveloped(this.db, STORES.worlds, save.profileId, save, isValidWorldSave)
  }

  loadLearner(profileId: ProfileId): Promise<LearnerState | null> {
    return loadEnveloped(this.db, STORES.learners, profileId, isValidLearnerState)
  }

  async saveLearner(state: LearnerState): Promise<void> {
    if (!this.canWrite()) return
    await saveEnveloped(this.db, STORES.learners, state.profileId, state, isValidLearnerState)
  }

  loadJourneys(profileId: ProfileId): Promise<JourneyLog | null> {
    return loadEnveloped(this.db, STORES.meta, journeyKey(profileId),
      (v): v is JourneyLog => isJourneyLog(v) && v.profileId === profileId)
  }

  async saveJourneys(log: JourneyLog): Promise<void> {
    if (!this.canWrite()) return
    if (!isJourneyLog(log)) throw new Error('Invalid journey')
    await saveEnveloped(this.db, STORES.meta, journeyKey(log.profileId), log, isJourneyLog)
  }

  loadEveryday(): Promise<EverydayLog | null> {
    return loadEnveloped(this.db, STORES.meta, EVERYDAY_KEY, isEverydayLog)
  }

  async saveEveryday(log: EverydayLog): Promise<void> {
    if (!this.canWrite()) return
    if (!isEverydayLog(log)) throw new Error('Invalid everyday save')
    await saveEnveloped(this.db, STORES.meta, EVERYDAY_KEY, log, isEverydayLog)
  }

  // -- Item states ----------------------------------------------------------

  async loadItemStates(profileId: ProfileId): Promise<readonly ItemState[]> {
    const tx = this.db.transaction(STORES.items, 'readonly')
    const all = await requestToPromise(
      tx.objectStore(STORES.items).getAll(profileKeyRange(profileId)),
    )
    return all as ItemState[]
  }

  /**
   * Highest evidence `seq` already stored for a profile, or -1 when the log
   * is empty. Session seq MUST be seeded from this (max + 1), never from the
   * record COUNT: one failed write leaves a hole, after which count < max
   * and every later session would collide on an existing [profileId, seq]
   * key forever (commitOutcome deliberately uses `add`).
   */
  async maxEvidenceSeq(profileId: ProfileId): Promise<number> {
    const tx = this.db.transaction(STORES.evidence, 'readonly')
    const cursor = await requestToPromise(
      tx.objectStore(STORES.evidence).openCursor(profileKeyRange(profileId), 'prev'),
    )
    if (!cursor) return -1
    const key = cursor.key
    const seq = Array.isArray(key) ? key[1] : null
    return typeof seq === 'number' ? seq : -1
  }

  /**
   * Atomic: appends the evidence record and puts the item state in ONE
   * transaction — either both writes land or neither does. Uses `add` for
   * evidence so a duplicate [profileId, seq] aborts the whole transaction
   * rather than silently overwriting append-only history.
   */
  async commitOutcome(
    record: EvidenceRecord, state: ItemState | null,
    checkpoint?: { learner: LearnerState; world?: WorldSave; journeys?: JourneyLog; everyday?: EverydayLog },
  ): Promise<void> {
    if (!this.canWrite()) return
    const { learner, world, journeys, everyday } = checkpoint ?? {}
    const id = record.profileId
    if ([state, learner, world, journeys, everyday].some(value => value && value.profileId !== id)) {
      throw new Error('A learning checkpoint must belong to one keeper')
    }
    if (journeys && !isJourneyLog(journeys)) throw new Error('Invalid journey')
    if (everyday && (!isEverydayLog(everyday) || world || journeys)) throw new Error('Invalid everyday save')
    const stores: string[] = [STORES.evidence, STORES.items]
    if (learner) stores.push(STORES.learners)
    if (world) stores.push(STORES.worlds)
    if (journeys || everyday) stores.push(STORES.meta)
    const tx = this.db.transaction(stores, 'readwrite')
    const done = transactionDone(tx)
    try {
      if (state) tx.objectStore(STORES.items).put(state)
      tx.objectStore(STORES.evidence).add(record)
      if (learner) stageEnvelope(tx, STORES.learners, id, learner, isValidLearnerState)
      if (world) stageEnvelope(tx, STORES.worlds, id, world, isValidWorldSave)
      if (everyday) stageEnvelope(tx, STORES.meta, EVERYDAY_KEY, everyday, isEverydayLog)
      if (journeys) stageEnvelope(tx, STORES.meta, journeyKey(id), journeys, isJourneyLog)
    } catch (error) {
      tx.abort()
      await done.catch(() => {})
      throw error
    }
    await done
  }

  // -- Storage health -------------------------------------------------------

  async storageHealth(): Promise<StorageHealth> {
    const health: StorageHealth = {
      local: 'unavailable', persistent: null, canRequest: false, estimateBytes: null, quotaBytes: null,
    }
    // Opening a transaction checks the live connection without reading
    // keeper data, writing a test record, or claiming future writes will fit.
    const connected = await checkStorage(() =>
      transactionDone(this.db.transaction(STORES.meta, 'readonly')).then(() => true))
    if (!connected) return health
    health.local = this.isReadOnly ? 'readOnly' : 'available'
    // These are independent. An absent estimate says nothing about the
    // persistence grant or how much space is available.
    if (typeof navigator === 'undefined') return health
    try {
      health.canRequest = !this.isReadOnly && typeof navigator.storage?.persist === 'function'
    } catch { /* No request available. */ }
    const [persistent, estimate] = await Promise.all([
      checkStorage(() => navigator.storage?.persisted?.()),
      checkStorage(() => navigator.storage?.estimate?.()),
    ])
    if (typeof persistent === 'boolean') health.persistent = persistent
    health.estimateBytes = reportedBytes(estimate?.usage)
    health.quotaBytes = reportedBytes(estimate?.quota)
    return health
  }

  /** Invoke the browser directly so an adult's click keeps its user activation. */
  async requestPersistence(): Promise<boolean> {
    if (typeof navigator === 'undefined' || this.isReadOnly) return false
    try {
      return (await navigator.storage?.persist?.()) === true
    } catch {
      return false
    }
  }

  /** For the orchestrator's shutdown path and tests. */
  close(): void {
    this.db.close()
    this.guard.dispose()
  }

  /** Escape hatch for sibling app-layer services (evidence store shares the db). */
  get database(): IDBDatabase {
    return this.db
  }
}
