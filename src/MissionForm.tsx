import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { ArrowRight, MapPin, Radio } from 'lucide-react'
import { categories, type Favorite } from './game'
const schema = z
  .object({
    title: z.string().trim().min(1, 'Give your mission a title.').max(75),
    description: z.string().max(1200),
    category: z.enum(['self', 'relationship', 'pet', 'crew', 'mystery']),
    xp: z.number().int().min(1).max(500),
    assignee: z.enum(['me', 'partner', 'crew']),
    place: z.enum(['anywhere', 'home', 'map']),
    point: z.tuple([z.number(), z.number()]).optional(),
    location: z.string().trim().max(70).optional(),
    saveLocation: z.boolean().optional(),
    favoriteId: z.string().optional(),
    release: z.string().optional(),
    deadline: z.string().optional(),
    preferred: z.string().optional(),
    recurrence: z.enum(['', 'daily', 'weekly', 'custom']).optional(),
    weekdays: z.array(z.number()).optional(),
    reset: z.string().optional(),
    timezone: z.string().optional(),
    endTime: z.string().optional(),
    private: z.boolean().optional(),
    shared: z.boolean().optional(),
    notify: z.boolean().optional(),
    objectives: z.string().optional(),
    sequential: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.place === 'map' && data.saveLocation && !data.location)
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
export function MissionForm({
  draft,
  partner,
  favorites,
  onSubmit,
  onPick,
}: {
  draft: Partial<Draft>
  partner: string
  favorites: Favorite[]
  onSubmit: (d: Draft) => void
  onPick: (d: Partial<Draft>) => void
}) {
  const {
    register,
    handleSubmit,
    control,
    getValues,
    setValue,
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
  return (
    <form className="mission-form" onSubmit={handleSubmit(onSubmit)}>
      <label>
        Mission title
        <input placeholder="e.g. Operation: Caffeine" {...register('title')} />
        <small>{errors.title?.message}</small>
      </label>
      <label>
        Description
        <textarea placeholder="What’s the plan?" rows={3} {...register('description')} />
      </label>
      <div className="form-row">
        <label>
          Assigned to
          <select {...register('assignee')}>
            <option value="me">Me</option>
            <option value="partner">{partner}</option>
            <option value="crew">Both players</option>
          </select>
        </label>
        <label>
          Category
          <select {...register('category')}>
            {Object.entries(categories).map(([id, c]) => (
              <option key={id} value={id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          XP reward
          <input type="number" min={1} max={500} {...register('xp', { valueAsNumber: true })} />
        </label>
      </div>
      <details open={draft.point ? true : undefined}>
        <summary>Advanced settings</summary>
        <div className="advanced">
          <div className="form-row">
            <label>
              Location
              <select aria-label="Location" {...register('place')}>
                <option value="anywhere">Anywhere</option>
                <option value="home">Home Base</option>
                <option value="map">Map location</option>
              </select>
            </label>
            {values.place === 'map' && (
              <label>
                Location name
                <input placeholder="e.g. The coffee shop" {...register('location')} />
                <small>{errors.location?.message}</small>
              </label>
            )}
          </div>
          {values.place === 'map' && (
            <>
              {favorites.length > 0 && (
                <label>
                  Saved favorite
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
                    <option value="">Choose a saved place</option>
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
                <MapPin size={15} /> {values.point ? 'Change location' : 'Pick location on map'}
              </button>
              <small>{errors.point?.message || (values.point ? 'Location pinned' : '')}</small>
              {!values.favoriteId && values.point && (
                <label className="objective">
                  <input type="checkbox" {...register('saveLocation')} /> Save as a favorite location
                </label>
              )}
            </>
          )}
          <div className="form-row">
            <label>
              Release date and time
              <input type="datetime-local" {...register('release')} />
            </label>
            <label>
              Preferred time
              <input type="datetime-local" {...register('preferred')} />
            </label>
            <label>
              Deadline
              <input type="datetime-local" {...register('deadline')} />
              <small>{errors.deadline?.message}</small>
            </label>
          </div>
          <label>
            Recurrence
            <select {...register('recurrence')}>
              <option value="">One time</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="custom">Selected weekdays</option>
            </select>
          </label>
          {values.recurrence && (
            <>
              <div className="form-row">
                <label>
                  Recurring release time
                  <input type="time" {...register('reset')} />
                </label>
                <label>
                  Time window ends
                  <input type="time" {...register('endTime')} />
                </label>
                <label>
                  Time zone
                  <input {...register('timezone')} />
                  <small>{errors.timezone?.message}</small>
                </label>
              </div>
              {values.recurrence === 'custom' && (
                <div className="weekdays">
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => (
                    <label key={d}>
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
                      {d}
                    </label>
                  ))}
                  <small>{errors.weekdays?.message}</small>
                </div>
              )}
            </>
          )}
          <label>
            Objectives
            <textarea rows={2} placeholder="One objective per line" {...register('objectives')} />
          </label>
          <div className="check-list">
            <label>
              <input type="checkbox" {...register('sequential')} /> Complete objectives in order
            </label>
            {values.assignee === 'me' && (
              <label>
                <input type="checkbox" {...register('private')} /> Private mission
              </label>
            )}
            {values.assignee === 'crew' && (
              <label>
                <input type="checkbox" {...register('shared')} /> One player can complete this for the crew
              </label>
            )}
            <label>
              <input type="checkbox" {...register('notify')} /> Announce this mission
            </label>
          </div>
        </div>
      </details>
      <details>
        <summary>Preview transmission</summary>
        <div className="form-preview">
          <Radio size={18} />
          <div>
            <strong>{values.title || 'Your mission title'}</strong>
            <p>{values.description || 'Your mission description'}</p>
            <b>
              +{values.xp || 0} {categories[values.category || 'self'].label} XP
            </b>
          </div>
        </div>
      </details>
      <button type="submit" className="button primary">
        {values.assignee === 'partner' ? 'Send side quest' : 'Create mission'} <ArrowRight size={16} />
      </button>
    </form>
  )
}
