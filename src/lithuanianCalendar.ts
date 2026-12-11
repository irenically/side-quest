export const lithuanianHolidayNames = {
  'new-year': 'New Year’s Day',
  'state-restoration': 'Day of the Restoration of the State of Lithuania',
  'independence-restoration': 'Day of the Restoration of Independence of Lithuania',
  'easter-sunday': 'Easter Sunday',
  'easter-monday': 'Easter Monday',
  'labour-day': 'International Labour Day',
  'mothers-day': 'Mother’s Day',
  'fathers-day': 'Father’s Day',
  midsummer: 'Joninės (Midsummer)',
  statehood: 'Statehood Day',
  assumption: 'Assumption Day',
  'all-saints': 'All Saints’ Day',
  'all-souls': 'All Souls’ Day',
  'christmas-eve': 'Christmas Eve',
  christmas: 'Christmas Day',
  'christmas-second': 'Second Day of Christmas',
} as const

export type HolidayCode = keyof typeof lithuanianHolidayNames
export type LithuanianHoliday = { code: HolidayCode; holiday_date: string }

export const labourCodeUrl =
  'https://e-seimas.lrs.lt/portal/legalAct/lt/TAD/10c6bfd07bd511e6a0f68fd135e6f40c/asr'

export function vilniusCalendarDay(now: Date) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Vilnius',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now)
  const part = (type: string) => Number(parts.find((value) => value.type === type)?.value)
  return new Date(Date.UTC(part('year'), part('month') - 1, part('day')))
}

export function nextLithuanianWeekend(today: Date) {
  const saturday = new Date(today)
  if (today.getUTCDay() === 0) saturday.setUTCDate(today.getUTCDate() - 1)
  else saturday.setUTCDate(today.getUTCDate() + 6 - today.getUTCDay())
  const sunday = new Date(saturday)
  sunday.setUTCDate(saturday.getUTCDate() + 1)
  return [saturday, sunday] as const
}
