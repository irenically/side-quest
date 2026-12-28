import type { Memory, MemoryAccess } from './memories'
import { vilniusCalendarDay, type LithuanianHoliday } from './lithuanianCalendar'
import type { Birthday, BirthdayEdit } from './birthdays'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { MissionChanges } from './MissionEditor'
import type { Action, Award, Favorite, Game, Mission, OrganizerAction, RapportEvent } from './game'

export interface Player {
  id: string
  name: string
  title: string
  initial: string
  login: string
  displayName?: string
  avatarUrl?: string
}
export type Crew = { id: string; name: string }
export type Pet = {
  id: string
  name: string
  species: string
  nickname: string | null
  description: string | null
  npcRole: string | null
  avatarPath: string | null
  avatarUrl?: string
}
type PetRow = Pick<Pet, 'id' | 'name' | 'species' | 'nickname' | 'description'> & {
  npc_role: string | null
  avatar_path: string | null
}
export type PetEdit = Pick<Pet, 'name' | 'species' | 'nickname' | 'description' | 'npcRole'> & {
  avatar?: File | null
}

export type ProfileEdit = { displayName: string | null; avatar?: File | null }
const avatarBucket = 'side-quest-avatars'
const petBucket = 'side-quest-pet-portraits'

type ProfileRow = { id: string; nickname: string; display_name: string | null; avatar_path: string | null }

