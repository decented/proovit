/**
 * Service-worker registration (architecture.md §PWA; decisions.md A-7).
 *
 * Policy: update-on-next-launch. A new service worker installs in the
 * background and activates when the app next starts — NEVER mid-session
 * (no skipWaiting, no reload-on-controllerchange), keeping saves safe.
 */

import { feel } from '@tuning/index'

export interface SwStatus {
  registered: boolean
  /** A new version is installed and will take over on next launch. */
  updateReady: boolean
}

export type OfflineFiles = 'complete' | 'incomplete' | 'unknown'

/** Ask only the worker serving this tab. A new version waiting in another
 * cache cannot vouch for the build that the family actually loaded. */
export async function checkOfflineFiles(build: string): Promise<OfflineFiles> {
  try {
    const worker = navigator.serviceWorker?.controller
    if (!worker) return 'unknown'
    const { port1, port2 } = new MessageChannel()
    return await new Promise<OfflineFiles>(resolve => {
      const timer = setTimeout(() => finish('unknown'), feel.shell.offlineCheckTimeoutMs)
      function finish(status: OfflineFiles) {
        clearTimeout(timer)
        port1.close()
        resolve(status)
      }
      port1.onmessage = ({ data }) => {
        if (data?.build !== build || typeof data.complete !== 'boolean') finish('unknown')
        else finish(data.complete ? 'complete' : 'incomplete')
      }
      port1.onmessageerror = () => finish('unknown')
      try {
        worker.postMessage('little-acres:offline-files', [port2])
      } catch {
        port2.close()
        finish('unknown')
      }
    })
  } catch {
    // Some browsers restrict access to service workers or local storage.
    return 'unknown'
  }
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
