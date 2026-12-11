import { useState, type FormEvent } from 'react'
import { Cake, Pencil, Plus } from 'lucide-react'
import { daysInBirthdayMonth, upcomingBirthday, type Birthday, type BirthdayEdit } from './birthdays'
import { useLocale } from './locale'

export function Birthdays({
  records,
  players,
  player,
  now,
  save,
  remove,
}: {
  records: Birthday[]
  players: { id: string; name: string }[]
  player: string
  now: Date
  save: (edit: BirthdayEdit, id?: string) => Promise<void>
  remove: (id: string) => Promise<void>
}) {
  const { locale, t } = useLocale()
  const [editing, setEditing] = useState<Birthday | 'self' | 'contact'>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [month, setMonth] = useState(1)
  const [day, setDay] = useState(1)
  const formRecord = typeof editing === 'object' ? editing : undefined
  const own = records.find((birthday) => birthday.member_id === player)
  const memberDate = editing === 'self' || !!formRecord?.member_id
  const dates = records
    .map((record) => ({ record, ...upcomingBirthday(record, now) }))
    .sort((a, b) => a.days - b.days)
  const dateLabel = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' })
  const originalDate = (record: Birthday) =>
    new Date(Date.UTC(2000, record.birth_month - 1, record.birth_day))
  const monthName = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' })

  function edit(next: Birthday | 'self' | 'contact') {
    setError('')
    setMonth(typeof next === 'object' ? next.birth_month : 1)
    setDay(typeof next === 'object' ? next.birth_day : 1)
    setEditing(next)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    if (!memberDate && !name) {
      setError('Enter the name of someone close to you.')
      return
    }
    const lead = String(form.get('reminder') ?? '')
    setBusy(true)
    setError('')
    try {
      await save(
        {
          member_id: memberDate ? player : null,
          contact_name: memberDate ? null : name,
          birth_month: month,
          birth_day: day,
          remind_days: lead ? Number(lead) : null,
        },
        formRecord?.id,
      )
      setEditing(undefined)
    } catch {
      setError('Could not save the birthday.')
    } finally {
      setBusy(false)
    }
  }

  async function erase(id: string) {
    if (busy || !window.confirm(t('Remove this birthday and its reminder?'))) return
    setBusy(true)
    setError('')
    try {
      await remove(id)
      setEditing(undefined)
    } catch {
      setError('Could not remove the birthday.')
    } finally {
      setBusy(false)
    }
  }

  const rows = (member: boolean) =>
    dates
      .filter(({ record }) => !!record.member_id === member)
      .map(({ record, days }) => {
        const canEdit = !record.member_id || record.member_id === player
        const name = record.contact_name ?? players.find((p) => p.id === record.member_id)?.name
        return (
          <li className="birthday-row" key={record.id}>
            <div>
              <strong>{name}</strong>
              <small>
                <time>{dateLabel.format(originalDate(record))}</time> ·{' '}
                {days === 0 ? t('Today') : days === 1 ? t('Tomorrow') : t('In {days} days', { days })}
              </small>
              {record.remind_days && (
                <small>{t('Reminder: {days} days before', { days: record.remind_days })}</small>
              )}
            </div>
            {canEdit && (
              <button
                className="button"
                type="button"
                disabled={busy}
                aria-label={t('Edit birthday for {name}', { name: name ?? '' })}
                onClick={() => edit(record)}
              >
                <Pencil size={15} />
              </button>
            )}
          </li>
        )
      })
  const members = rows(true)
  const contacts = rows(false)

  return (
    <section id="birthdays" tabIndex={-1} className="birthdays" aria-labelledby="birthday-title">
      <h2 id="birthday-title">
        <Cake size={22} /> {t('Birthdays')}
      </h2>
      <p>
        {t(
          'Birthday dates are shared with your crew. Turn on birthday pushes in your device settings to get reminders.',
        )}
      </p>
      <div className="birthday-actions">
        {!own && (
          <button className="button" type="button" disabled={busy} onClick={() => edit('self')}>
            {t('Set my birthday')}
          </button>
        )}
        <button className="button" type="button" disabled={busy} onClick={() => edit('contact')}>
          <Plus size={17} /> {t('Add a loved one')}
        </button>
      </div>
      {editing && (
        <form
          key={formRecord?.id ?? String(editing)}
          className="mission-form birthday-form"
          onSubmit={submit}
        >
          <h3>{t(memberDate ? 'My birthday' : 'Birthday of a loved one')}</h3>
          {!memberDate && (
            <label>
              {t('Name')}
              <input
                name="name"
                maxLength={80}
                required
                defaultValue={formRecord?.contact_name ?? ''}
                disabled={busy}
              />
            </label>
          )}
          <div className="form-row">
            <label>
              {t('Month')}
              <select
                value={month}
                onChange={(event) => {
                  const next = Number(event.target.value)
                  setMonth(next)
                  setDay((previous) => Math.min(previous, daysInBirthdayMonth(next)))
                }}
                disabled={busy}
              >
                {Array.from({ length: 12 }, (_, index) => (
                  <option key={index} value={index + 1}>
                    {monthName.format(Date.UTC(2000, index, 1))}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('Day')}
              <select value={day} onChange={(event) => setDay(Number(event.target.value))} disabled={busy}>
                {Array.from({ length: daysInBirthdayMonth(month) }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    {index + 1}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            {t('Remind in advance')}
            <select
              name="reminder"
              defaultValue={formRecord ? (formRecord.remind_days ?? '') : 7}
              disabled={busy}
            >
              <option value="">{t('No reminder')}</option>
              {[1, 3, 7, 14, 30].map((days) => (
                <option key={days} value={days}>
                  {days === 1 ? t('1 day before') : t('{days} days before', { days })}
                </option>
              ))}
            </select>
          </label>
          {error && <p role="alert">{t(error)}</p>}
          <div className="birthday-actions">
            <button className="button primary" disabled={busy}>
              {t('Save birthday')}
            </button>
            <button className="button" type="button" disabled={busy} onClick={() => setEditing(undefined)}>
              {t('Cancel')}
            </button>
            {formRecord && (
              <button
                className="button danger"
                type="button"
                disabled={busy}
                onClick={() => erase(formRecord.id)}
              >
                {t('Remove birthday')}
              </button>
            )}
          </div>
        </form>
      )}
      <div className="birthday-groups">
        <div>
          <h3>{t('Crew birthdays')}</h3>
          {members.length ? <ul>{members}</ul> : <p>{t('No crew birthdays yet.')}</p>}
        </div>
        <div>
          <h3>{t('Loved ones')}</h3>
          {contacts.length ? (
            <ul>{contacts}</ul>
          ) : (
            <p>{t('Add a friend or family member to remember their day.')}</p>
          )}
        </div>
      </div>
    </section>
  )
}
