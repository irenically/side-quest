import { useState } from 'react'
import { allowsRapportPenalty, rapportPoints, rapportScore, type Game } from './game'
import { localizeMission, useLocale } from './locale'

export function RapportPanel({
  game,
  now,
  contacts,
  onConsent,
}: {
  game: Game
  now: Date
  contacts: { id: string; name: string }[]
  onConsent: (id: string, enabled: boolean) => Promise<void>
}) {
  const { locale, t } = useLocale()
  const [pending, setPending] = useState<string>()
  const [failed, setFailed] = useState<string>()
  if (!contacts.length) return null
  const titles = new Map(
    game.missions
      .filter((mission) => !mission.private)
      .map((mission) => [mission.id, localizeMission(locale, mission).title]),
  )
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })

  async function save(id: string, enabled: boolean) {
    setPending(id)
    setFailed(undefined)
    try {
      await onConsent(id, enabled)
    } catch {
      setFailed(id)
    } finally {
      setPending(undefined)
    }
  }

  return (
    <section className="rapport-panel" aria-labelledby="rapport-title">
      <h2 className="subhead" id="rapport-title">
        {t('GAME AFFINITY')}
      </h2>
      <p>{t('Recent quest actions move these scores. Over time, they drift back toward 50.')}</p>
      <div className="page-grid">
        {contacts.map(({ id, name }) => {
          const yours = allowsRapportPenalty(game, game.player, id)
          const theirs = allowsRapportPenalty(game, id, game.player)
          const scores = [
            { label: t('You') + ' → ' + name, from: game.player, toward: id },
            { label: name + ' → ' + t('You'), from: id, toward: game.player },
          ]
          return (
            <article key={id} className="reputation-bar rapport-card">
              {scores.map(({ label, from, toward }) => {
                const value = rapportScore(game, from, toward, now)
                const events = (game.rapportEvents ?? [])
                  .filter(
                    (event) => event.from === from && event.toward === toward && Date.parse(event.at) <= +now,
                  )
                  .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
                return (
                  <div key={label}>
                    <strong>{label}</strong>
                    <meter aria-label={label} min={0} max={100} value={value} />
                    <small>{value} / 100</small>
                    <details className="rapport-history">
                      <summary>{t('View affinity history')}</summary>
                      {events.length ? (
                        <ol>
                          {events.map((event) => (
                            <li key={event.mission + ':' + event.kind}>
                              <strong>
                                {rapportPoints[event.kind] > 0 ? '+' : ''}
                                {rapportPoints[event.kind]}
                              </strong>
                              {' · '}
                              {t(
                                event.kind === 'completed'
                                  ? 'Quest completed'
                                  : event.kind === 'declined'
                                    ? 'Request declined'
                                    : 'Deadline missed',
                              )}
                              {titles.has(event.mission) && ' · ' + titles.get(event.mission)}
                              <time dateTime={event.at}>{dates.format(new Date(event.at))}</time>
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <p>{t('No affinity changes yet.')}</p>
                      )}
                    </details>
                  </div>
                )
              })}
              <label className="objective">
                <input
                  type="checkbox"
                  checked={yours}
                  disabled={!!pending}
                  onChange={(event) => void save(id, event.target.checked)}
                />
                {t('Allow declines and missed deadlines to lower affinity')}
              </label>
              <small>
                {t(
                  yours && theirs
                    ? 'Both players opted in'
                    : yours
                      ? 'Waiting for the other player'
                      : theirs
                        ? 'The other player opted in'
                        : 'Effects off',
                )}
              </small>
              {failed === id && <p role="alert">{t('Could not save affinity settings.')}</p>}
            </article>
          )
        })}
      </div>
    </section>
  )
}
