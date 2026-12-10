import { expect, test, type Page } from '@playwright/test'

const tileJSON = 'https://tiles.openfreemap.org/planet'

async function mockTiles(page: Page) {
  await page.route(tileJSON, (route) =>
    route.fulfill({
      json: {
        tilejson: '3.0.0',
        tiles: ['https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf'],
        attribution: 'OpenFreeMap · OpenStreetMap',
        minzoom: 0,
        maxzoom: 14,
      },
    }),
  )
  await page.route('https://tiles.openfreemap.org/test/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/x-protobuf', body: Buffer.alloc(0) }),
  )
}

test('switches the styled online map to the demo while preserving pins and preference', async ({ page }) => {
  await mockTiles(page)
  await page.goto('./')
  const pin = page.getByRole('button', { name: 'Operation: Caffeine', exact: true })
  await expect(pin).toBeVisible()
  await expect(page.locator('.map-frame')).toHaveAttribute('data-map', 'real')
  await expect(page.getByText('OpenFreeMap · OpenStreetMap')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'World map' })).toBeVisible()
  await expect(page.locator('.world-heading')).not.toContainText('MIAMI, FL')
  await page.getByRole('button', { name: 'Show demo map' }).click()
  await expect(pin).toBeVisible()
  await expect(page.locator('.map-frame')).toHaveAttribute('data-map', 'demo')
  await expect(page.locator('.world-heading')).toContainText('MIAMI, FL')
  await page.reload()
  await expect(page.locator('.map-frame')).toHaveAttribute('data-map', 'demo')
  await expect(pin).toBeVisible()
})

test('falls back to the bundled map when the tile service fails', async ({ page }) => {
  await page.route(tileJSON, (route) => route.fulfill({ status: 503, body: 'Unavailable' }))
  await page.goto('./')
  await expect(page.getByRole('button', { name: 'Show real map' })).toHaveText('Offline map')
  await expect(page.getByRole('button', { name: 'Operation: Caffeine', exact: true })).toBeVisible()
})

test('locates the player only on request, centers the real map, and leaves coordinates out of storage', async ({
  page,
  context,
}) => {
  await mockTiles(page)
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 48.85366, longitude: 2.34952, accuracy: 40 })
  await page.addInitScript(() => {
    const getPosition = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation)
    navigator.geolocation.getCurrentPosition = (...args) => {
      document.documentElement.dataset.locationRequested = 'yes'
      return getPosition(...args)
    }
    navigator.geolocation.watchPosition = () => {
      throw new Error('Location tracking should not start')
    }
  })
  await page.goto('./')
  const locate = page.getByRole('button', { name: 'My location' })
  const marker = page.getByRole('img', { name: 'Your location' })
  await expect(locate).toBeEnabled()
  await expect(page.locator('html')).not.toHaveAttribute('data-location-requested', 'yes')
  await expect(marker).toHaveCount(0)
  await locate.click()
  await expect(page.locator('html')).toHaveAttribute('data-location-requested', 'yes')
  await expect(marker).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Your area' })).toBeVisible()
  await expect(page.locator('.world-heading')).not.toContainText('MIAMI')
  await expect
    .poll(async () => {
      const dot = await marker.boundingBox()
      const map = await page.locator('.map-canvas').boundingBox()
      if (!dot || !map) return Infinity
      return Math.hypot(
        dot.x + dot.width / 2 - map.x - map.width / 2,
        dot.y + dot.height / 2 - map.y - map.height / 2,
      )
    })
    .toBeLessThan(8)
  const stored = await page.evaluate(() => JSON.stringify(localStorage))
  expect(stored).not.toContain('48.85366')
  expect(stored).not.toContain('2.34952')
  await page.getByRole('button', { name: 'Center on Miami' }).click()
  await expect(page.getByRole('heading', { name: 'World map' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Operation: Caffeine', exact: true })).toBeVisible()
})

test('explains location denial and keeps the map available', async ({ page }) => {
  await mockTiles(page)
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_success, error) => {
      error?.({ code: 1, message: 'denied', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 })
    }
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'My location' }).click()
  await expect(page.getByText('Location access is blocked.', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Operation: Caffeine', exact: true })).toBeVisible()
})

test('the crosshair retries the real map after the initial tile outage', async ({ page, context }) => {
  await page.route(tileJSON, (route) => route.fulfill({ status: 503, body: 'Unavailable' }))
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 55.7558, longitude: 37.6173, accuracy: 50 })
  await page.goto('./')
  await expect(page.locator('.map-frame')).toHaveAttribute('data-map', 'demo')
  await page.unroute(tileJSON)
  await mockTiles(page)
  await page.getByRole('button', { name: 'My location' }).click()
  await expect(page.locator('.map-frame')).toHaveAttribute('data-map', 'real')
  await expect(page.getByRole('img', { name: 'Your location' })).toBeVisible()
})
