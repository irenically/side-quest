import { expect, test } from '@playwright/test'

test('changes language on mobile and preserves missions across reloads and language switches', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await page.getByRole('button', { name: 'My profile' }).click()
  await page.getByRole('dialog', { name: 'My profile' }).getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel('Language').selectOption('ru')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru')
  await expect(page.getByRole('dialog', { name: 'Настройки' })).toBeVisible()
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click()
  await expect(page.getByRole('heading', { name: /^(КАРТА МИРА|ВАЙС-ДИСТРИКТ)$/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Операция «Кофеин»', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Новое задание' }).click()
  await page.getByRole('button', { name: 'Создать задание' }).click()
  await expect(page.getByText('Введи название задания.')).toBeVisible()
  await page.getByLabel('Название задания').fill('Моя прогулка')
  await page.getByRole('button', { name: 'Создать задание' }).click()
  await page.getByRole('link', { name: 'Задания', exact: true }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru')
  await expect(page.getByRole('button', { name: /Моя прогулка/ })).toBeVisible()
  await page.getByRole('button', { name: 'Мой профиль' }).click()
  await page.getByRole('dialog', { name: 'Мой профиль' }).getByRole('button', { name: 'Настройки' }).click()
  await page.getByLabel('Язык').selectOption('en')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('button', { name: /Моя прогулка/ })).toBeVisible()
})

test.describe('Russian browser default', () => {
  test.use({ locale: 'ru-RU' })
  test('opens in Russian and allows a persistent English override', async ({ page }) => {
    await page.goto('./')
    await expect(page.locator('html')).toHaveAttribute('lang', 'ru')
    await page.getByRole('button', { name: 'Мой профиль' }).click()
    await page.getByRole('dialog', { name: 'Мой профиль' }).getByRole('button', { name: 'Настройки' }).click()
    await page.getByLabel('Язык').selectOption('en')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByRole('heading', { name: /^(World map|Vice District)$/i })).toBeVisible()
  })
})
