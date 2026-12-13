import { useLocale } from './locale'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { ArrowRight, Heart, MapPin, PawPrint, Radio, Sparkles, Users } from 'lucide-react'
import { categories, type Favorite } from './game'
import { missionPresets } from './missionPresets'
const schema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Give your mission a title.')
      .max(75, 'Title must be 75 characters or fewer.'),
    description: z.string().max(1200, 'Description must be 1200 characters or fewer.'),
    category: z.enum(['self', 'relationship', 'pet', 'crew', 'mystery']),
    xp: z
      .number({ error: 'Choose a whole number from 1 to 500.' })
      .int('Choose a whole number from 1 to 500.')
      .min(1, 'Choose a whole number from 1 to 500.')
      .max(500, 'Choose a whole number from 1 to 500.'),
    assignee: z.enum(['me', 'partner', 'crew']),
    recipient: z.string().optional(),
    petId: z.string().optional(),
    place: z.enum(['anywhere', 'home', 'map']),
    point: z.tuple([z.number(), z.number()]).optional(),
    location: z.string().trim().max(70, 'Location name must be 70 characters or fewer.').optional(),
    saveLocation: z.boolean().optional(),
    favoriteId: z.string().optional(),
    release: z.string().optional(),
    deadline: z.string().optional(),
    preferred: z.string().optional(),
    repeatStart: z.string().optional(),
    recurrence: z.enum(['', 'daily', 'weekly', 'custom']).optional(),
    weekdays: z.array(z.number()).optional(),
    reset: z.string().optional(),
    timezone: z.string().optional(),
    endTime: z.string().optional(),
    private: z.boolean().optional(),
    organize: z.boolean().optional(),
    surprise: z.boolean().optional(),
    shared: z.boolean().optional(),
    notify: z.boolean().optional(),
    objectives: z.string().optional(),
    sequential: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    const hidden = data.assignee === 'crew' && !data.recurrence && data.organize && data.surprise
    if (data.place === 'map' && data.saveLocation && !data.location && !hidden)
      ctx.addIssue({ code: 'custom', path: ['location'], message: 'Name the location to save it.' })
    if (data.place === 'map' && !data.point)
      ctx.addIssue({ code: 'custom', path: ['point'], message: 'Pick a location on the world map.' })
    if (data.deadline && data.release && data.deadline <= data.release)
      ctx.addIssue({ code: 'custom', path: ['deadline'], message: 'The deadline must come after release.' })
    if (data.recurrence === 'custom' && !data.weekdays?.length)
      ctx.addIssue({ code: 'custom', path: ['weekdays'], message: 'Choose at least one weekday.' })
    if (data.timezone)
      try {
        new Intl.DateTimeFormat('en', { timeZone: data.timezone })
      } catch {
        ctx.addIssue({ code: 'custom', path: ['timezone'], message: 'Enter a valid time zone.' })
      }
  })
