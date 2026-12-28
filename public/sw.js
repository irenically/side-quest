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
  if (['fellowship-of-the-cart/', 'poka-svezhee/', 'recipe-book/'].some(
    (path) => url.pathname.startsWith(base + path),
  )) return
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

const recordId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
self.addEventListener('push', (event) => {
  let payload
  try {
    payload = event.data?.json()
  } catch {
    return
  }
  const birthday = typeof payload?.birthday === 'string' && recordId.test(payload.birthday)
  const mission = typeof payload?.mission === 'string' && recordId.test(payload.mission)
  if ((!birthday && !mission) || typeof payload.body !== 'string') return
  event.waitUntil(
    self.registration.showNotification('Side Quest', {
      body: payload.body.slice(0, 120),
      icon: base + 'icon-192.png',
      tag: birthday ? 'side-quest:birthday:' + payload.birthday : 'side-quest:' + payload.mission,
      data: birthday ? { birthday: payload.birthday } : { mission: payload.mission },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const { mission, birthday } = event.notification.data ?? {}
  const target = new URL(base, self.location.origin)
  if (typeof birthday === 'string' && recordId.test(birthday)) target.searchParams.set('birthdays', '1')
  else if (typeof mission === 'string' && recordId.test(mission)) target.searchParams.set('mission', mission)
  else return
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const live = windows.find((client) => {
        const url = new URL(client.url)
        return url.pathname.startsWith(base) && url.searchParams.get('demo') !== '1'
      })
      if (live) {
        const opened = await live.navigate(target.href).catch(() => null)
        if (opened) return opened.focus()
      }
      return self.clients.openWindow(target.href)
    })(),
  )
})
