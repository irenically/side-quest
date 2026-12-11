import { Temporal } from '@js-temporal/polyfill'

export type Category = 'relationship' | 'self' | 'pet' | 'crew' | 'mystery'
export type Status =
  | 'upcoming'
  | 'available'
  | 'incoming'
  | 'active'
  | 'completed'
  | 'declined'
  | 'cancelled'
  | 'expired'
  | 'archived'
export type Place = 'anywhere' | 'home' | 'map'
export interface Mission {
  id: string
  title: string
  description: string
  category: Category
  xp: number
  place: Place
  point?: [number, number]
  location?: string
  owner: string
  assigned: string[]
  state: Status
  release?: string
  deadline?: string
  preferred?: string
  recurrence?: 'daily' | 'weekly' | 'custom'
  weekdays?: number[]
  timezone?: string
  reset?: string
  endTime?: string
  occurrence?: string
  template?: string
  repeatStopped?: boolean
  repeatSeed?: string
  repeatStart?: string
  private?: boolean
  rule?: 'all' | 'shared'
  done?: string[]
  objectives?: { title: string; checked: boolean }[]
  sequential?: boolean
  after?: string
  notify?: boolean
  contact?: string
  petId?: string
  kind?: 'daily' | 'request' | 'coop' | 'pet' | 'personal' | 'event' | 'weekly'
}
export interface Favorite {
  id: string
  name: string
  point: [number, number]
}
export interface Award {
  id: string
  player: string
  xp: number
  category: Category
  mission: string
  contact?: string
}
export interface Game {
  player: string
  baseXP?: number
  missions: Mission[]
  templates: Mission[]
  awards: Award[]
  clock?: string
  tracking: Record<string, string>
  settings: {
    sound: boolean
    vibration: boolean
    intensity: 'low' | 'full'
    paused: boolean
    quietFrom: string
    quietTo: string
    random: boolean
    announcements: boolean
  }
  dismissed: Record<string, string[]>
  favorites?: Favorite[]
}
export const players = [
  { id: 'nova', name: 'Nova', title: 'Night Shift', initial: 'N' },
  { id: 'jax', name: 'Jax', title: 'District Regular', initial: 'J' },
]
export const categories: Record<Category, { label: string; color: string }> = {
  relationship: { label: 'Relationship', color: '#ff649b' },
  self: { label: 'Personal', color: '#63e5d2' },
  pet: { label: 'Pet care', color: '#ffbd72' },
  crew: { label: 'Co-op', color: '#bba0ff' },
  mystery: { label: 'Mystery', color: '#ebe6f5' },
}
export const home: [number, number] = [-80.1997, 25.7688]
export const seedMissions: Mission[] = [
  {
    id: 'coffee',
    title: 'Operation: Caffeine',
    description:
      'Swing by the café and bring back an iced coffee. My brain has officially left the building.',
    category: 'relationship',
    xp: 100,
    place: 'map',
    point: [-80.223, 25.791],
    location: 'Little Havana',
    owner: 'jax',
    assigned: ['nova'],
    state: 'incoming',
    contact: 'jax',
    kind: 'request',
    notify: true,
  },
  {
    id: 'boss',
    title: 'The Boss Is Hungry',
    description: '“The bottom of my bowl is visible. This situation is unacceptable.”',
    category: 'pet',
    xp: 60,
    place: 'home',
    owner: 'crew',
    assigned: ['nova', 'jax'],
    state: 'available',
    rule: 'shared',
    contact: 'boss',
    kind: 'pet',
  },
  {
    id: 'grass',
    title: 'Touch Grass',
    description: 'Take a walk, get some air, and see where the neighborhood takes you.',
    category: 'self',
    xp: 50,
    place: 'map',
    point: [-80.229, 25.753],
    location: 'Horizon Park',
    owner: 'nova',
    assigned: ['nova'],
    state: 'active',
    kind: 'daily',
  },
  {
    id: 'crime',
    title: 'Partners in Crime',
    description: 'Pick a game, put your phones away, and spend the evening in co-op.',
    category: 'crew',
    xp: 150,
    place: 'map',
    point: [-80.157, 25.779],
    location: 'Neon Key',
    owner: 'crew',
    assigned: ['nova', 'jax'],
    state: 'available',
    rule: 'all',
    kind: 'coop',
  },
  {
    id: 'mystery',
    title: 'After Dark',
    description: 'Pick a spot you’ve never been and make an evening of it.',
    category: 'mystery',
    xp: 75,
    place: 'map',
    point: [-80.198, 25.733],
    location: 'South Point',
    owner: 'crew',
    assigned: ['nova', 'jax'],
    state: 'available',
    rule: 'shared',
    kind: 'event',
  },
  {
    id: 'water',
    title: 'Hydration Check',
    description: 'Pause for a glass of water.',
    category: 'self',
    xp: 25,
    place: 'anywhere',
    owner: 'nova',
    assigned: ['nova'],
    state: 'available',
    kind: 'daily',
    private: true,
  },
  {
    id: 'snacks',
    title: 'Snack Run',
    description: 'Pick out something we can share tonight.',
    category: 'relationship',
    xp: 65,
    place: 'anywhere',
    owner: 'nova',
    assigned: ['jax'],
    state: 'incoming',
    kind: 'request',
    contact: 'nova',
  },
]
export function initialize(): Game {
  const now = new Date()
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const day = Temporal.Instant.from(now.toISOString()).toZonedDateTimeISO(timezone).toPlainDate()
  const nextReset = (reset: string) => {
    const time = Temporal.PlainTime.from(reset)
    const today = day.toZonedDateTime({ timeZone: timezone, plainTime: time }).toInstant()
    return (
      Number(today.epochMilliseconds) > +now
        ? today
        : day.add({ days: 1 }).toZonedDateTime({ timeZone: timezone, plainTime: time }).toInstant()
    ).toString()
  }
  return {
    player: 'nova',
    missions: [
      ...seedMissions.map((m) =>
        m.id === 'water' || m.id === 'boss'
          ? { ...m, deadline: nextReset(m.id === 'boss' ? '19:00' : '04:00') }
          : m,
      ),
      {
        id: 'latenight',
        title: 'Midnight Express',
        description: 'Take a little time to unwind together.',
        category: 'crew',
        xp: 80,
        place: 'home',
        owner: 'crew',
        assigned: ['nova', 'jax'],
        state: 'available',
        release: new Date(now.getTime() + 3600000).toISOString(),
        notify: true,
        kind: 'coop',
      },
    ],
    templates: seedMissions
      .filter((m) => m.id === 'water' || m.id === 'boss')
      .map((m) => ({
        ...m,
        id: m.id + '-daily',
        recurrence: 'daily',
        reset: m.id === 'boss' ? '19:00' : '04:00',
        endTime: m.id === 'boss' ? '19:00' : '04:00',
        notify: m.id === 'boss',
        timezone,
        release: now.toISOString(),
      })),
    awards: [],
    tracking: { nova: 'grass' },
    settings: {
      sound: false,
      vibration: false,
      intensity: 'full',
      paused: false,
      quietFrom: '23:00',
      quietTo: '07:00',
      random: true,
      announcements: true,
    },
    dismissed: { nova: ['coffee'] },
  }
}
export const nowFor = (game: Game) => (game.clock ? new Date(game.clock) : new Date())
export function status(m: Mission, now: Date): Status {
  if (['completed', 'declined', 'cancelled', 'archived'].includes(m.state)) return m.state
  if (m.release && Number(new Date(m.release)) > +now) return 'upcoming'
  if (m.deadline && Number(new Date(m.deadline)) <= +now) return 'expired'
  return m.state
}
export function visible(m: Mission, player: string) {
  return m.owner === player || (!m.private && (m.assigned.includes(player) || m.owner === 'crew'))
}
export function addMission(game: Game, mission: Mission, now: Date): Game {
  if (!mission.recurrence) return { ...game, missions: [...game.missions, mission] }
  const template = { ...mission, release: mission.release || now.toISOString() }
  const date = Temporal.Instant.from(template.release)
    .toZonedDateTimeISO(template.timezone || 'UTC')
    .toPlainDate()
    .toString()
  const first = { ...mission, id: mission.id + '@' + date, template: mission.id, occurrence: date }
  const missions = mission.reset && !mission.release ? game.missions : [...game.missions, first]
  return materialize({ ...game, missions, templates: [...game.templates, template] }, now)
}
export function materialize(game: Game, now: Date): Game {
  const out = [...game.missions]
  for (const t of game.templates) {
    const zone = t.timezone || 'UTC'
    const start = Temporal.Instant.from(t.release || now.toISOString()).toZonedDateTimeISO(zone)
    const end = Temporal.Instant.from(now.toISOString()).toZonedDateTimeISO(zone).toPlainDate()
    let day = start.toPlainDate()
    const earliest = end.subtract({ days: 35 })
    if (Temporal.PlainDate.compare(day, earliest) < 0) day = earliest
    for (; Temporal.PlainDate.compare(day, end) <= 0; day = day.add({ days: 1 })) {
      if (t.recurrence === 'weekly' && day.dayOfWeek !== start.dayOfWeek) continue
      if (t.recurrence === 'custom' && !t.weekdays?.includes(day.dayOfWeek)) continue
      const time = Temporal.PlainTime.from(t.reset || start.toPlainTime().toString())
      const launch = day.toZonedDateTime({ timeZone: zone, plainTime: time }).toInstant()
      if (Temporal.Instant.compare(launch, start.toInstant()) < 0 || Number(launch.epochMilliseconds) > +now)
        continue
      const id = t.id + '@' + day.toString()
      if (out.some((m) => m.id === id)) continue
      let deadline: string | undefined
      if (t.endTime) {
        const close = Temporal.PlainTime.from(t.endTime)
        deadline = (Temporal.PlainTime.compare(close, time) <= 0 ? day.add({ days: 1 }) : day)
          .toZonedDateTime({ timeZone: zone, plainTime: close })
          .toInstant()
          .toString()
      } else if (t.deadline && t.release) {
        deadline = new Date(
          Number(launch.epochMilliseconds) + Date.parse(t.deadline) - Date.parse(t.release),
        ).toISOString()
      }
      out.push({ ...t, id, template: t.id, occurrence: day.toString(), release: launch.toString(), deadline })
    }
  }
  return out.length === game.missions.length ? game : { ...game, missions: out }
}
export type Action = 'accept' | 'decline' | 'complete' | 'cancel' | 'archive' | 'track'
export function operate(game: Game, id: string, action: Action, now = nowFor(game)): Game {
  const m = game.missions.find((x) => x.id === id)
  const player = game.player
  if (!m || !visible(m, player)) return game
  const current = status(m, now)
  let next: Mission
  let awards = game.awards
  const assigned = m.assigned.includes(player)
  if (action === 'track' && assigned && ['active', 'available'].includes(current))
    return { ...game, tracking: { ...game.tracking, [player]: id } }
  if ((action === 'accept' || action === 'decline') && current === 'incoming' && assigned)
    next = { ...m, state: action === 'accept' ? 'active' : 'declined' }
  else if (
    action === 'cancel' &&
    m.owner === player &&
    ['upcoming', 'available', 'incoming', 'active'].includes(current)
  )
    next = { ...m, state: 'cancelled' }
  else if (action === 'archive' && ['completed', 'declined', 'expired', 'cancelled'].includes(current))
    next = { ...m, state: 'archived' }
  else if (
    action === 'complete' &&
    assigned &&
    ['available', 'active'].includes(current) &&
    !m.done?.includes(player) &&
    !m.objectives?.some((o) => !o.checked) &&
    (!m.after ||
      game.missions.some(
        (x) => x.id === m.after && ['completed', 'archived'].includes(x.state) && x.done?.length,
      ))
  ) {
    const done = [...(m.done || []), player]
    const complete = m.rule !== 'all' || m.assigned.every((p) => done.includes(p))
    next = { ...m, done, state: complete ? 'completed' : 'active' }
    if (complete) {
      const recipients = m.rule === 'all' ? m.assigned : [player]
      const newAwards = recipients
        .map((p) => ({
          id: id + ':' + p,
          player: p,
          xp: m.xp,
          category: m.category,
          mission: id,
          contact:
            m.category === 'relationship'
              ? p === m.owner
                ? m.assigned.find((a) => a !== p)
                : m.owner
              : m.contact,
        }))
        .filter((a) => !awards.some((e) => e.id === a.id))
      awards = [...awards, ...newAwards]
    }
  } else return game
  return { ...game, awards, missions: game.missions.map((x) => (x.id === id ? next : x)) }
}
export const levelFor = (xp: number) => Math.floor(xp / 250) + 1
export const total = (game: Game, player = game.player) =>
  (game.baseXP ?? 1120) + game.awards.filter((a) => a.player === player).reduce((s, a) => s + a.xp, 0)
