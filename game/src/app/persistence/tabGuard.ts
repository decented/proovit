/**
 * Multi-tab guard (architecture.md §Persistence): the first tab is
 * authoritative; later tabs get a read-only flag the shell surfaces as a
 * friendly notice (string key `app.tabs.readOnly` — see
 * accessibility/strings.appServices.ts).
 *
 * Primary mechanism: `navigator.locks` — the tab holding the exclusive lock
 * is the writer. A tab that misses the lock keeps a WAITING lock request
 * open, so when the writer closes it is promoted to writer (the guard
 * notifies subscribers via `setReadOnly(false)`).
 *
 * Fallback (no Web Locks, e.g. older WebViews or tests): a BroadcastChannel
 * claim protocol. Every tab claims with a random TOKEN; while claiming,
 * a tab that hears a rival claim with a LOWER token defers (backs off and
 * re-checks) — so two tabs opened inside the same claim window can never
 * both resolve primary: the lowest token wins deterministically, announces
 * `primary-here`, and everyone else resolves read-only. If the winner
 * vanished mid-claim, the deferred tab's backoff re-claim finds silence and
 * takes over. Fallback tabs are NOT promoted after the writer closes — they
 * stay read-only until reload (only the Web Locks path supports takeover).
 */

const LOCK_NAME = 'little-acres-primary'
const CHANNEL_NAME = 'little-acres-tabs'
const DEFAULT_CLAIM_TIMEOUT_MS = 250

export interface TabGuard {
  readonly isReadOnly: boolean
  /** Notifies on state change (a read-only tab may become primary if the writer closes — Web Locks path). */
  subscribe(listener: (isReadOnly: boolean) => void): () => void
  dispose(): void
}

export interface TabGuardOptions {
  /** Override for tests. */
  channelName?: string
  claimTimeoutMs?: number
  /** Force the BroadcastChannel path even when Web Locks exists (tests). */
  disableWebLocks?: boolean
}

interface ClaimMessage {
  type: 'claim'
  /** Random per-tab claim token — the LOWEST concurrent claimant wins. */
  token: string
}
interface PrimaryHereMessage {
  type: 'primary-here'
}
type TabMessage = ClaimMessage | PrimaryHereMessage

class GuardImpl implements TabGuard {
  private readOnly = false
  private listeners = new Set<(isReadOnly: boolean) => void>()
  private channel: BroadcastChannel | null = null
  private releaseLock: (() => void) | null = null
  private disposed = false

  get isReadOnly(): boolean {
    return this.readOnly
  }

  get isDisposed(): boolean {
    return this.disposed
  }

  setReadOnly(value: boolean): void {
    if (this.readOnly === value) return
    this.readOnly = value
    for (const l of this.listeners) l(value)
  }

