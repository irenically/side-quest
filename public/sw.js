const base = new URL(self.registration.scope).pathname
self.importScripts(base + 'sw-assets.js')
const { revision, assets } = self.SIDE_QUEST_ASSETS
const cachePrefix = 'side-quest-shell-' + base + ':'
const cacheName = cachePrefix + revision
const shell = ['', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'nova.webp'].map(
  (path) => base + path,
)
const precached = new Set([...shell, ...assets])
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      await cache.addAll([...precached])
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(cachePrefix) && key !== cacheName) await caches.delete(key)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' }).catch(
        async () => (await caches.match(base, { cacheName })) || Response.error(),
      ),
    )
  } else if (precached.has(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(cacheName)
        // Module requests carry an Origin header. These known, same-origin files
        // have identical content across request modes.
        return (await cache.match(url.pathname, { ignoreVary: true })) || fetch(event.request)
      })(),
    )
  }
})