type MissionRow = {
  id: string
  owner_id: string
  organizer_id: string | null
  organized_at: string | null
  surprise_slot: number | null
  template_id: string | null
  occurrence_key: string | null
  mission_templates: {
    definition: {
      cadence?: Mission['recurrence']
      weekdays?: number[]
      clock?: string
      close?: string
      anchor?: string
      seed?: string
    }
    next_release: string | null
    timezone: string
  } | null
  title: string
  description: string
  category: Mission['category']
  xp: number
  place: Mission['place'] | 'favorite'
  location_label: string | null
  latitude: number | null
  longitude: number | null
  location_id: string | null
  pet_id: string | null
  state: Mission['state']
  release_at: string
  preferred_at: string | null
  deadline_at: string | null
  private: boolean
  affects_affinity: boolean | null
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

export async function savePet(client: SupabaseClient, crew: string, edit: PetEdit, previous?: Pet) {
  const id = previous?.id ?? crypto.randomUUID()
  const storage = client.storage.from(petBucket)
  const changes: Omit<PetRow, 'id' | 'avatar_path'> & { avatar_path?: string | null } = {
    name: edit.name,
    species: edit.species,
    nickname: edit.nickname,
    description: edit.description,
    npc_role: edit.npcRole,
  }
  if (edit.avatar) {
    const path = crew + '/' + id + '/' + crypto.randomUUID() + '.jpg'
    data(await storage.upload(path, await resizeAvatar(edit.avatar), { contentType: 'image/jpeg' }))
    changes.avatar_path = path
  } else if (edit.avatar === null) changes.avatar_path = null
  let result
  if (previous) {
    let update = client.from('pets').update(changes).eq('crew_id', crew).eq('id', id)
    if (edit.avatar !== undefined) {
      update = previous.avatarPath
        ? update.eq('avatar_path', previous.avatarPath)
        : update.is('avatar_path', null)
    }
    result = await update.select('id').single()
  } else {
    result = await client.from('pets').insert({ ...changes, id, crew_id: crew })
  }
  if (result.error) {
    if (result.error.code && changes.avatar_path) await storage.remove([changes.avatar_path])
    throw result.error
  }
  if (edit.avatar !== undefined && previous?.avatarPath) await storage.remove([previous.avatarPath])
}

export async function deletePet(client: SupabaseClient, crew: string, id: string) {
  const pet = data(
    await client
      .from('pets')
      .delete()
      .eq('crew_id', crew)
      .eq('id', id)
      .select('avatar_path')
      .maybeSingle<{ avatar_path: string | null }>(),
  )
  if (pet?.avatar_path) await client.storage.from(petBucket).remove([pet.avatar_path])
}

export async function saveHomeBase(client: SupabaseClient, crew: string, [lng, lat]: [number, number]) {
  data(await client.rpc('sq_save_home_base', { crew, lat, lng }))
}

export type SharedLocation = { player_id: string; longitude: number; latitude: number; shared_at: string }

export async function loadSharedLocations(client: SupabaseClient, crew: string) {
  return data(
    await client
      .from('sq_shared_locations')
      .select('player_id,longitude,latitude,shared_at')
      .eq('crew_id', crew)
      .returns<SharedLocation[]>(),
  )
}

export async function saveSharedLocation(
  client: SupabaseClient,
  crew: string,
  point: [number, number] | null,
) {
  data(
    await client.rpc('sq_share_location', {
      group_id: crew,
      lng: point?.[0] ?? null,
      lat: point?.[1] ?? null,
    }),
  )
}

type RapportRow = {
  from_id: string
  toward_id: string
  mission_id: string
  kind: RapportEvent['kind']
  at: string
}

async function loadRapportEvents(client: SupabaseClient, crew: string): Promise<RapportEvent[]> {
  const events: RapportEvent[] = []
  const size = 500
  for (let offset = 0; ; offset += size) {
    const page = data(
      await client
        .from('sq_rapport_events')
        .select('from_id,toward_id,mission_id,kind,at')
        .eq('crew_id', crew)
        .order('mission_id')
        .order('from_id')
        .order('toward_id')
        .order('kind')
        .range(offset, offset + size - 1)
        .returns<RapportRow[]>(),
    )
    events.push(
      ...page.map((row) => ({
        from: row.from_id,
        toward: row.toward_id,
        mission: row.mission_id,
        kind: row.kind,
        at: row.at,
      })),
    )
    if (page.length < size) return events
  }
}

export async function saveRapportConsent(
  client: SupabaseClient,
  crew: string,
  partner: string,
  enabled: boolean,
) {
  data(await client.rpc('sq_set_rapport_consent', { group_id: crew, partner, opt_in: enabled }))
}

export async function loadLiveWorld(client: SupabaseClient, user: string, crew: string) {
  const [roster, rows, xp, places, pref, pets, birthdays, holidays, rapportConsent, rapportEvents] =
    await Promise.all([
      client
        .from('profiles')
        .select('id,nickname,display_name,avatar_path')
        .order('nickname')
        .returns<ProfileRow[]>(),
      client
        .from('mission_instances')
        .select(
          '*,mission_templates(definition,next_release,timezone),mission_participants(player_id),mission_completions(player_id),mission_objectives(ordinal,title,completed_at)',
        )
        .eq('crew_id', crew)
        .order('release_at', { ascending: false })
        .returns<MissionRow[]>(),
      client
        .from('xp_transactions')
        .select('mission_id,player_id,amount,category,award_kind')
        .eq('player_id', user)
        .order('earned_at')
        .returns<
          {
            mission_id: string
            player_id: string
            amount: number
            category: Award['category']
            award_kind: 'completion' | 'organization'
          }[]
        >(),
      client.from('saved_locations').select('id,name,latitude,longitude,home_base').eq('crew_id', crew),
      client.from('user_preferences').select('settings').eq('player_id', user).maybeSingle(),
      client
        .from('pets')
        .select('id,name,species,nickname,description,npc_role,avatar_path')
        .eq('crew_id', crew)
        .order('name')
        .returns<PetRow[]>(),
      client
        .from('sq_birthdays')
        .select(
          'id,member_id,contact_name,birth_month,birth_day,remind_days,occasion_kind,occasion_year,holiday_code',
        )
        .eq('crew_id', crew)
        .returns<Birthday[]>(),
      client.rpc('sq_lithuanian_days', { first_year: vilniusCalendarDay(new Date()).getUTCFullYear() }),
      client.from('sq_rapport_consent').select('from_id,toward_id').eq('crew_id', crew).eq('enabled', true),
      loadRapportEvents(client, crew),
    ])
  const profiles = data(roster)
  const avatarPaths = profiles.flatMap((p) => (p.avatar_path ? [p.avatar_path] : []))
  const signed = avatarPaths.length
    ? (await client.storage.from(avatarBucket).createSignedUrls(avatarPaths, 600)).data
    : null
  const urls = new Map(signed?.map((item) => [item.path, item.signedUrl]))
  const players: Player[] = profiles.map((p) => {
    const name = p.display_name || p.nickname
    return {
      id: p.id,
      name,
      login: p.nickname,
      displayName: p.display_name ?? undefined,
      initial: Array.from(name)[0]?.toLocaleUpperCase() || '?',
      title: 'Crew member',
      avatarUrl: urls.get(p.avatar_path) ?? undefined,
    }
  })
  const locations = data(places)
  const base = locations.find((place) => place.home_base)
  const homeBase: [number, number] | undefined = base && [base.longitude, base.latitude]
  const favorites: Favorite[] = locations
    .filter((place) => !place.home_base)
    .map((p) => ({ id: p.id, name: p.name, point: [p.longitude, p.latitude] }))
  const missions: Mission[] = data(rows).map((m) => {
    const favorite = favorites.find((p) => p.id === m.location_id)
    const assigned = m.mission_participants.map((p) => p.player_id)
    const sent = !assigned.includes(m.owner_id)
    const plan = m.mission_templates?.definition
    const recurrence = plan?.cadence
    return {
      id: m.id,
      owner: m.owner_id,
      organizer: m.organizer_id ?? undefined,
      organizedAt: m.organized_at ?? undefined,
      surprise: m.surprise_slot != null,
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
      recurrence,
      reset: plan?.clock,
      endTime: plan?.close,
      repeatStart: plan?.anchor,
      repeatSeed: plan?.seed,
      weekdays: plan?.weekdays,
      template: m.template_id ?? undefined,
      occurrence: m.occurrence_key ?? undefined,
      timezone: m.mission_templates?.timezone,
      repeatStopped: m.mission_templates?.next_release === null,
      private: m.private,
      affectsAffinity: m.affects_affinity ?? undefined,
      rule: m.completion_rule,
      sequential: m.sequential,
      notify: m.notify,
      petId: m.pet_id ?? undefined,
      contact: sent ? (m.owner_id === user ? assigned[0] : m.owner_id) : undefined,
      kind:
        m.surprise_slot != null
          ? 'event'
          : sent
            ? 'request'
            : assigned.length > 1
              ? 'coop'
              : m.category === 'pet'
                ? 'pet'
                : recurrence === 'daily'
                  ? 'daily'
                  : recurrence === 'weekly'
                    ? 'weekly'
                    : 'personal',
      done: m.mission_completions.map((p) => p.player_id),
      objectives: m.mission_objectives
        .sort((a, b) => a.ordinal - b.ordinal)
        .map((objective) => ({ title: objective.title, checked: !!objective.completed_at })),
    }
  })
  const missionContacts = new Map(missions.map((m) => [m.id, m.petId ?? m.contact]))
  const saved = data(pref)?.settings as Partial<Pick<Game, 'settings' | 'tracking' | 'dismissed'>> | undefined
  const game: Game = {
    player: user,
    baseXP: 0,
    rapportConsent: data(rapportConsent).map((pair) => ({ from: pair.from_id, toward: pair.toward_id })),
    rapportEvents,
    missions,
    templates: [],
    awards: data(xp).map((a) => ({
      id: a.mission_id + ':' + a.player_id + (a.award_kind === 'organization' ? ':organization' : ''),
      kind: a.award_kind === 'organization' ? 'organization' : undefined,
      mission: a.mission_id,
      player: a.player_id,
      xp: a.amount,
      category: a.category,
      contact: missionContacts.get(a.mission_id),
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
  const petRows = data(pets)
  const petPaths = petRows.flatMap((pet) => (pet.avatar_path ? [pet.avatar_path] : []))
  const portraits = petPaths.length
    ? (await client.storage.from(petBucket).createSignedUrls(petPaths, 600)).data
    : null
  const portraitUrls = new Map(portraits?.map((item) => [item.path, item.signedUrl]))
  const contacts: Pet[] = petRows.map(({ npc_role, avatar_path, ...pet }) => ({
    ...pet,
    npcRole: npc_role,
    avatarPath: avatar_path,
    avatarUrl: portraitUrls.get(avatar_path) ?? undefined,
  }))
  return {
    game,
    players,
    pets: contacts,
    homeBase,
    birthdays: data(birthdays),
    holidays: data(holidays) as LithuanianHoliday[],
  }
}

export async function createLiveMission(
  client: SupabaseClient,
  crew: string,
  m: Mission,
  saveLocation: boolean,
) {
  const common = {
    crew,
    label: m.title,
    details: m.description,
    kind: m.category,
    reward: m.xp,
    recipients: m.assigned,
    scope: m.place,
    lat: m.point?.[1] ?? null,
    lng: m.point?.[0] ?? null,
    location_label: m.location ?? null,
    objectives: m.objectives?.map((item) => item.title) ?? [],
    sequential: m.sequential ?? false,
    notify: m.notify ?? false,
    save_location: saveLocation,
  }
  if (m.organizer) {
    data(
      await client.rpc('sq_create_organized', {
        ...common,
        starts: m.release ?? null,
        closes: m.deadline ?? null,
        preferred: m.preferred ?? null,
        surprise: !!m.private,
        pet: m.petId ?? null,
      }),
    )
    return
  }
  const args = { ...common, restricted: m.private ?? false, require_all: m.rule === 'all' }
  if (m.affectsAffinity !== undefined) {
    data(
      await client.rpc('sq_create_personal_with_affinity', {
        draft: {
          ...args,
          affects_affinity: m.affectsAffinity,
          starts: m.release ?? null,
          closes: m.deadline ?? null,
          preferred: m.preferred ?? null,
          start_day: m.repeatStart ?? null,
          cadence: m.recurrence ?? null,
          weekdays: m.weekdays ?? [],
          clock: m.reset ?? null,
          close_clock: m.endTime ?? null,
          zone: m.timezone ?? null,
        },
      }),
    )
    return
  }
  if (m.recurrence) {
    data(
      await client.rpc('sq_create_recurring', {
        ...args,
        pet: m.petId ?? null,
        start_day: m.repeatStart ?? null,
        cadence: m.recurrence,
        weekdays: m.weekdays ?? [],
        clock: m.reset,
        close_clock: m.endTime ?? null,
        zone: m.timezone,
      }),
    )
    return
  }
  data(
    await client.rpc('sq_create_mission', {
      ...args,
      starts: m.release ?? null,
      closes: m.deadline ?? null,
      preferred: m.preferred ?? null,
      ...(m.petId ? { pet: m.petId } : {}),
    }),
  )
}

export async function stopLiveRepeat(client: SupabaseClient, series: string) {
  data(await client.rpc('sq_stop_repeat', { series }))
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
    await client
      .from('user_preferences')
      .upsert({
        player_id: game.player,
        settings: {
          settings: game.settings,
          tracking: game.tracking,
          dismissed: game.dismissed,
          surpriseTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      }),
  )
}

async function resizeAvatar(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)
    throw new Error('Invalid avatar image')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const size = Math.min(image.naturalWidth, image.naturalHeight)
    if (!size) throw new Error('Empty avatar image')
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = Math.min(size, 512)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not resize avatar')
    context.fillStyle = '#211a2b'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(
      image,
      (image.naturalWidth - size) / 2,
      (image.naturalHeight - size) / 2,
      size,
      size,
      0,
      0,
      canvas.width,
      canvas.height,
    )
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode avatar'))),
        'image/jpeg',
        0.88,
      ),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function saveLiveProfile(client: SupabaseClient, user: string, edit: ProfileEdit) {
  const changes: { display_name: string | null; avatar_path?: string | null } = {
    display_name: edit.displayName,
  }
  if (edit.avatar === undefined) {
    data(await client.from('profiles').update(changes).eq('id', user).select('id').single())
    return
  }
  const previous = data<{ avatar_path: string | null }>(
    await client
      .from('profiles')
      .select('avatar_path')
      .eq('id', user)
      .single<{ avatar_path: string | null }>(),
  ).avatar_path
  const bucket = client.storage.from(avatarBucket)
  if (edit.avatar) {
    const path = user + '/' + crypto.randomUUID() + '.jpg'
    data(await bucket.upload(path, await resizeAvatar(edit.avatar), { contentType: 'image/jpeg' }))
    changes.avatar_path = path
  } else changes.avatar_path = null
  const result = await client.from('profiles').update(changes).eq('id', user).select('id').single()
  if (result.error) {
    // On a network failure, the database may already reference the new image.
    if (result.error.code && changes.avatar_path) await bucket.remove([changes.avatar_path])
    throw result.error
  }
  if (previous) await bucket.remove([previous])
}

export async function leaveLiveCrew(client: SupabaseClient) {
  data(await client.rpc('sq_leave_crew'))
}

export async function editLiveMission(
  client: SupabaseClient,
  id: string,
  changes: MissionChanges,
  series: boolean,
) {
  return data(await client.rpc('sq_edit_mission', { mid: id, changes, scope_series: series })) as string
}

export async function saveBirthday(client: SupabaseClient, crew: string, edit: BirthdayEdit, id?: string) {
  const fields = { ...edit, crew_id: crew }
  if (id) {
    data(
      await client.from('sq_birthdays').update(fields).eq('crew_id', crew).eq('id', id).select('id').single(),
    )
  } else if (edit.member_id) {
    data(await client.from('sq_birthdays').upsert(fields, { onConflict: 'crew_id,member_id' }))
  } else {
    data(await client.from('sq_birthdays').insert(fields))
  }
}

export async function removeBirthday(client: SupabaseClient, crew: string, id: string) {
  data(await client.from('sq_birthdays').delete().eq('crew_id', crew).eq('id', id).select('id').single())
}

export async function liveOrganizerAction(client: SupabaseClient, id: string, action: OrganizerAction) {
  data(await client.rpc('sq_organizer_action', { mid: id, verb: action }))
}

export function liveMemoryAccess(client: SupabaseClient, user: string): MemoryAccess {
  return {
    async loadMemories(mission) {
      let query = client
        .from('sq_mission_memories')
        .select('mission_id,author_id,note,photo,updated_at')
        .order('updated_at', { ascending: false })
        .order('mission_id')
        .order('author_id')
      query = mission ? query.eq('mission_id', mission) : query.limit(12)
      return data(await query.returns<Memory[]>())
    },
    async saveMemory(mission, draft) {
      const table = client.from('sq_mission_memories')
      if (!draft) {
        data(await table.delete().eq('mission_id', mission).eq('author_id', user))
        return
      }
      // Write without upsert so conflict resolution never needs UPDATE on the key columns.
      const existing = data(
        await table.select('author_id').eq('mission_id', mission).eq('author_id', user).maybeSingle(),
      )
      if (!existing) {
        const inserted = await table.insert({ mission_id: mission, ...draft })
        if (inserted.error?.code !== '23505') {
          data(inserted)
          return
        }
      }
      data(
        await table
          .update(draft)
          .eq('mission_id', mission)
          .eq('author_id', user)
          .select('mission_id')
          .single(),
      )
    },
  }
}