export const achievements = [
  { id: 'first', title: 'First Move', hint: 'Complete your first mission', goal: 1 },
  { id: 'arrival', title: 'District Arrival', hint: 'Enter Vice District', goal: 1, starter: true },
  { id: 'cats', title: 'Cat Mafia', hint: 'Complete 7 pet-care missions', goal: 7, category: 'pet' },
  { id: 'crew', title: 'Partners in Crime', hint: 'Complete 25 co-op missions', goal: 25, category: 'crew' },
  { id: 'regular', title: 'District Regular', hint: 'Complete 10 missions', goal: 10 },
  {
    id: 'caffeine',
    title: 'Caffeine Dealer',
    hint: 'Complete 10 coffee missions',
    goal: 10,
    category: 'relationship',
    pattern: /coffee|caffeine/i,
  },
  {
    id: 'grass',
    title: 'Touch Grass',
    hint: 'Complete 10 walking missions',
    goal: 10,
    category: 'self',
    pattern: /walk|touch grass/i,
  },
] as const
export const achievementCount = (g: Game, a: (typeof achievements)[number]) =>
  'starter' in a
    ? 1
    : g.awards.filter(
        (x) =>
          x.player === g.player &&
          (!('category' in a) || a.category === x.category) &&
          (!('pattern' in a) || a.pattern.test(g.missions.find((m) => m.id === x.mission)?.title || '')),
      ).length
export const petTitles = [
  'Suspicious Human',
  'Food Provider',
  'Acceptable Servant',
  'Trusted Human',
  'Personal Assistant',
  'Chosen Human',
  'Legendary Can Opener',
]
export const petTitle = (xp: number) => petTitles[Math.min(petTitles.length - 1, levelFor(xp) - 1)]
export function canNotify(game: Game, time: string) {
  const { quietFrom: start, quietTo: end } = game.settings
  const quiet = start < end ? time >= start && time < end : start > end && (time >= start || time < end)
  return game.settings.announcements !== false && !game.settings.paused && !quiet
}
