import { useMemo, useState, type CSSProperties } from 'react'
import { Compass, Heart, LockKeyhole, PawPrint, Sparkles, Trophy, Users } from 'lucide-react'
import { achievementGroups, achievementProgress, type AchievementGroup, type Game } from './game'
import { useLocale } from './locale'
import { categoryTone } from './appearance'

const groupStyle = {
  general: { label: 'General', icon: Trophy, color: 'var(--peach)' },
  self: { label: 'Personal', icon: Sparkles, color: categoryTone('self') },
  relationship: { label: 'Relationship', icon: Heart, color: categoryTone('relationship') },
  crew: { label: 'Co-op', icon: Users, color: categoryTone('crew') },
  pet: { label: 'Pet care', icon: PawPrint, color: categoryTone('pet') },
  world: { label: 'Exploration', icon: Compass, color: 'var(--mui-palette-info-main)' },
} as const

export function AchievementGallery({ game }: { game: Game }) {
  const { locale, t } = useLocale()
  const [group, setGroup] = useState<AchievementGroup | 'all'>('all')
  const [unlockedOnly, setUnlockedOnly] = useState(false)
  const progress = useMemo(() => achievementProgress(game), [game])
  const unlocked = progress.filter((achievement) => achievement.count >= achievement.goal).length
  const displayed = progress.filter(
    (achievement) =>
      (group === 'all' || group === achievement.group) &&
      (!unlockedOnly || achievement.count >= achievement.goal),
  )
  const format = new Intl.NumberFormat(locale)
  return (
    <section className="achievement-gallery" aria-labelledby="achievement-gallery-title">
      <div className="achievement-gallery-header">
        <h2 className="subhead" id="achievement-gallery-title">
          {t('ACHIEVEMENTS')}
        </h2>
        <span>{t('{count} of {total} unlocked', { count: unlocked, total: progress.length })}</span>
      </div>
      <div className="achievement-filters" role="group" aria-label={t('Achievement filters')}>
        <label>
          {t('Category')}
          <select value={group} onChange={(event) => setGroup(event.target.value as typeof group)}>
            <option value="all">{t('All categories')}</option>
            {achievementGroups.map((id) => (
              <option key={id} value={id}>
                {t(groupStyle[id].label)}
              </option>
            ))}
          </select>
        </label>
        <label className="objective">
          <input
            type="checkbox"
            checked={unlockedOnly}
            onChange={(event) => setUnlockedOnly(event.target.checked)}
          />
          {t('Unlocked only')}
        </label>
      </div>
      {displayed.length ? (
        <ul className="page-grid achievement-list">
          {displayed.map(({ id, title, hint, group, goal, count }) => {
            const { icon: Icon, color } = groupStyle[group]
            const earned = count >= goal
            const current = Math.min(count, goal)
            return (
              <li
                key={id}
                className={'achievement achievement-medal' + (earned ? ' earned' : '')}
                style={{ '--medal': color } as CSSProperties}
              >
                <div className="achievement-emblem" title={t(earned ? 'Unlocked' : 'Locked')}>
                  <Icon size={23} aria-hidden="true" />
                  {!earned && <LockKeyhole size={11} aria-hidden="true" />}
                </div>
                <div className="achievement-text">
                  <strong>{t(title)}</strong>
                  <small>{t(hint)}</small>
                  <progress aria-label={t(title)} value={current} max={goal} />
                </div>
                <b>
                  {format.format(current)}/{format.format(goal)}
                </b>
              </li>
            )
          })}
        </ul>
      ) : (
        <p>{t('No achievements match these filters.')}</p>
      )}
    </section>
  )
}
