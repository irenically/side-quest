import type { HolidayCode } from './lithuanianCalendar'

export type BirthdayEdit = {
  member_id: string | null
  contact_name: string | null
  birth_month: number
  birth_day: number
  remind_days: number | null
  occasion_kind: 'birthday' | 'anniversary' | 'holiday'
  occasion_year: number | null
  holiday_code: HolidayCode | null
}

export type Birthday = BirthdayEdit & { id: string }

export function daysInBirthdayMonth(month: number) {
  return new Date(Date.UTC(2000, month, 0)).getUTCDate()
}

export function upcomingBirthday(birthday: Pick<Birthday, 'birth_month' | 'birth_day'>, today: Date) {
  const year = today.getFullYear()
  const month = birthday.birth_month
  const on = (year: number) =>
    Date.UTC(year, month - 1, Math.min(birthday.birth_day, new Date(Date.UTC(year, month, 0)).getUTCDate()))
  const currentDate = Date.UTC(year, today.getMonth(), today.getDate())
  const day = on(year) >= currentDate ? on(year) : on(year + 1)
  return { date: new Date(day), days: (day - currentDate) / 86400000 }
}
