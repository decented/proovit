/**
 * EvidenceStore port implementation — append-only evidence log.
 *
 * Discipline (measuring brief decisions 1, 19):
 * - `append` is a synchronous, non-throwing enqueue; flushing to IndexedDB is
 *   asynchronous and batched (`tuning.learning.evidence.evidenceFlushBatch`)
 *   so a slow disk can never stall gameplay.
 * - Failed batches return to the front of the queue and retry at the next
 *   flush (save points call `flush()`).
 * - Soft cap (`evidenceLogSoftCap`): warn via hook + console, never silently
 *   delete.
 * - Defect-log ring buffer lives in `meta` (capped at
 *   `tuning.learning.generator.defectLogMaxEntries`).
 */

import type { EvidenceStore } from '@core/ports'
import type { EvidenceRecord, ProfileId } from '@core/types'
import { learning } from '@tuning/index'
import { getMeta, putMeta, profileKeyRange, requestToPromise, STORES, transactionDone } from './db'

const DEFECT_LOG_KEY = 'defect-log'

export interface DefectEntry {
  atUtc: number
  source: string
  detail: string
}

export interface IdbEvidenceStoreOptions {
  /** Invoked (once per profile per session) when the soft cap is exceeded. */
  onSoftCapExceeded?: (profileId: ProfileId, count: number) => void
  /** Read-only tabs must not write; injected from the save store's guard. */
  isReadOnly?: () => boolean
}

export class IdbEvidenceStore implements EvidenceStore {
  private queue: EvidenceRecord[] = []
  private flushing: Promise<void> | null = null
  private flushScheduled = false
  private softCapWarned = new Set<ProfileId>()

  constructor(
    private readonly db: IDBDatabase,
    private readonly options: IdbEvidenceStoreOptions = {},
  ) {}

  // -- Append path (never blocks, never throws) -----------------------------

  append(record: EvidenceRecord): void {
    this.queue.push(record)
    if (this.queue.length >= learning.evidence.evidenceFlushBatch) {
      this.scheduleFlush()
    }
  }

  private scheduleFlush(): void {
    if (this.flushScheduled) return
    this.flushScheduled = true
    // Microtask+timeout hop keeps the enqueue call synchronous and cheap.
    setTimeout(() => {
      this.flushScheduled = false
      void this.flush()
    }, 0)
  }

  /** Drains the queue in batches; on failure re-queues and returns quietly. */
  flush(): Promise<void> {
    // Serialise concurrent flush calls.
    this.flushing = (this.flushing ?? Promise.resolve()).then(() => this.drain())
    return this.flushing
  }

  private async drain(): Promise<void> {
    while (this.queue.length > 0) {
      if (this.options.isReadOnly?.()) return // watcher tab: hold the queue, never write
      const batch = this.queue.splice(0, learning.evidence.evidenceFlushBatch)
      try {
        const tx = this.db.transaction(STORES.evidence, 'readwrite')
        const store = tx.objectStore(STORES.evidence)
        for (const record of batch) store.add(record)
        await transactionDone(tx)
      } catch (err) {
        // Retry queue: put the batch back at the front for the next save point.
        this.queue.unshift(...batch)
        await this.logDefect('evidence-flush', err instanceof Error ? err.message : String(err))
        return
      }
      await this.checkSoftCap(batch)
    }
  }

  private async checkSoftCap(batch: readonly EvidenceRecord[]): Promise<void> {
    const profileIds = new Set(batch.map((r) => r.profileId))
    for (const profileId of profileIds) {
      if (this.softCapWarned.has(profileId)) continue
      try {
        const count = await this.countForProfile(profileId)
        if (count > learning.evidence.evidenceLogSoftCap) {
          this.softCapWarned.add(profileId)
          console.warn(`[little-acres] evidence log soft cap exceeded for profile (${count} records)`)
          this.options.onSoftCapExceeded?.(profileId, count)
        }
      } catch {
        // A failed count must never disturb play.
      }
    }
  }

  // -- Reads ----------------------------------------------------------------

  async *iterate(profileId: ProfileId, fromSeq = 0): AsyncIterable<EvidenceRecord> {
    // Batched getAll keeps each IDB transaction short-lived (transactions
    // auto-close across event-loop turns, so a long-lived cursor is fragile).
    const pageSize = 200
    let from = fromSeq
    for (;;) {
      const tx = this.db.transaction(STORES.evidence, 'readonly')
      const range = IDBKeyRange.bound([profileId, from], [profileId, []])
      const page = (await requestToPromise(
        tx.objectStore(STORES.evidence).getAll(range, pageSize),
      )) as EvidenceRecord[]
      for (const record of page) yield record
      if (page.length < pageSize) return
      const last = page[page.length - 1]
      if (!last) return
      from = last.seq + 1
    }
  }

  async countForProfile(profileId: ProfileId): Promise<number> {
    const tx = this.db.transaction(STORES.evidence, 'readonly')
    return requestToPromise(tx.objectStore(STORES.evidence).count(profileKeyRange(profileId)))
  }

  async deleteForProfile(profileId: ProfileId): Promise<void> {
    // Drop queued-but-unflushed records for the profile too — delete means all.
    this.queue = this.queue.filter((r) => r.profileId !== profileId)
    const tx = this.db.transaction(STORES.evidence, 'readwrite')
    tx.objectStore(STORES.evidence).delete(profileKeyRange(profileId))
    await transactionDone(tx)
    this.softCapWarned.delete(profileId)
  }

  // -- Defect-log ring buffer (meta store) ----------------------------------

  async logDefect(source: string, detail: string): Promise<void> {
    try {
      const log = (await getMeta<DefectEntry[]>(this.db, DEFECT_LOG_KEY)) ?? []
      log.push({ atUtc: Date.now(), source, detail })
      const max = learning.generator.defectLogMaxEntries
      const trimmed = log.length > max ? log.slice(log.length - max) : log
      await putMeta(this.db, DEFECT_LOG_KEY, trimmed)
    } catch {
      // The defect log is best-effort; failure to log must never cascade.
    }
  }

  async readDefectLog(): Promise<readonly DefectEntry[]> {
    return (await getMeta<DefectEntry[]>(this.db, DEFECT_LOG_KEY)) ?? []
  }

  /** Records still waiting to be flushed (tests + shutdown checks). */
  get pendingCount(): number {
    return this.queue.length
  }
}
