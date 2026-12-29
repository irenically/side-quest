import { expect, test } from '@playwright/test'

test('opens the recipe book in Side Quest without an iframe', async ({ page }) => {
  await page.goto('./?home=recipes')

  const recipeBook = page.locator('.recipe-book-shadow')
  await expect(recipeBook.getByRole('heading', { name: 'Книга рецептов' })).toBeVisible()
  await expect(recipeBook).toHaveCSS('background-color', 'rgb(19, 16, 24)')
  await expect(page.locator('iframe[title="Recipe book"]')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Map' })).toHaveCount(1)

  await page.evaluate(() => document.documentElement.setAttribute('data-mui-color-scheme', 'light'))
  await expect(recipeBook).toHaveCSS('background-color', 'rgb(249, 240, 247)')
})

test('opens the shopping list in Side Quest without an iframe', async ({ page }) => {
  await page.goto('./?home=cart')

  await expect(page.getByRole('heading', { name: /The Fellowship/ })).toBeVisible()
  await expect(page.locator('.embedded-app-shadow')).toHaveCount(1)
  await expect(page.locator('iframe')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Map' })).toHaveCount(1)
})

test('opens supplies in Side Quest without an iframe', async ({ page }) => {
  await page.goto('./?home=supplies')

  await expect(page.getByRole('heading', { name: /Общий холодильник/ })).toBeVisible()
  await expect(page.locator('.embedded-app-shadow')).toHaveCount(1)
  await expect(page.locator('iframe')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Map' })).toHaveCount(1)

  await page.getByRole('button', { name: 'Открыть Side Quest' }).click()
  await expect(page.locator('.home-app-screen')).toBeHidden()
  await expect(page.getByRole('region', { name: 'Map' })).toHaveCount(1)
})
