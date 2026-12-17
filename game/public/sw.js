/**
 * Little Acres service worker — offline-first precache, hand-rolled.
 *
 * PRECACHE_MANIFEST is injected by scripts/build-sw-manifest.mjs after
 * `vite build` (it stays empty during dev, where the SW is not registered).
 * Strategy: precache the whole static bundle on install; serve cache-first;
 * a new SW version waits until the next launch so an update can never
 * interrupt a play session. No runtime network dependency, no analytics,
 * no external requests of any kind.
 */

/* eslint-disable no-undef */
const PRECACHE_MANIFEST = self.__PRECACHE_MANIFEST || [];
const CACHE_VERSION = self.__CACHE_VERSION || 'dev';
const CACHE_NAME = `little-acres-${CACHE_VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(['./', ...PRECACHE_MANIFEST])),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // never fetch cross-origin
  event.respondWith(
    // ignoreVary: vite preview (and some hosts) store 'Vary: Origin', which
    // would otherwise make offline cache.match miss and break offline boot.
    caches.match(request, { ignoreSearch: true, ignoreVary: true }).then(
      (cached) =>
        cached ??
        fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() =>
            // Only navigations fall back to the shell — never scripts/assets,
            // which must fail loudly rather than receive text/html.
            request.mode === 'navigate'
              ? caches.match('./', { ignoreSearch: true, ignoreVary: true })
              : Response.error(),
          ),
    ),
  );
});
