import { expect, test } from 'vitest'
import { nextLithuanianWeekend, vilniusCalendarDay } from './lithuanianCalendar'

test('uses the calendar date in Lithuania regardless of the browser time zone', () => {
  expect(vilniusCalendarDay(new Date('2026-12-11T22:30:00Z')).toISOString()).toBe('2026-12-12T00:00:00.000Z')
})
test('finds the Saturday and Sunday of the current or next weekend', () => {
  for (const date of ['2026-12-08', '2026-12-12', '2026-12-13']) {
    expect(nextLithuanianWeekend(new Date(date)).map((day) => day.toISOString().slice(0, 10))).toEqual([
      '2026-12-12',
      '2026-12-13',
    ])
  }
})
