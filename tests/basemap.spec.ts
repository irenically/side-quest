import { expect, test } from '@playwright/test'

const tileJSON = 'https://tiles.openfreemap.org/planet'

test('switches the styled online map to the demo while preserving pins and preference', async ({ page }) => {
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
  await page.goto('./')
  const pin = page.getByRole('button', { name: 'Operation: Caffeine', exact: true })
  await expect(pin).toBeVisible()
  await expect(page.locator('.map-frame')).toHaveAttribute('data-map', 'real')
  await expect(page.getByText('OpenFreeMap · OpenStreetMap')).toBeVisible()
  await page.getByRole('button', { name: 'Show demo map' }).click()
  await expect(pin).toBeVisible()
  await expect(page.locator('.map-frame')).toHaveAttribute('data-map', 'demo')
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
