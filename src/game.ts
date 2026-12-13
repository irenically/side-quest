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
  organizer?: string
  organizedAt?: string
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
  affectsAffinity?: boolean
  rule?: 'all' | 'shared'
  done?: string[]
  objectives?: { title: string; checked: boolean }[]
  sequential?: boolean
  after?: string
  notify?: boolean
  contact?: string
  petId?: string
  surprise?: boolean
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
  kind?: 'organization'
  contact?: string
}
export type RapportConsent = { from: string; toward: string }
export type RapportEvent = RapportConsent & {
  mission: string
  kind: 'completed' | 'declined' | 'missed'
  at: string
}

export interface Game {
  surpriseOptIns?: Record<string, boolean>
  rapportEvents?: RapportEvent[]
  rapportConsent?: RapportConsent[]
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
      random: false,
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
const surpriseIdeas = [
  ['Take the Scenic Route', 'On a walk or an errand, take a street you usually pass by.', 'self'],
  ['The Unplayed Track', 'Pick a song from a genre you rarely listen to and give it one full play.', 'self'],
  ['Small Act of Mischief', 'Leave your partner a playful note somewhere they’ll find it.', 'relationship'],
  ['Sidewalk Safari', 'Spot three things of the same color on your next walk.', 'self'],
  [
    'Unexpected Encore',
    'Send your partner a song that reminds you of a good moment together.',
    'relationship',
  ],
  [
    'Kitchen Roulette',
    'Pick an ingredient you already have and see what small snack you can make with it.',
    'self',
  ],
  ['Secret Compliment', 'Tell your partner one specific thing you appreciated recently.', 'relationship'],
  [
    'Offline Interlude',
    'Pick ten minutes for yourself. Put the phone away and do whatever feels good.',
    'self',
  ],
  [
    'Postcard from Today',
    'Notice a little detail that makes today feel different and write it down.',
    'self',
  ],
  [
    'Two-Person Soundtrack',
    'Suggest a song each of you can add to a playlist for your next outing.',
    'relationship',
  ],
  [
    'Lucky Shelf',
    'Open a book you already have at any page and read the first full paragraph you find.',
    'self',
  ],
  ['Kindness in the Wild', 'Do one small thing that would make your partner’s day easier.', 'relationship'],
] as const

const surpriseEpoch = Temporal.PlainDate.from('1970-01-01')

export const surprisesEnabled = (game: Game) => game.surpriseOptIns?.[game.player] ?? game.settings.random

export function offerSurprise(
  game: Game,
  now: Date,
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone,
): Game {
  if (!surprisesEnabled(game) || game.settings.paused) return game
  const date = Temporal.Instant.from(now.toISOString()).toZonedDateTimeISO(zone).toPlainDate()
  const slot = Math.floor(surpriseEpoch.until(date).days / 3)
  const seed = Array.from(game.player).reduce((sum, letter, i) => sum + letter.charCodeAt(0) * (i + 1), 0)
  const id = 'surprise:' + game.player + ':' + slot
  if (game.missions.some((mission) => mission.id === id)) return game
  const day = surpriseEpoch.add({ days: slot * 3 + ((seed + slot) % 2) })
  const hour = 10 + ((seed + slot * 7) % 10)
  const release = day.toZonedDateTime({ timeZone: zone, plainTime: { hour } }).toInstant()
  const deadline = release.add({ hours: 24 })
  if (+now < release.epochMilliseconds || +now >= deadline.epochMilliseconds) return game
  const [title, description, category] = surpriseIdeas[(seed + slot) % surpriseIdeas.length]
  return {
    ...game,
    missions: [
      ...game.missions,
      {
        id,
        title,
        description,
        category,
        xp: 45,
        owner: game.player,
        assigned: [game.player],
        state: 'available',
        place: 'anywhere',
        private: true,
        kind: 'event',
        surprise: true,
        release: release.toString(),
        deadline: deadline.toString(),
      },
    ],
  }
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
  return offerSurprise(out.length === game.missions.length ? game : { ...game, missions: out }, now)
}
export const rapportPoints = { completed: 8, declined: -4, missed: -6 }
const sameDirection = (pair: RapportConsent, from: string, toward: string) =>
  pair.from === from && pair.toward === toward

export function allowsRapportPenalty(game: Game, from: string, toward: string) {
  return !!game.rapportConsent?.some((pair) => sameDirection(pair, from, toward))
}

export function changeRapportConsent(game: Game, toward: string, enabled: boolean, now = nowFor(game)): Game {
  const from = game.player
  const consent = (game.rapportConsent ?? []).filter((pair) => !sameDirection(pair, from, toward))
  return {
    ...game,
    rapportConsent: enabled ? [...consent, { from, toward }] : consent,
    rapportEvents: enabled
      ? game.rapportEvents
      : game.rapportEvents?.filter(
          (event) =>
            event.kind !== 'missed' ||
            Date.parse(event.at) <= +now ||
            (!sameDirection(event, from, toward) && !sameDirection(event, toward, from)),
        ),
  }
}

export function rapportScore(game: Game, from: string, toward: string, now = nowFor(game)) {
  const points = (game.rapportEvents ?? [])
    .filter((event) => sameDirection(event, from, toward) && Date.parse(event.at) <= +now)
    .reduce((sum, event) => {
      const weeks = (+now - Date.parse(event.at)) / (7 * 86400000)
      return sum + rapportPoints[event.kind] * 2 ** -weeks
    }, 50)
  return Math.round(Math.max(0, Math.min(100, points)))
}

export function requestHasRapportPenalties(game: Game, mission: Mission) {
  const [recipient] = mission.assigned
  return (
    !mission.private &&
    mission.assigned.length === 1 &&
    mission.owner !== recipient &&
    allowsRapportPenalty(game, mission.owner, recipient) &&
    allowsRapportPenalty(game, recipient, mission.owner)
  )
}

function applyRapport(game: Game, mission: Mission, next: Mission, now: Date) {
  const events = game.rapportEvents ?? []
  if (mission.private || next.state === mission.state) return events
  const player = game.player
  const record = (from: string, toward: string, kind: RapportEvent['kind'], at = now.toISOString()) => ({
    from,
    toward,
    mission: mission.id,
    kind,
    at,
  })
  if (mission.state === 'incoming' && requestHasRapportPenalties(game, mission)) {
    if (next.state === 'declined') return [...events, record(mission.owner, player, 'declined')]
    if (next.state === 'active' && mission.deadline)
      return [...events, record(mission.owner, player, 'missed', mission.deadline)]
  }
  const kept = events.filter(
    (event) =>
      event.mission !== mission.id ||
      event.kind !== 'missed' ||
      (next.state !== 'completed' && Date.parse(event.at) <= +now),
  )
  if (next.state !== 'completed') return kept
  const crew = players.map(({ id }) => id)
  const contributors = next.done ?? []
  const positive = contributors.flatMap((toward) => {
    const observers =
      crew.includes(mission.owner) && !mission.assigned.includes(mission.owner)
        ? [mission.owner]
        : mission.assigned.length > 1
          ? mission.assigned
          : (mission.affectsAffinity ??
              (mission.place === 'home' || ['relationship', 'crew'].includes(mission.category)))
            ? crew
            : []
    return observers
      .filter((from) => from !== toward && crew.includes(from))
      .map((from) => record(from, toward, 'completed'))
  })
  return [...kept, ...positive]
}

export const organizationXP = 50
export type OrganizerAction = 'organize' | 'reveal'

export function canOrganize(mission: Mission, actor: string, now: Date) {
  return (
    mission.organizer === actor &&
    !mission.organizedAt &&
    ['upcoming', 'available', 'active', 'completed'].includes(status(mission, now))
  )
}

export function organizeMission(game: Game, id: string, action: OrganizerAction, now = nowFor(game)): Game {
  const mission = game.missions.find((item) => item.id === id)
  if (!mission || mission.organizer !== game.player) return game
  const state = status(mission, now)
  if (
    action === 'organize'
      ? !canOrganize(mission, game.player, now)
      : !mission.private || !['available', 'upcoming'].includes(state)
  )
    return game
  const next =
    action === 'organize' ? { ...mission, organizedAt: now.toISOString() } : { ...mission, private: false }
  return {
    ...game,
    missions: game.missions.map((item) => (item.id === id ? next : item)),
    awards:
      action === 'reveal'
        ? game.awards
        : [
            ...game.awards,
            {
              id: id + ':' + game.player + ':organization',
              player: game.player,
              xp: organizationXP,
              category: 'relationship',
              mission: id,
              kind: 'organization',
            },
          ],
  }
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
    !(m.private && m.organizer) &&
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
  return {
    ...game,
    awards,
    rapportEvents: applyRapport(game, m, next, now),
    missions: game.missions.map((x) => (x.id === id ? next : x)),
  }
}
export const levelFor = (xp: number) => Math.floor(xp / 250) + 1
export const total = (game: Game, player = game.player) =>
  (game.baseXP ?? 1120) + game.awards.filter((a) => a.player === player).reduce((s, a) => s + a.xp, 0)
export const achievementGroups = ['general', 'self', 'relationship', 'crew', 'pet', 'world'] as const
export type AchievementGroup = (typeof achievementGroups)[number]
type AchievementMatch = (award: Award, mission: Mission | undefined) => boolean
type Achievement = {
  id: string
  title: string
  hint: string
  group: AchievementGroup
  goal: number
  starter?: boolean
  match?: AchievementMatch
  measure?: 'xp' | 'categories' | 'places' | 'pets'
}

const categoryIs =
  (category: Category): AchievementMatch =>
  (award) =>
    award.category === category
const named =
  (category: Category, pattern: RegExp): AchievementMatch =>
  (award, mission) =>
    award.category === category && pattern.test(mission?.title ?? '')
const coOp: AchievementMatch = (_, mission) => (mission?.assigned.length ?? 0) > 1
const sideQuest: AchievementMatch = (_, mission) => mission?.kind === 'request'
const pinned: AchievementMatch = (_, mission) => mission?.place === 'map' && !!mission.point
const atHome: AchievementMatch = (_, mission) => mission?.place === 'home'
const recurring: AchievementMatch = (_, mission) => !!mission?.recurrence
const objectives: AchievementMatch = (_, mission) => !!mission?.objectives?.length

export const achievements: readonly Achievement[] = [
  { id: 'first', title: 'First Move', hint: 'Complete your first mission', group: 'general', goal: 1 },
  {
    id: 'arrival',
    title: 'District Arrival',
    hint: 'Open your world',
    group: 'general',
    goal: 1,
    starter: true,
  },
  { id: 'regular', title: 'District Regular', hint: 'Complete 10 missions', group: 'general', goal: 10 },
  { id: 'seasoned', title: 'Main Character', hint: 'Complete 25 missions', group: 'general', goal: 25 },
  { id: 'legend', title: 'Local Legend', hint: 'Complete 100 missions', group: 'general', goal: 100 },
  {
    id: 'variety',
    title: 'A Little of Everything',
    hint: 'Earn XP in 4 different categories',
    group: 'general',
    goal: 4,
    measure: 'categories',
  },
  {
    id: 'thousand',
    title: 'A Thousand Little Wins',
    hint: 'Earn 1,000 XP from missions',
    group: 'general',
    goal: 1000,
    measure: 'xp',
  },
  {
    id: 'checklist',
    title: 'The Whole Plan',
    hint: 'Complete 5 missions with objectives',
    group: 'general',
    goal: 5,
    match: objectives,
  },
  {
    id: 'ritual',
    title: 'Little Rituals',
    hint: 'Complete 5 recurring missions',
    group: 'general',
    goal: 5,
    match: recurring,
  },
  {
    id: 'self-first',
    title: 'Me Time',
    hint: 'Complete your first personal mission',
    group: 'self',
    goal: 1,
    match: categoryIs('self'),
  },
  {
    id: 'self-five',
    title: 'Recharge Station',
    hint: 'Complete 5 personal missions',
    group: 'self',
    goal: 5,
    match: categoryIs('self'),
  },
  {
    id: 'self-twenty',
    title: 'In My Element',
    hint: 'Complete 20 personal missions',
    group: 'self',
    goal: 20,
    match: categoryIs('self'),
  },
  {
    id: 'grass',
    title: 'Touch Grass',
    hint: 'Complete 10 walking missions',
    group: 'self',
    goal: 10,
    match: named('self', /walk|touch grass|прогул|пройти|свежий воздух/iu),
  },
  {
    id: 'water',
    title: 'Water Break',
    hint: 'Complete 5 hydration missions',
    group: 'self',
    goal: 5,
    match: named('self', /hydration|drink water|выпей вод|водный баланс|пить воду/iu),
  },
  {
    id: 'rest',
    title: 'Do Not Disturb',
    hint: 'Complete 5 rest missions',
    group: 'self',
    goal: 5,
    match: named('self', /rest|nap|break|wind down|отдох|отдых|перерыв/iu),
  },
  {
    id: 'relationship-first',
    title: 'The Little Things',
    hint: 'Complete your first relationship mission',
    group: 'relationship',
    goal: 1,
    match: categoryIs('relationship'),
  },
  {
    id: 'relationship-ten',
    title: 'In Sync',
    hint: 'Complete 10 relationship missions',
    group: 'relationship',
    goal: 10,
    match: categoryIs('relationship'),
  },
  {
    id: 'relationship-xp',
    title: 'Good Together',
    hint: 'Earn 1,000 Relationship XP',
    group: 'relationship',
    goal: 1000,
    measure: 'xp',
    match: categoryIs('relationship'),
  },
  {
    id: 'caffeine',
    title: 'Caffeine Dealer',
    hint: 'Complete 10 coffee missions',
    group: 'relationship',
    goal: 10,
    match: named('relationship', /coffee|caffeine|кофе|кофеин/iu),
  },
  {
    id: 'kiss',
    title: 'Seal It with a Kiss',
    hint: 'Complete 5 kiss missions',
    group: 'relationship',
    goal: 5,
    match: named('relationship', /^(kiss|поцелуй)$/iu),
  },
  {
    id: 'hug',
    title: 'Hug Dealer',
    hint: 'Complete 5 hug missions',
    group: 'relationship',
    goal: 5,
    match: named('relationship', /^(hugs?|обнимашки)$/iu),
  },
  {
    id: 'request-first',
    title: 'Message Received',
    hint: 'Complete a side quest from another player',
    group: 'crew',
    goal: 1,
    match: sideQuest,
  },
  {
    id: 'request-ten',
    title: 'Always on the Radio',
    hint: 'Complete 10 side quests from other players',
    group: 'crew',
    goal: 10,
    match: sideQuest,
  },
  {
    id: 'coop-first',
    title: 'Better in Co-op',
    hint: 'Complete your first co-op mission',
    group: 'crew',
    goal: 1,
    match: coOp,
  },
  {
    id: 'coop-five',
    title: 'Crew Chemistry',
    hint: 'Complete 5 co-op missions',
    group: 'crew',
    goal: 5,
    match: coOp,
  },
  {
    id: 'crew',
    title: 'Partners in Crime',
    hint: 'Complete 25 co-op missions',
    group: 'crew',
    goal: 25,
    match: coOp,
  },
  {
    id: 'home',
    title: 'Home Sweet HQ',
    hint: 'Complete 10 missions at Home Base',
    group: 'crew',
    goal: 10,
    match: atHome,
  },
  {
    id: 'pet-first',
    title: 'The Boss Has Noticed',
    hint: 'Complete your first pet-care mission',
    group: 'pet',
    goal: 1,
    match: categoryIs('pet'),
  },
  {
    id: 'cats',
    title: 'Cat Mafia',
    hint: 'Complete 7 pet-care missions',
    group: 'pet',
    goal: 7,
    match: categoryIs('pet'),
  },
  {
    id: 'pet-twenty',
    title: 'On the Boss’s Payroll',
    hint: 'Complete 20 pet-care missions',
    group: 'pet',
    goal: 20,
    match: categoryIs('pet'),
  },
  {
    id: 'pet-xp',
    title: 'Trusted Human',
    hint: 'Earn 1,000 Pet Care XP',
    group: 'pet',
    goal: 1000,
    measure: 'xp',
    match: categoryIs('pet'),
  },
  {
    id: 'pet-two',
    title: 'Friends of the Furry',
    hint: 'Complete missions for 2 different pets',
    group: 'pet',
    goal: 2,
    measure: 'pets',
    match: categoryIs('pet'),
  },
  {
    id: 'map-first',
    title: 'Pin Drop',
    hint: 'Complete your first mission on the map',
    group: 'world',
    goal: 1,
    match: pinned,
  },
  {
    id: 'map-ten',
    title: 'Around the Block',
    hint: 'Complete 10 missions on the map',
    group: 'world',
    goal: 10,
    match: pinned,
  },
  {
    id: 'map-three',
    title: 'Local Knowledge',
    hint: 'Complete missions at 3 different map locations',
    group: 'world',
    goal: 3,
    match: pinned,
    measure: 'places',
  },
  {
    id: 'map-ten-places',
    title: 'Off the Beaten Path',
    hint: 'Complete missions at 10 different map locations',
    group: 'world',
    goal: 10,
    match: pinned,
    measure: 'places',
  },
  {
    id: 'mystery',
    title: 'Open the Mystery Box',
    hint: 'Complete 3 mystery missions',
    group: 'world',
    goal: 3,
    match: categoryIs('mystery'),
  },
]

export function achievementProgress(game: Game) {
  const missions = new Map(game.missions.map((mission) => [mission.id, mission]))
  const progress = game.awards
    .filter((award) => award.player === game.player)
    .map((award) => ({ award, mission: missions.get(award.mission) }))
  return achievements.map((achievement) => {
    const entries = progress.filter(
      ({ award, mission }) =>
        (award.kind !== 'organization' || achievement.measure === 'xp') &&
        (!achievement.match || achievement.match(award, mission)),
    )
    let count = achievement.starter ? 1 : entries.length
    if (achievement.measure === 'xp') count = entries.reduce((sum, { award }) => sum + award.xp, 0)
    if (achievement.measure === 'categories') count = new Set(entries.map(({ award }) => award.category)).size
    if (achievement.measure === 'places')
      count = new Set(
        entries.flatMap(({ mission }) =>
          mission?.point ? [mission.point.map((value) => value.toFixed(4)).join(',')] : [],
        ),
      ).size
    if (achievement.measure === 'pets')
      count = new Set(
        entries.flatMap(({ award, mission }) => {
          const pet = mission?.petId ?? (award.contact === 'boss' ? award.contact : undefined)
          return pet ? [pet] : []
        }),
      ).size
    return { ...achievement, count }
  })
}

export const achievementCount = (game: Game, achievement: Achievement) =>
  achievementProgress(game).find(({ id }) => id === achievement.id)?.count ?? 0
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