export type Draft = z.infer<typeof schema>
const presetIcons = { self: Sparkles, relationship: Heart, pet: PawPrint, crew: Users, mystery: Sparkles }
export function MissionForm({
  draft,
  partner,
  favorites,
  crewMembers,
  pets,
  live = false,
  busy = false,
  onSubmit,
  onPick,
}: {
  draft: Partial<Draft>
  partner?: string
  crewMembers?: { id: string; name: string }[]
  pets?: { id: string; name: string }[]
  live?: boolean
  busy?: boolean
  favorites: Favorite[]
  onSubmit: (d: Draft) => void
  onPick: (d: Partial<Draft>) => void
}) {
  const { t } = useLocale()
  const {
    register,
    handleSubmit,
    control,
    getValues,
    setValue,
    reset,
    setFocus,
    formState: { errors },
  } = useForm<Draft>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      description: '',
      xp: 50,
      category: 'self',
      assignee: 'me',
      place: 'anywhere',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      ...draft,
    },
  })
  const values = useWatch({ control })
  const canOrganize = !!partner && values.assignee === 'crew' && !values.recurrence
  const liveRepeat = live && !!values.recurrence
  const presetButton = (preset: (typeof missionPresets)[number]) => {
    const Icon = presetIcons[preset.category]
    return (
      <button
        type="button"
        key={preset.title}
        disabled={busy}
        className="mission-preset"
        style={{ borderColor: categories[preset.category].color + '65' }}
        onClick={() => {
          const current = getValues()
          reset({
            ...current,
            title: t(preset.title),
            description: t(preset.description),
            category: preset.category,
            assignee: partner ? preset.assignee : 'me',
            recipient: undefined,
            petId: preset.category === 'pet' ? current.petId : undefined,
            place: current.place === 'map' ? 'map' : preset.place,
            private: preset.assignee === 'me' ? current.private : false,
          })
          requestAnimationFrame(() => setFocus('title'))
        }}
      >
        <Icon size={19} style={{ color: categories[preset.category].color }} aria-hidden="true" />
        <span>{t(preset.title)}</span>
        <ArrowRight size={14} aria-hidden="true" />
      </button>
    )
  }
  return (
    <form className="mission-form" onSubmit={handleSubmit(onSubmit)}>
      <button
        type="button"
        className="button relationship-quest-shortcut"
        aria-pressed={values.assignee === 'me' && values.category === 'relationship'}
        disabled={busy}
        onClick={() => {
          setValue('assignee', 'me', { shouldDirty: true })
          setValue('category', 'relationship', { shouldDirty: true })
          setValue('recipient', undefined)
          setFocus('title')
        }}
      >
        <Heart size={17} aria-hidden="true" /> {t('A quest for me, for our relationship')}
      </button>
      <section className="mission-presets" aria-labelledby="mission-presets-title">
        <h2 id="mission-presets-title">{t('Quest ideas')}</h2>
        <div className="mission-preset-grid">{missionPresets.slice(0, 4).map(presetButton)}</div>
        <details>
          <summary>{t('More quest ideas')}</summary>
          <div className="mission-preset-grid">{missionPresets.slice(4).map(presetButton)}</div>
        </details>
      </section>
      <label>
        {t('Mission title')}
        <input placeholder={t('e.g. Operation: Caffeine')} {...register('title')} />
        <small>{errors.title?.message && t(errors.title.message)}</small>
      </label>
      <label>
        {t('Description')}
        <textarea placeholder={t('What’s the plan?')} rows={3} {...register('description')} />
        <small>{errors.description?.message && t(errors.description.message)}</small>
      </label>
      <div className="form-row">
        <label>
          {t('Assigned to')}
          <select {...register('assignee')}>
            <option value="me">{t('Me')}</option>
            {partner && (
              <option value="partner">
                {live && (crewMembers?.length ?? 0) > 1 ? t('Another player') : partner}
              </option>
            )}
            {partner && <option value="crew">{t(live ? 'Whole crew' : 'Both players')}</option>}
          </select>
        </label>
        {canOrganize && (
          <div className="organizer-options">
            <label className="objective">
              <input type="checkbox" {...register('organize')} />
              {t('I’ll organize · +50 Relationship XP')}
            </label>
            {values.organize && (
              <label className="objective">
                <input type="checkbox" {...register('surprise')} />
                {t('Keep this quest hidden until I reveal it')}
              </label>
            )}
          </div>
        )}
        {values.assignee === 'partner' && crewMembers && crewMembers.length > 1 && (
          <label>
            {t('Player')}
            <select {...register('recipient')}>
              {crewMembers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {t('Category')}
          <select {...register('category')}>
            {Object.entries(categories).map(([id, c]) => (
              <option key={id} value={id}>
                {t(c.label)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('XP reward')}
          <input type="number" min={1} max={500} {...register('xp', { valueAsNumber: true })} />
          <small>{errors.xp?.message && t(errors.xp.message)}</small>
        </label>
      </div>
      {values.assignee === 'me' && values.category === 'relationship' && (
        <div className="organizer-options">
          <p>{t('Complete this quest yourself to earn Relationship XP.')}</p>
          <label className="objective">
            <input type="checkbox" {...register('private')} /> {t('Private mission')}
          </label>
          {partner && (
            <small>
              {t(
                values.private
                  ? 'A private quest still earns XP and leaves the crew’s affinity scores alone.'
                  : 'A shared quest also raises your crew’s game affinity toward you when you complete it.',
              )}
            </small>
          )}
        </div>
      )}
      {values.category === 'pet' && !!pets?.length && (
        <label>
          {t('Pet')}
          <select {...register('petId')}>
            <option value="">{t('Any pet')}</option>
            {pets.map((pet) => (
              <option key={pet.id} value={pet.id}>
                {pet.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <details open={draft.point ? true : undefined}>
        <summary>{t('Advanced settings')}</summary>
        <div className="advanced">
          <div className="form-row">
            <label>
              {t('Location')}
              <select aria-label={t('Location')} {...register('place')}>
                <option value="anywhere">{t('Anywhere')}</option>
                <option value="home">{t('Home Base')}</option>
                <option value="map">{t('Map location')}</option>
              </select>
            </label>
            {values.place === 'map' && (
              <label>
                {t('Location name')}
                <input placeholder={t('e.g. The coffee shop')} {...register('location')} />
                <small>{errors.location?.message && t(errors.location.message)}</small>
              </label>
            )}
          </div>
          {values.place === 'map' && (
            <>
              {favorites.length > 0 && (
                <label>
                  {t('Saved favorite')}
                  <select
                    value={values.favoriteId || ''}
                    onChange={(e) => {
                      const favorite = favorites.find((f) => f.id === e.target.value)
                      setValue('favoriteId', e.target.value)
                      if (favorite) {
                        setValue('point', favorite.point)
                        setValue('location', favorite.name)
                        setValue('saveLocation', false)
                      }
                    }}
                  >
                    <option value="">{t('Choose a saved place')}</option>
                    {favorites.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                type="button"
                className="button"
                onClick={() => onPick({ ...getValues(), favoriteId: undefined })}
              >
                <MapPin size={15} /> {values.point ? t('Change location') : t('Pick location on map')}
              </button>
              <small>
                {(errors.point?.message && t(errors.point.message)) ||
                  (values.point ? t('Location pinned') : '')}
              </small>
              {!values.favoriteId &&
                values.point &&
                (!live || !values.private) &&
                !(canOrganize && values.organize && values.surprise) && (
                  <label className="objective">
                    <input type="checkbox" {...register('saveLocation')} />
                    {' ' + t('Save as a favorite location')}
                  </label>
                )}
            </>
          )}
          <div className="form-row">
            <label>
              {t(liveRepeat ? 'Start on or after' : 'Release date and time')}
              {liveRepeat ? (
                <input type="date" {...register('repeatStart')} />
              ) : (
                <input type="datetime-local" {...register('release')} />
              )}
            </label>
            {!liveRepeat && (
              <label>
                {t('Preferred time')}
                <input type="datetime-local" {...register('preferred')} />
              </label>
            )}
            {!liveRepeat && (
              <label>
                {t('Deadline')}
                <input type="datetime-local" {...register('deadline')} />
                <small>{errors.deadline?.message && t(errors.deadline.message)}</small>
              </label>
            )}
          </div>
          <>
            <label>
              {t('Recurrence')}
              <select
                {...register('recurrence', {
                  onChange: (event) => {
                    if (live && event.target.value) {
                      setValue('release', '')
                      setValue('deadline', '')
                      setValue('preferred', '')
                    }
                  },
                })}
              >
                <option value="">{t('One time')}</option>
                <option value="daily">{t('Daily')}</option>
                <option value="weekly">{t('Weekly')}</option>
                <option value="custom">{t('Selected weekdays')}</option>
              </select>
            </label>
            {values.recurrence && (
              <>
                <div className="form-row">
                  <label>
                    {t('Recurring release time')}
                    <input type="time" {...register('reset')} required={liveRepeat} />
                  </label>
                  <label>
                    {t('Time window ends')}
                    <input type="time" {...register('endTime')} />
                  </label>
                  <label>
                    {t('Time zone')}
                    <input {...register('timezone')} required={liveRepeat} />
                    <small>{errors.timezone?.message && t(errors.timezone.message)}</small>
                  </label>
                </div>
                {liveRepeat && (
                  <small>
                    {t('Each occurrence closes when the next one opens unless you set an earlier cutoff.')}
                  </small>
                )}
                {values.recurrence === 'custom' && (
                  <div className="weekdays">
                    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => (
                      <label key={t(d)}>
                        <input
                          type="checkbox"
                          checked={values.weekdays?.includes(i + 1) || false}
                          onChange={(e) => {
                            const days = getValues('weekdays') || []
                            setValue(
                              'weekdays',
                              e.target.checked ? [...days, i + 1] : days.filter((x) => x !== i + 1),
                            )
                          }}
                        />
                        {t(d)}
                      </label>
                    ))}
                    <small>{errors.weekdays?.message && t(errors.weekdays.message)}</small>
                  </div>
                )}
              </>
            )}
          </>
          <label>
            {t('Objectives')}
            <textarea rows={2} placeholder={t('One objective per line')} {...register('objectives')} />
          </label>
          <div className="check-list">
            <label>
              <input type="checkbox" {...register('sequential')} />
              {' ' + t('Complete objectives in order')}
            </label>
            {values.assignee === 'me' && values.category !== 'relationship' && (
              <label>
                <input type="checkbox" {...register('private')} />
                {' ' + t('Private mission')}
              </label>
            )}
            {values.assignee === 'crew' && !(canOrganize && values.organize) && (
              <label>
                <input type="checkbox" {...register('shared')} />
                {' ' + t('One player can complete this for the crew')}
              </label>
            )}
            <label>
              <input type="checkbox" {...register('notify')} />
              {' ' + t('Announce this mission')}
            </label>
          </div>
        </div>
      </details>
      <details>
        <summary>{t('Preview transmission')}</summary>
        <div className="form-preview">
          <Radio size={18} />
          <div>
            <strong>{values.title || t('Your mission title')}</strong>
            <p>{values.description || t('Your mission description')}</p>
            <b>
              +{values.xp || 0} {t(categories[values.category || 'self'].label)}
              {' ' + t('XP')}
            </b>
          </div>
        </div>
      </details>
      <button type="submit" className="button primary" disabled={busy}>
        {values.assignee === 'partner' ? t('Send side quest') : t('Create mission')} <ArrowRight size={16} />
      </button>
    </form>
  )
}
