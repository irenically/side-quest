import { expect, test } from '@playwright/test'

test('the built app reloads offline with its world and map worker', async ({ page, context }) => {
  test.skip(!process.env.SIDE_QUEST_PWA, 'Requires the production build and service worker')
  await page.goto('./')
  const pin = page.getByRole('button', { name: 'Operation: Caffeine', exact: true })
  await expect(pin).toBeVisible()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  const original = await pin.boundingBox()
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click()
  await expect.poll(async () => Math.abs((await pin.boundingBox())!.x - original!.x)).toBeGreaterThan(10)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Vice District' })).toBeVisible()
  await expect(pin).toBeVisible()
  await expect(page.getByText('OFFLINE MODE')).toBeVisible()
  await page.getByRole('button', { name: 'My location' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Connect to the internet' })).toBeVisible()
})
