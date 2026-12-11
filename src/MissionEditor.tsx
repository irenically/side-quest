import { useState, type FormEvent } from 'react'
import type { Mission } from './game'
import { useLocale } from './locale'

export type MissionChanges = {
  title: string
  description: string
  xp: number
  objectives: string[]
  release?: string | null
  preferred?: string | null
  deadline?: string | null
  cadence?: Mission['recurrence']
  startDay?: string | null
  timezone?: string
  clock?: string
  close?: string | null
  weekdays?: number[]
}

function localInput(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export function MissionEditor({
  mission,
  save,
  cancel,
}: {
  mission: Mission
  save: (changes: MissionChanges) => Promise<void>
  cancel: () => void
}) {
  const { t } = useLocale()
  const [cadence, setCadence] = useState(mission.recurrence)
  const [weekdays, setWeekdays] = useState(mission.weekdays ?? [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const series = !!mission.recurrence && !!mission.template

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const field = (name: string) => String(form.get(name) ?? '').trim()
    const instant = (name: string) => (field(name) ? new Date(field(name)).toISOString() : null)
    const change: MissionChanges = {
      title: field('title'),
      description: field('description'),
      xp: Number(field('xp')),
      objectives: field('objectives')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    }
    if (
      !change.title ||
      change.objectives.length > 20 ||
      change.objectives.some((step) => step.length > 200)
    ) {
      setError('Enter a title and up to 20 objectives of 200 characters each.')
      return
    }
    if (series) {
      change.cadence = cadence
      change.weekdays = weekdays
      change.startDay = field('start') || null
      change.timezone = field('timezone')
      change.clock = field('clock')
      change.close = field('close') || null
      if (cadence === 'custom' && !weekdays.length) {
        setError('Choose at least one weekday.')
        return
      }
      try {
        new Intl.DateTimeFormat('en', { timeZone: change.timezone })
      } catch {
        setError('Enter a valid time zone.')
        return
      }
    } else {
      change.release = instant('release')
      change.preferred = instant('preferred')
      change.deadline = instant('deadline')
      if (
        change.deadline &&
        (change.release || mission.release) &&
        Date.parse(change.deadline) <= Date.parse(change.release || mission.release!)
      ) {
        setError('The deadline must come after release.')
        return
      }
    }
    setError('')
    setBusy(true)
    try {
      await save(change)
    } catch {
      setError('Could not save changes to the mission.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="mission-form" onSubmit={submit}>
      <h2>{t(series ? 'Edit future repeats' : 'Edit mission')}</h2>
      {series && <p>{t('Changes apply to upcoming occurrences. Current and past progress is kept.')}</p>}
      <fieldset className="mission-edit-fields" disabled={busy}>
        <label>
          {t('Mission title')}
          <input name="title" required maxLength={75} defaultValue={mission.title} />
        </label>
        <label>
          {t('Description')}
          <textarea name="description" rows={3} maxLength={1200} defaultValue={mission.description} />
        </label>
        <label>
          {t('XP reward')}
          <input name="xp" required type="number" min={1} max={500} defaultValue={mission.xp} />
        </label>
        <label>
          {t('Objectives')}
          <textarea
            name="objectives"
            rows={3}
            defaultValue={mission.objectives?.map((step) => step.title).join('\n')}
          />
        </label>
        {series ? (
          <>
            <div className="form-row">
              <label>
                {t('Recurrence')}
                <select
                  value={cadence}
                  onChange={(event) => setCadence(event.target.value as Mission['recurrence'])}
                >
                  <option value="daily">{t('Daily')}</option>
                  <option value="weekly">{t('Weekly')}</option>
                  <option value="custom">{t('Selected weekdays')}</option>
                </select>
              </label>
              <label>
                {t('Start on or after')}
                <input name="start" type="date" defaultValue={mission.repeatStart} />
              </label>
            </div>
            {cadence === 'custom' && (
              <div className="weekdays">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, index) => {
                  const value = index + 1
                  return (
                    <label key={day}>
                      <input
                        type="checkbox"
                        checked={weekdays.includes(value)}
                        onChange={(event) =>
                          setWeekdays(
                            event.target.checked ? [...weekdays, value] : weekdays.filter((d) => d !== value),
                          )
                        }
                      />
                      {t(day)}
                    </label>
                  )
                })}
              </div>
            )}
            <div className="form-row">
              <label>
                {t('Recurring release time')}
                <input name="clock" type="time" required defaultValue={mission.reset?.slice(0, 5)} />
              </label>
              <label>
                {t('Time window ends')}
                <input name="close" type="time" defaultValue={mission.endTime?.slice(0, 5)} />
              </label>
              <label>
                {t('Time zone')}
                <input name="timezone" required defaultValue={mission.timezone} />
              </label>
            </div>
          </>
        ) : (
          <div className="form-row">
            <label>
              {t('Release date and time')}
              <input name="release" type="datetime-local" defaultValue={localInput(mission.release)} />
            </label>
            <label>
              {t('Preferred time')}
              <input name="preferred" type="datetime-local" defaultValue={localInput(mission.preferred)} />
            </label>
            <label>
              {t('Deadline')}
              <input name="deadline" type="datetime-local" defaultValue={localInput(mission.deadline)} />
            </label>
          </div>
        )}
      </fieldset>
      {error && <p role="alert">{t(error)}</p>}
      <div className="dialog-actions">
        <button type="submit" className="button primary" disabled={busy}>
          {t('Save mission changes')}
        </button>
        <button type="button" className="button" disabled={busy} onClick={cancel}>
          {t('Cancel')}
        </button>
      </div>
    </form>
  )
}
