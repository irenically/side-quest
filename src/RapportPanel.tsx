import { useState } from 'react'
import { allowsRapportPenalty, rapportScore, type Game } from './game'
import { useLocale } from './locale'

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
  const { t } = useLocale()
  const [pending, setPending] = useState<string>()
  const [failed, setFailed] = useState<string>()
  if (!contacts.length) return null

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
            { label: t('You') + ' → ' + name, value: rapportScore(game, game.player, id, now) },
            { label: name + ' → ' + t('You'), value: rapportScore(game, id, game.player, now) },
          ]
          return (
            <article key={id} className="reputation-bar rapport-card">
              {scores.map(({ label, value }) => (
                <div key={label}>
                  <strong>{label}</strong>
                  <meter aria-label={label} min={0} max={100} value={value} />
                  <small>{value} / 100</small>
                </div>
              ))}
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
