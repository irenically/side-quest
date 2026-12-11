import { expect, test } from 'vitest'
import { upcomingBirthday } from './birthdays'

test('finds the next birthday across New Year and treats today as zero days', () => {
  const birthday = { birth_month: 1, birth_day: 2 }
  expect(upcomingBirthday(birthday, new Date(2030, 11, 30)).days).toBe(3)
  expect(upcomingBirthday(birthday, new Date(2031, 0, 2)).days).toBe(0)
})

test('observes leap birthdays on February 28 in ordinary years', () => {
  const birthday = { birth_month: 2, birth_day: 29 }
  expect(upcomingBirthday(birthday, new Date(2031, 1, 27)).date.toISOString()).toBe(
    '2031-02-28T00:00:00.000Z',
  )
  expect(upcomingBirthday(birthday, new Date(2032, 1, 27)).date.toISOString()).toBe(
    '2032-02-29T00:00:00.000Z',
  )
})
