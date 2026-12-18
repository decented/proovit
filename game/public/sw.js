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
// CacheStorage is shared across the origin, including other games and
// installations under a different path on the same school server.
const SCOPE = self.registration.scope;
const CACHE_PREFIX = `little-acres:${encodeURIComponent(SCOPE)}:`;
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const MATCH = { cacheName: CACHE_NAME, ignoreSearch: true, ignoreVary: true };

self.addEventListener('install', (event) => {
  // A host can still consider yesterday's launch page fresh. Caching it
  // beside today's scripts would leave a broken farm on offline relaunch.
  // Only the files in Vite's assets directory have content-hashed names.
  const files = ['./', ...PRECACHE_MANIFEST].map(path => path.startsWith('./assets/')
    ? path : new Request(new URL(path, SCOPE), { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(files)));
});

// A page can run online even when the offline installation failed. Check
// the running build's actual files, without downloading or reading them.
async function hasOfflineFiles() {
  if (!await caches.has(CACHE_NAME)) return false;
  const files = await (await caches.open(CACHE_NAME)).keys();
  const present = new Set(files.map(file => file.url));
  return ['./', ...PRECACHE_MANIFEST].every(path => present.has(new URL(path, SCOPE).href));
}

self.addEventListener('message', (event) => {
  const reply = event.ports[0];
  if (event.data !== 'little-acres:offline-files' || !reply) return;
  event.waitUntil(hasOfflineFiles().then(
    complete => reply.postMessage({ build: CACHE_VERSION, complete }),
    () => reply.postMessage(null),
  ));
});

async function retireBuild(name) {
  if (name === CACHE_NAME) return;
  if (name.startsWith(CACHE_PREFIX)) return caches.delete(name);
  // Previous builds had no path in the cache name. Only retire a legacy
  // bundle containing our root and no files outside our installation.
  if (!/^little-acres-[0-9a-f]{12}$/.test(name)) return;
  const files = await (await caches.open(name)).keys();
  if (files.some(r => r.url === SCOPE) && files.every(r => r.url.startsWith(SCOPE))) {
    await caches.delete(name);
  }
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(names.map(retireBuild)))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (!request.url.startsWith(SCOPE)) return;
  event.respondWith(
    // ignoreVary: vite preview (and some hosts) store 'Vary: Origin', which
    // would otherwise make offline cache.match miss and break offline boot.
    caches.match(request, MATCH).then(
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
              ? caches.match('./', MATCH)
              : Response.error(),
          ),
    ),
  );
});
