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
