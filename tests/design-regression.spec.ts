import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 320, height: 740 }, locale: 'ru-RU', reducedMotion: 'reduce' })

test('keeps map controls and form fields usable at 320px', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('side-quest-map', 'demo'))
  await page.goto('./')

  const expand = page.getByRole('button', { name: 'Развернуть карту' })
  await expect(page.locator('.tracked')).toBeVisible()
  expect((await page.locator('.map-frame').boundingBox())?.height).toBeLessThan(350)
  const primaryNav = page.getByRole('navigation', { name: 'Главное меню' })
  await expect(primaryNav.getByRole('link')).toHaveCount(4)
  const shopping = primaryNav.getByRole('link', { name: 'Список покупок' })
  await expect(shopping).toBeVisible()
  await expect(shopping).toHaveAttribute('href', /\/fellowship-of-the-cart\/$/)
  await expand.click()
  await page.getByRole('button', { name: 'Свернуть карту' }).click()

  await page.getByRole('link', { name: 'Новое задание' }).click()
  await page.getByText('Дополнительные настройки', { exact: true }).click()
  const advanced = page.locator('.mission-form .advanced')
  await advanced.locator('select[name=recurrence]').selectOption('custom')
  const overflows = await advanced.locator('input:not([type=checkbox]), select, textarea').evaluateAll((fields) =>
    fields.filter((field) => field.getBoundingClientRect().right > (field.closest('label')?.getBoundingClientRect().right ?? innerWidth) + 1).map((field) => field.getAttribute('name')),
  )
  expect(overflows).toHaveLength(0)
  const day = await advanced.locator('.weekdays label').first().boundingBox()
  expect(day?.height).toBeGreaterThanOrEqual(44)

  await page.getByRole('button', { name: 'Мой профиль' }).click()
  const profile = page.getByRole('main')
  await expect(profile.getByRole('link', { name: 'Список покупок' })).toHaveCount(0)
  await expect(profile.getByRole('link', { name: 'Команда' })).toBeVisible()
  await expect(profile.getByRole('heading', { name: 'Репутация' })).toBeVisible()
  await expect(profile.getByLabel('Язык')).toHaveCount(0)
  await profile.getByRole('link', { name: 'Настройки' }).click()
  const quietFields = page.locator('.gameplay-quiet-hours input')
  await expect(quietFields).toHaveCount(2)
  const [start, end] = await quietFields.evaluateAll((fields) => fields.map((field) => field.getBoundingClientRect().toJSON()))
  expect(start.right).toBeLessThanOrEqual(320)
  expect(end.right).toEqual(start.right)
  expect(end.width).toEqual(start.width)
  await page.keyboard.press('Escape')

  await page.getByRole('link', { name: 'Задания', exact: true }).click()
  const journal = page.getByRole('group', { name: 'Журнал заданий' })
  const active = journal.getByRole('button', { name: 'Активные', exact: true })
  await active.click()
  await expect(active).toHaveAttribute('aria-pressed', 'true')
})
