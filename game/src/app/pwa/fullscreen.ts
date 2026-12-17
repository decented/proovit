/**
 * Fullscreen helper (architecture.md §PWA): explicit toggle only — the game
 * never forces fullscreen. On exit (e.g. system gesture), the shell shows
 * the quiet "return to fullscreen" chip (`common.fullscreen.return`) via
 * `onFullscreenChange`.
 */

export function isFullscreen(doc: Document = document): boolean {
  return doc.fullscreenElement !== null
}

export async function enterFullscreen(
  el: HTMLElement = document.documentElement,
): Promise<boolean> {
  if (!el.requestFullscreen) return false
  try {
    await el.requestFullscreen({ navigationUI: 'hide' })
    return true
  } catch {
    return false // denial is fine; play continues windowed
  }
}

export async function exitFullscreen(doc: Document = document): Promise<void> {
  if (doc.fullscreenElement && doc.exitFullscreen) {
    try {
      await doc.exitFullscreen()
    } catch {
      // Ignore — nothing depends on leaving fullscreen succeeding.
    }
  }
}

/** Subscribes to fullscreen changes; returns an unsubscribe function. */
export function onFullscreenChange(
  listener: (fullscreen: boolean) => void,
  doc: Document = document,
): () => void {
  const handler = (): void => listener(isFullscreen(doc))
  doc.addEventListener('fullscreenchange', handler)
  return () => doc.removeEventListener('fullscreenchange', handler)
}
