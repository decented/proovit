/**
 * SaveStore port implementation over the little-acres IndexedDB database.
 *
 * - `commitOutcome` is atomic: evidence append + item put in ONE transaction
 *   (architecture.md data-flow step; adaptive-retrieval D15).
 * - World/learner saves are write-then-swap envelopes with a previous-good
 *   recovery copy (db.ts).
 * - `requestPersistence` is gentle and only ever called by the orchestrator
 *   once a profile has ≥ 3 game-days (never a wall, never repeated nagging).
 * - Multi-tab: the first tab is authoritative; this store exposes
 *   `isReadOnly` and silently skips writes in read-only tabs so a second
 *   window can never corrupt the first window's save. The shell shows the
 *   friendly notice (`app.tabs.readOnly`).
 */

import type { SaveStore } from '@core/ports'
import type { EvidenceRecord, ItemState, LearnerState, Profile, ProfileId, WorldSave } from '@core/types'
import {
  isValidLearnerState,
  isValidWorldSave,
  loadEnveloped,
  openDatabase,
  profileKeyRange,
  requestToPromise,
  STORES,
  saveEnveloped,
  tablePracticeKey,
  transactionDone,
} from './db'
import type { TabGuard } from './tabGuard'
import { acquireTabGuard } from './tabGuard'

export interface IdbSaveStoreOptions {
  /** Injectable for tests (fake-indexeddb). Defaults to the global factory. */
  factory?: IDBFactory
  /** Injectable for tests; defaults to acquiring the real guard. */
  tabGuard?: TabGuard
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
    const tx = this.db.transaction(STORES.profiles, 'readwrite')
    tx.objectStore(STORES.profiles).put(profile)
    await transactionDone(tx)
  }

  /** Cascades: world save, learner state, item states AND evidence log. */
  async deleteProfile(profileId: ProfileId): Promise<void> {
    if (!this.canWrite()) return
    const stores = [STORES.profiles, STORES.worlds, STORES.learners, STORES.items, STORES.evidence, STORES.meta]
    const tx = this.db.transaction(stores, 'readwrite')
    tx.objectStore(STORES.meta).delete(tablePracticeKey(profileId))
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
  async commitOutcome(record: EvidenceRecord, state: ItemState | null): Promise<void> {
    if (!this.canWrite()) return
    const tx = this.db.transaction([STORES.evidence, STORES.items], 'readwrite')
    if (state) tx.objectStore(STORES.items).put(state)
    tx.objectStore(STORES.evidence).add(record)
    await transactionDone(tx)
  }

  // -- Storage health -------------------------------------------------------

  async storageHealth(): Promise<{ persistent: boolean; estimateBytes: number | null }> {
    if (typeof navigator === 'undefined' || !navigator.storage) {
      return { persistent: false, estimateBytes: null }
    }
    let persistent = false
    let estimateBytes: number | null = null
    try {
      persistent = (await navigator.storage.persisted?.()) ?? false
    } catch {
      // Health checks must never throw into gameplay.
    }
    try {
      const estimate = await navigator.storage.estimate?.()
      estimateBytes = estimate?.usage ?? null
    } catch {
      // Ditto.
    }
    return { persistent, estimateBytes }
  }

  /**
   * Gentle persistent-storage request. The orchestrator calls this exactly
   * once a profile reaches ≥ 3 game-days (architecture.md: "never a wall").
   * The browser may show its own prompt; we never add one of our own.
   */
  async requestPersistence(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false
    try {
      return await navigator.storage.persist()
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
