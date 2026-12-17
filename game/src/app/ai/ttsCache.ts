/**
 * IndexedDB blob cache for provider-synthesised speech clips, stored in the
 * `ttsCache` object store of the existing `little-acres` database
 * (@app/persistence/db, schema v2). Not a save: losing this store loses
 * nothing durable, it just means the next `speak()` re-synthesises.
 *
 * Cache key: a stable string built from `(stringKey, sorted slots, ttsVoice,
 * model)` — the four inputs that actually change what audio comes back.
 * Slot keys are sorted before serialising so `{a:1,b:2}` and `{b:2,a:1}`
 * (same values, different insertion order) hit the same cache entry.
 *
 * Because it is a cache and not a save: a failed read, or a database opened
 * before this store existed (`objectStoreNames` missing `ttsCache`), falls
 * through to `null` so the caller re-synthesises; a failed write is
 * swallowed so a full-quota IndexedDB never breaks speech.
 */

import { requestToPromise, STORES, transactionDone } from '@app/persistence/db'

export interface TtsCache {
  get(key: string): Promise<Blob | null>
  put(key: string, blob: Blob): Promise<void>
  clear(): Promise<void>
}

/**
 * Builds the cache key from the four inputs that determine the audio:
 * the string-catalogue key, its slot values (order-independent), the
 * configured TTS voice, and the model. Anything else about the provider
 * config (apiKey, baseUrl) does not change the audio content, so it is
 * deliberately excluded from the key.
 */
export function cacheKeyFor(
  stringKey: string,
  slots: Record<string, string | number> | undefined,
  ttsVoice: string,
  model: string,
): string {
  const sortedSlots: Record<string, string | number> = {}
  if (slots) {
    for (const k of Object.keys(slots).sort()) {
      sortedSlots[k] = slots[k]!
    }
  }
  return JSON.stringify([stringKey, sortedSlots, ttsVoice, model])
}

export function createTtsCache(db: IDBDatabase): TtsCache {
  function hasStore(): boolean {
    return db.objectStoreNames.contains(STORES.ttsCache)
  }

  async function get(key: string): Promise<Blob | null> {
    if (!hasStore()) return null
    try {
      const tx = db.transaction(STORES.ttsCache, 'readonly')
      const value = await requestToPromise<unknown>(tx.objectStore(STORES.ttsCache).get(key))
      return value instanceof Blob ? value : null
    } catch {
      // A cache read must never block speech — fall through to synthesis.
      return null
    }
  }

  async function put(key: string, blob: Blob): Promise<void> {
    if (!hasStore()) return
    try {
      const tx = db.transaction(STORES.ttsCache, 'readwrite')
      tx.objectStore(STORES.ttsCache).put(blob, key)
      await transactionDone(tx)
    } catch {
      // A cache write failure (e.g. quota) is ignored, not surfaced.
    }
  }

  async function clear(): Promise<void> {
    if (!hasStore()) return
    try {
      const tx = db.transaction(STORES.ttsCache, 'readwrite')
      tx.objectStore(STORES.ttsCache).clear()
      await transactionDone(tx)
    } catch {
      // Ignored, same rationale as `put`.
    }
  }

  return { get, put, clear }
}
