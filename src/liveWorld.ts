import type { SupabaseClient } from '@supabase/supabase-js'
import type { Action, Award, Favorite, Game, Mission } from './game'

export interface Player {
  id: string
  name: string
  title: string
  initial: string
}
export type Crew = { id: string; name: string }

type MissionRow = {
  id: string
  owner_id: string
  title: string
  description: string
  category: Mission['category']
  xp: number
  place: Mission['place'] | 'favorite'
  location_label: string | null
  latitude: number | null
  longitude: number | null
  location_id: string | null
  state: Mission['state']
  release_at: string
  preferred_at: string | null
  deadline_at: string | null
  private: boolean
  completion_rule: 'all' | 'shared'
  sequential: boolean
  notify: boolean
  mission_participants: { player_id: string }[]
  mission_completions: { player_id: string }[]
  mission_objectives: { ordinal: number; title: string; completed_at: string | null }[]
}

type Response<T> = { data: T | null; error: { message: string } | null }
function data<T>(result: Response<T>): T {
  if (result.error) throw new Error(result.error.message)
  return result.data as T
}

export async function loadCrew(client: SupabaseClient): Promise<Crew | null> {
  return data(await client.from('crews').select('id,name').maybeSingle<Crew>())
}
export async function createCrew(client: SupabaseClient, label: string) {
  return data(await client.rpc('create_crew', { label }))
}
export async function joinCrew(client: SupabaseClient, code: string) {
  return data(await client.rpc('join_crew', { code }))
}
export async function inviteToCrew(client: SupabaseClient, crew: string) {
  return data(await client.rpc('make_invite', { crew })) as string
}

export async function loadLiveWorld(client: SupabaseClient, user: string, crew: string) {
  const [roster, rows, xp, places, pref] = await Promise.all([
    client.from('profiles').select('id,nickname').order('nickname'),
    client
      .from('mission_instances')
      .select(
        '*,mission_participants(player_id),mission_completions(player_id),mission_objectives(ordinal,title,completed_at)',
      )
      .eq('crew_id', crew)
      .order('release_at', { ascending: false })
      .returns<MissionRow[]>(),
    client
      .from('xp_transactions')
      .select('mission_id,player_id,amount,category')
      .eq('player_id', user)
      .returns<{ mission_id: string; player_id: string; amount: number; category: Award['category'] }[]>(),
    client
      .from('saved_locations')
      .select('id,name,latitude,longitude')
      .eq('crew_id', crew)
      .eq('home_base', false),
    client.from('user_preferences').select('settings').eq('player_id', user).maybeSingle(),
  ])
  const players: Player[] = data(roster).map((p) => ({
    id: p.id,
    name: p.nickname,
    initial: p.nickname[0]?.toUpperCase() || '?',
    title: 'Crew member',
  }))
  const favorites: Favorite[] = data(places).map((p) => ({
    id: p.id,
    name: p.name,
    point: [p.longitude, p.latitude],
  }))
  const missions: Mission[] = data(rows).map((m) => {
    const favorite = favorites.find((p) => p.id === m.location_id)
    const assigned = m.mission_participants.map((p) => p.player_id)
    const sent = !assigned.includes(m.owner_id)
    return {
      id: m.id,
      owner: m.owner_id,
      title: m.title,
      description: m.description,
      category: m.category,
      xp: m.xp,
      assigned,
      place: m.place === 'favorite' ? 'map' : m.place,
      point:
        favorite?.point ??
        (m.longitude !== null && m.latitude !== null ? [m.longitude, m.latitude] : undefined),
      location: favorite?.name ?? m.location_label ?? undefined,
      state: m.state,
      release: m.release_at,
      deadline: m.deadline_at ?? undefined,
      preferred: m.preferred_at ?? undefined,
      private: m.private,
      rule: m.completion_rule,
      sequential: m.sequential,
      notify: m.notify,
      contact: sent ? (m.owner_id === user ? assigned[0] : m.owner_id) : undefined,
      kind: sent ? 'request' : assigned.length > 1 ? 'coop' : m.category === 'pet' ? 'pet' : 'personal',
      done: m.mission_completions.map((p) => p.player_id),
      objectives: m.mission_objectives
        .sort((a, b) => a.ordinal - b.ordinal)
        .map((objective) => ({ title: objective.title, checked: !!objective.completed_at })),
    }
  })
  const saved = data(pref)?.settings as Partial<Pick<Game, 'settings' | 'tracking' | 'dismissed'>> | undefined
  const game: Game = {
    player: user,
    baseXP: 0,
    missions,
    templates: [],
    awards: data(xp).map((a) => ({
      id: a.mission_id + ':' + a.player_id,
      mission: a.mission_id,
      player: a.player_id,
      xp: a.amount,
      category: a.category,
      contact: missions.find((m) => m.id === a.mission_id)?.contact,
    })),
    tracking: saved?.tracking ?? {},
    dismissed: saved?.dismissed ?? {},
    settings: {
      sound: false,
      vibration: false,
      paused: false,
      intensity: 'full',
      quietFrom: '23:00',
      quietTo: '07:00',
      random: false,
      announcements: true,
      ...saved?.settings,
    },
    favorites,
  }
  return { game, players }
}

export async function createLiveMission(
  client: SupabaseClient,
  crew: string,
  m: Mission,
  saveLocation: boolean,
) {
  data(
    await client.rpc('sq_create_mission', {
      crew,
      label: m.title,
      details: m.description,
      kind: m.category,
      reward: m.xp,
      recipients: m.assigned,
      scope: m.place,
      restricted: m.private ?? false,
      require_all: m.rule === 'all',
      starts: m.release ?? null,
      closes: m.deadline ?? null,
      preferred: m.preferred ?? null,
      lat: m.point?.[1] ?? null,
      lng: m.point?.[0] ?? null,
      location_label: m.location ?? null,
      objectives: m.objectives?.map((item) => item.title) ?? [],
      sequential: m.sequential ?? false,
      notify: m.notify ?? false,
      save_location: saveLocation,
    }),
  )
}

export async function liveMissionAction(client: SupabaseClient, id: string, action: Action) {
  if (action === 'archive') data(await client.rpc('sq_archive', { mid: id }))
  else data(await client.rpc('mission_action', { mid: id, verb: action }))
}

export async function liveObjective(client: SupabaseClient, id: string, index: number, checked: boolean) {
  data(await client.rpc('sq_set_objective', { mid: id, item: index + 1, checked }))
}

export async function savePreferences(client: SupabaseClient, game: Game) {
  data(
    await client.from('user_preferences').upsert({
      player_id: game.player,
      settings: { settings: game.settings, tracking: game.tracking, dismissed: game.dismissed },
    }),
  )
}