  subscribe(listener: (isReadOnly: boolean) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  attachChannel(channel: BroadcastChannel): void {
    this.channel = channel
  }

  attachLockRelease(release: () => void): void {
    this.releaseLock = release
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.releaseLock?.()
    this.channel?.close()
    this.listeners.clear()
  }
}

function hasWebLocks(): boolean {
  return typeof navigator !== 'undefined' && 'locks' in navigator
}

function claimToken(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`
  return `${Date.now().toString(36)}-${rand}`
}

async function acquireViaWebLocks(guard: GuardImpl): Promise<boolean> {
  let granted = false
  let release: (() => void) | null = null
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await new Promise<void>((settle) => {
    navigator.locks
      .request(LOCK_NAME, { mode: 'exclusive', ifAvailable: true }, (lock) => {
        granted = lock !== null
        settle()
        // Holding the callback's promise open keeps the lock for the tab's
        // lifetime; dispose() releases it so a waiting tab can take over.
        return granted ? held : undefined
      })
      .catch(() => settle())
  })
  if (granted && release) {
    guard.attachLockRelease(release)
    return true
  }
  // Promotion path: keep a WAITING request open. When the writer tab closes
  // (or disposes), the lock is granted here and this tab becomes the writer —
  // the guard flips to writable and notifies subscribers (the shell clears
  // its read-only notice). dispose() aborts the wait / releases the lock.
  const controller = new AbortController()
  let releasePromoted: (() => void) | null = null
  const heldAfterPromotion = new Promise<void>((resolve) => {
    releasePromoted = resolve
  })
  guard.attachLockRelease(() => {
    controller.abort()
    releasePromoted?.()
  })
  navigator.locks
    .request(LOCK_NAME, { mode: 'exclusive', signal: controller.signal }, () => {
      if (guard.isDisposed) return undefined
      guard.setReadOnly(false)
      return heldAfterPromotion
    })
    .catch(() => {
      // Aborted on dispose, or Web Locks refused the waiting request — the
      // tab simply stays read-only.
    })
  return false
}

function acquireViaBroadcastChannel(guard: GuardImpl, options: TabGuardOptions): Promise<boolean> {
  if (typeof BroadcastChannel === 'undefined') {
    // No coordination primitive at all — single-context environment; be primary.
    return Promise.resolve(true)
  }
  const channel = new BroadcastChannel(options.channelName ?? CHANNEL_NAME)
  guard.attachChannel(channel)
  // Node's BroadcastChannel keeps the process alive unless unref'd.
  ;(channel as unknown as { unref?: () => void }).unref?.()

  const claimWindowMs = options.claimTimeoutMs ?? DEFAULT_CLAIM_TIMEOUT_MS
  const token = claimToken()
  let isPrimary = false
  let settled = false
  let timer: ReturnType<typeof setTimeout> | null = null

  return new Promise<boolean>((resolve) => {
    const settle = (primary: boolean): void => {
      if (settled) return
      settled = true
      isPrimary = primary
      if (timer !== null) clearTimeout(timer)
      // Announce so any tab still mid-claim resolves read-only immediately.
      if (primary) channel.postMessage({ type: 'primary-here' } satisfies PrimaryHereMessage)
      resolve(primary)
    }

    const claim = (): void => {
      if (settled) return
      timer = setTimeout(() => settle(true), claimWindowMs)
      channel.postMessage({ type: 'claim', token } satisfies ClaimMessage)
    }

    channel.onmessage = (event: MessageEvent) => {
      const msg = event.data as TabMessage
      if (msg?.type === 'primary-here') {
        // A writer exists (or just won the race): this tab is read-only.
        if (!isPrimary) settle(false)
      } else if (msg?.type === 'claim') {
        if (isPrimary) {
          channel.postMessage({ type: 'primary-here' } satisfies PrimaryHereMessage)
        } else if (!settled) {
          if (msg.token < token) {
            // Deterministic tiebreak: a rival with a lower token wins this
            // window. Back off and re-check — if the rival became primary its
            // announcement lands during the backoff; if it vanished, the
            // re-claim finds silence and this tab takes over.
            if (timer !== null) clearTimeout(timer)
            timer = setTimeout(claim, claimWindowMs)
          } else if (msg.token > token) {
            // The rival defers to us — but it may never have SEEN our claim
            // (a channel only receives messages posted after it subscribes,
            // and our claim may predate the rival's channel). Repeat the
            // claim so the tiebreak is symmetric; our settle timer is not
            // touched.
            channel.postMessage({ type: 'claim', token } satisfies ClaimMessage)
          }
        }
      }
    }
    claim()
  })
}

/**
 * Claims writer status for this tab. Resolves quickly (Web Locks is
 * immediate; the fallback waits one claim window, or a little longer under
 * a simultaneous-open race) — call once at boot, before the save store
 * accepts writes.
 */
export async function acquireTabGuard(options: TabGuardOptions = {}): Promise<TabGuard> {
  const guard = new GuardImpl()
  const primary =
    !options.disableWebLocks && hasWebLocks()
      ? await acquireViaWebLocks(guard)
      : await acquireViaBroadcastChannel(guard, options)
  guard.setReadOnly(!primary)
  return guard
}
