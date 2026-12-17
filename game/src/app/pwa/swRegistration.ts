/**
 * Service-worker registration (architecture.md §PWA; decisions.md A-7).
 *
 * Policy: update-on-next-launch. A new service worker installs in the
 * background and activates when the app next starts — NEVER mid-session
 * (no skipWaiting, no reload-on-controllerchange), keeping saves safe.
 */

export interface SwStatus {
  registered: boolean
  /** A new version is installed and will take over on next launch. */
  updateReady: boolean
}

export async function registerServiceWorker(): Promise<SwStatus> {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return { registered: false, updateReady: false }
  }
  try {
    const registration = await navigator.serviceWorker.register('./sw.js')
    let updateReady = registration.waiting !== null
    registration.addEventListener('updatefound', () => {
      const installing = registration.installing
      installing?.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          // Installed behind an active controller = queued for next launch.
          updateReady = true
        }
      })
    })
    return { registered: true, updateReady }
  } catch {
    // Offline install is an enhancement; never block or bother play over it.
    return { registered: false, updateReady: false }
  }
}
