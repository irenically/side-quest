import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, test, vi } from 'vitest'

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')
const id = 'e136df5a-2085-4b4f-9eb6-e6b9e29d87cb'
const origin = 'https://irenically.github.io'

function loadWorker(urls: string[] = []) {
  const handlers = new Map<string, (event: unknown) => void>()
  const showNotification = vi.fn().mockResolvedValue(undefined)
  const focus = vi.fn()
  const navigate = vi.fn().mockResolvedValue({ focus })
  const openWindow = vi.fn()
  runInNewContext(source, {
    URL,
    self: {
      registration: { scope: origin + '/side-quest/', showNotification },
      SIDE_QUEST_ASSETS: { revision: 'test', assets: [] },
      importScripts() {},
      addEventListener: (type: string, callback: (event: unknown) => void) => handlers.set(type, callback),
      location: { origin },
      clients: { matchAll: async () => urls.map((url) => ({ url, navigate })), openWindow },
    },
  })
  return { handlers, showNotification, navigate, focus, openWindow }
}

test('shows a notification with a mission tag and ignores malformed payloads', async () => {
  const { handlers, showNotification } = loadWorker()
  const waitUntil = vi.fn()
  handlers.get('push')?.({ data: { json: () => ({ mission: id, body: 'New side quest' }) }, waitUntil })
  await waitUntil.mock.calls[0][0]
  expect(showNotification).toHaveBeenCalledWith(
    'Side Quest',
    expect.objectContaining({ body: 'New side quest', tag: 'side-quest:' + id, data: { mission: id } }),
  )
  handlers.get('push')?.({
    data: { json: () => ({ mission: '//elsewhere.invalid', body: 'bad' }) },
    waitUntil,
  })
  expect(showNotification).toHaveBeenCalledTimes(1)
})

test('notification clicks navigate to a same-origin mission and leave the demo tab alone', async () => {
  const { handlers, navigate, focus, openWindow } = loadWorker([
    origin + '/side-quest/?demo=1',
    origin + '/side-quest/#/crew',
  ])
  const waitUntil = vi.fn()
  handlers.get('notificationclick')?.({ notification: { close() {}, data: { mission: id } }, waitUntil })
  await waitUntil.mock.calls[0][0]
  expect(navigate).toHaveBeenCalledWith(origin + '/side-quest/?mission=' + id)
  expect(focus).toHaveBeenCalled()
  expect(openWindow).not.toHaveBeenCalled()
})

test('birthday notification clicks link to the shared birthday list', async () => {
  const { handlers, showNotification, openWindow } = loadWorker()
  const waitUntil = vi.fn()
  handlers.get('push')?.({ data: { json: () => ({ birthday: id, body: 'Birthday coming up' }) }, waitUntil })
  await waitUntil.mock.calls[0][0]
  expect(showNotification).toHaveBeenCalledWith(
    'Side Quest',
    expect.objectContaining({ tag: 'side-quest:birthday:' + id, data: { birthday: id } }),
  )
  handlers.get('notificationclick')?.({ notification: { close() {}, data: { birthday: id } }, waitUntil })
  await waitUntil.mock.calls[1][0]
  expect(openWindow).toHaveBeenCalledWith(origin + '/side-quest/?birthdays=1')
})
