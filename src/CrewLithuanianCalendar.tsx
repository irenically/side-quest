import { CalendarDays, Gift } from 'lucide-react'
import {
  labourCodeUrl,
  lithuanianHolidayNames,
  nextLithuanianWeekend,
  vilniusCalendarDay,
  type LithuanianHoliday,
} from './lithuanianCalendar'
import type { Birthday } from './birthdays'
import { useLocale } from './locale'

export function LithuanianCalendar({
  holidays,
  records,
  now,
  busy,
  edit,
}: {
  holidays: LithuanianHoliday[]
  records: Birthday[]
  now: Date
  busy: boolean
  edit: (record: Birthday) => void
}) {
  const { locale, t } = useLocale()
  const today = vilniusCalendarDay(now)
  const after = new Date(today)
  after.setUTCFullYear(today.getUTCFullYear() + 1)
  const format = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    weekday: 'short',
    timeZone: 'UTC',
  })
  const upcoming = holidays.filter((holiday) => {
    const date = new Date(holiday.holiday_date)
    return date >= today && date < after
  })
  const [saturday, sunday] = nextLithuanianWeekend(today)
  const row = ({ code, holiday_date }: LithuanianHoliday) => {
    const date = new Date(holiday_date)
    const existing = records.find((entry) => entry.holiday_code === code)
    const name = t(lithuanianHolidayNames[code])
    return (
      <li key={holiday_date + code} className="birthday-row">
        <div>
          <strong>{name}</strong>
          <small>
            <time dateTime={holiday_date}>{format.format(date)}</time>
          </small>
          {existing?.remind_days && (
            <small>{t('Reminder: {days} days before', { days: existing.remind_days })}</small>
          )}
        </div>
        <button
          type="button"
          className="button"
          disabled={busy}
          aria-label={t(existing ? 'Edit reminder for {name}' : 'Set reminder for {name}', { name })}
          onClick={() =>
            edit(
              existing ?? {
                id: '',
                member_id: null,
                contact_name: lithuanianHolidayNames[code],
                birth_month: date.getUTCMonth() + 1,
                birth_day: date.getUTCDate(),
                remind_days: 7,
                occasion_kind: 'holiday',
                occasion_year: null,
                holiday_code: code,
              },
            )
          }
        >
          <Gift size={16} /> {t(existing ? 'Edit reminder' : 'Remind me')}
        </button>
      </li>
    )
  }
  return (
    <div className="lithuanian-calendar">
      <h3>
        <CalendarDays size={19} /> {t('Lithuanian calendar')}
      </h3>
      <p>
        <strong>{t('Next weekend')}</strong> · {format.format(saturday)} – {format.format(sunday)}
      </p>
      <details className="lithuanian-holidays">
        <summary>{t('Public holidays')}</summary>
        <ul>{upcoming.slice(0, 4).map(row)}</ul>
        {upcoming.length > 4 && (
          <details className="install-guide">
            <summary>{t('See the rest of the next 12 months')}</summary>
            <ul>{upcoming.slice(4).map(row)}</ul>
          </details>
        )}
        <a href={labourCodeUrl} target="_blank" rel="noreferrer">
          {t('Lithuanian Labour Code, Article 123')}
        </a>
      </details>
    </div>
  )
}
