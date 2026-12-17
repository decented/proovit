/**
 * PWA install offer — gentle, never a wall (platform strategy).
 *
 * The browser's `beforeinstallprompt` is captured silently at boot; the shell
 * asks `canOfferInstall()` and shows its own quiet offer (string key
 * `app.install.offer`) only AFTER the child has real progress — the
 * orchestrator decides when. Declining is final for the session.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
let captured = false

/** Call once at boot, before the browser fires the event. */
export function captureInstallPrompt(target: EventTarget = window): void {
  if (captured) return
  captured = true
  target.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault() // suppress the browser's own mini-infobar
    deferredPrompt = event as BeforeInstallPromptEvent
  })
  target.addEventListener('appinstalled', () => {
    deferredPrompt = null
  })
}

export function canOfferInstall(): boolean {
  return deferredPrompt !== null
}

/**
 * Shows the browser install prompt (only valid from a user gesture on the
 * shell's offer button). Resolves with the outcome; 'unavailable' when no
 * prompt was captured (already installed, unsupported, or already used).
 */
export async function offerInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const prompt = deferredPrompt
  if (!prompt) return 'unavailable'
  deferredPrompt = null // a captured prompt is single-use
  try {
    await prompt.prompt()
    const choice = await prompt.userChoice
    return choice.outcome
  } catch {
    return 'unavailable'
  }
}
