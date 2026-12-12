import loginWordmark from './assets/login-wordmark.webp'
import type { LithuanianHoliday } from './lithuanianCalendar'
import type { Birthday, BirthdayEdit } from './birthdays'
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, House, KeyRound, LogOut } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { AccountSettings } from './AccountSettings'
import type { MissionChanges } from './MissionEditor'
import { App } from './App'
import { SetupGuide } from './SetupGuide'
import { disablePush } from './push'
import { useLocale } from './locale'
import { clearInvitation, parseInvitation } from './invitations'
import { authenticate, liveClient, manageLiveAccount, type AuthCode } from './liveClient'
import {
  savePet,
  deletePet,
  createCrew,
  createLiveMission,
  inviteToCrew,
  joinCrew,
  leaveLiveCrew,
  editLiveMission,
  liveMissionAction,
  liveOrganizerAction,
  liveMemoryAccess,
  liveObjective,
  stopLiveRepeat,
  loadCrew,
  loadLiveWorld,
  saveBirthday,
  removeBirthday,
  savePreferences,
  saveRapportConsent,
  saveHomeBase,
  loadSharedLocations,
  saveSharedLocation,
  type SharedLocation,
  saveLiveProfile,
  type Crew,
  type PetEdit,
  type Pet,
  type Player,
  type ProfileEdit,
} from './liveWorld'
import type { MemoryAccess } from './memories'
import type { Action, Game, Mission, OrganizerAction } from './game'

export type LiveAccess = MemoryAccess & {
  game: Game
  sharedLocations: SharedLocation[]
  shareLocation: (point: [number, number] | null) => Promise<void>
  setRapportConsent: (partner: string, enabled: boolean) => Promise<void>
  players: Player[]
  pets: Pet[]
  birthdays: Birthday[]
  holidays: LithuanianHoliday[]
  saveBirthday: (edit: BirthdayEdit, id?: string) => Promise<void>
  removeBirthday: (id: string) => Promise<void>
  homeBase?: [number, number]
  saveBase: (point: [number, number]) => Promise<void>
  crew: Crew
  update: (fn: (game: Game) => Game) => Game
  refresh: () => void
  leaveCrew: () => Promise<void>
  editMission: (id: string, changes: MissionChanges, series: boolean) => Promise<string>
  stopRepeat: (series: string) => Promise<void>
  organizerAction: (id: string, action: OrganizerAction) => Promise<Game>
  missionAction: (id: string, action: Action) => Promise<Game>
  createMission: (mission: Mission, saveLocation: boolean) => Promise<void>
  objective: (id: string, index: number, checked: boolean) => Promise<void>
  invite: () => Promise<string>
  savePet: (pet: PetEdit, current?: Pet) => Promise<void>
  deletePet: (id: string) => Promise<void>
  saveProfile: (edit: ProfileEdit) => Promise<void>
  signOut: () => Promise<void>
}

const authErrors: Record<AuthCode, string> = {
  invalid:
    'Use 3–24 letters, numbers, or underscores in your nickname and a password of at least 8 characters.',
  credentials: 'The nickname or password is incorrect.',
  unavailable_nickname: 'That nickname is already taken.',
  rate_limited: 'Too many attempts. Try again later.',
  unavailable: 'Sign-in is temporarily unavailable.',
}

function AccountScreen({
  children,
  wide = false,
  cinematic = false,
}: {
  children: ReactNode
  wide?: boolean
  cinematic?: boolean
}) {
  const { locale, setLocale, t } = useLocale()
  return (
    <main className={cinematic ? 'account-screen login-screen' : 'account-screen'}>
      <section
        className={
          cinematic ? 'account-card login-card' : wide ? 'account-card crew-onboarding' : 'account-card'
        }
      >
        <header>
          <h1>
            {cinematic ? (
              <img className="login-wordmark" src={loginWordmark} alt="Side Quest" />
            ) : (
              <>
                SIDE <span>QUEST</span>
              </>
            )}
          </h1>
          <select
            aria-label={t('Language')}
            value={locale}
            onChange={(e) => setLocale(e.target.value === 'ru' ? 'ru' : 'en')}
          >
            <option value="en">English</option>
            <option value="ru">Русский</option>
          </select>
          {cinematic && <p>{t('The city has plans of its own.')}</p>}
        </header>
        {children}
      </section>
    </main>
  )
}

function Login({ invited }: { invited: boolean }) {
  const { t } = useLocale()
  const [mode, setMode] = useState<'login' | 'signup' | 'recover'>('login')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AuthCode>()
  const [recovered, setRecovered] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    setError(undefined)
    setBusy(true)
    if (mode === 'recover') {
      const result = await manageLiveAccount('recover', {
        nick: String(fields.get('nick')),
        code: String(fields.get('code')),
        newPassword: String(fields.get('password')),
      })
      setError(result.error)
      if (!result.error) {
        setMode('login')
        setRecovered(true)
      }
    } else {
      setRecovered(false)
      setError(await authenticate(mode, String(fields.get('nick')), String(fields.get('password'))))
    }
    setBusy(false)
  }
  return (
    <AccountScreen cinematic>
      <h2>
        {t(mode === 'recover' ? 'Reset password' : mode === 'login' ? 'Enter the game' : 'Create account')}
      </h2>
      {recovered && <p role="status">{t('Password reset. Sign in with your new password.')}</p>}
      {invited && <p>{t('Sign in or create an account to accept your crew invitation.')}</p>}
      <form className="mission-form" onSubmit={submit}>
        <label>
          {t('Nickname')}
          <input
            name="nick"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            minLength={3}
            maxLength={24}
          />
        </label>
        {mode === 'recover' && (
          <label>
            {t('Recovery code')}
            <input
              name="code"
              required
              minLength={64}
              maxLength={64}
              spellCheck={false}
              autoCapitalize="none"
            />
          </label>
        )}
        <label>
          {t(mode === 'recover' ? 'New password' : 'Password')}
          <input
            key={mode}
            name="password"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            required
            minLength={8}
            maxLength={72}
          />
        </label>
        {error && (
          <p role="alert">
            {t(
              mode === 'recover' && error === 'credentials'
                ? 'The nickname or recovery code is incorrect.'
                : authErrors[error],
            )}
          </p>
        )}
        <button className="button primary login-submit" disabled={busy}>
          {t(
            busy
              ? 'Please wait…'
              : mode === 'recover'
                ? 'Reset password'
                : mode === 'login'
                  ? 'Sign in'
                  : 'Create account',
          )}
          {mode === 'login' && !busy && <ArrowRight size={19} aria-hidden />}
        </button>
      </form>
      <div className="account-links">
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => {
            setMode(mode === 'login' ? 'signup' : 'login')
            setError(undefined)
          }}
        >
          {t(mode === 'login' ? 'Create account' : 'Back to sign in')}
        </button>
        {mode === 'login' && (
          <button
            className="button"
            type="button"
            onClick={() => {
              setMode('recover')
              setError(undefined)
              setRecovered(false)
            }}
          >
            {t('Forgot password?')}
          </button>
        )}
      </div>
      <SetupGuide />
    </AccountScreen>
  )
}

const crewDirections = [
  { id: 'create', title: 'Create crew', detail: 'Name your crew and invite your people.', icon: House },
  {
    id: 'join',
    title: 'Join crew',
    detail: 'Open an invitation link from someone in the crew.',
    icon: KeyRound,
  },
] as const

function CrewOnboarding({
  client,
  refresh,
  invitation,
  dismissInvitation,
}: {
  client: SupabaseClient
  refresh: () => void
  invitation: string | null
  dismissInvitation: () => void
}) {
  const { t } = useLocale()
  const [mode, setMode] = useState<'create' | 'join' | undefined>(invitation ? 'join' : undefined)
  const [drafts, setDrafts] = useState({ create: '', join: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const changeDirection = (next?: typeof mode) => {
    setError(false)
    if (invitation) dismissInvitation()
    setMode(next)
  }
  useEffect(() => {
    heading.current?.focus()
  }, [mode])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!mode || busy) return
    const value = drafts[mode].trim()
    setBusy(true)
    setError(false)
    try {
      if (mode === 'create') await createCrew(client, value)
      else {
        const token = invitation ?? parseInvitation(value)
        if (!token) {
          setError(true)
          return
        }
        await joinCrew(client, token)
        if (invitation) dismissInvitation()
      }
      refresh()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AccountScreen wide>
      {mode ? (
        <>
          <button type="button" className="crew-back" disabled={busy} onClick={() => changeDirection()}>
            <ArrowLeft size={16} /> {t('Back to choices')}
          </button>
          <h2 ref={heading} tabIndex={-1}>
            {t(mode === 'create' ? 'Name your crew' : 'Enter your invitation')}
          </h2>
          <form className="mission-form crew-onboarding-form" onSubmit={submit}>
            {invitation ? (
              <p>{t('Confirm to join the crew that invited you.')}</p>
            ) : (
              <label>
                {t(mode === 'create' ? 'Crew name' : 'Invitation link')}
                <input
                  key={mode}
                  name="crew"
                  required
                  value={drafts[mode]}
                  onChange={(event) => setDrafts({ ...drafts, [mode]: event.target.value })}
                  maxLength={mode === 'create' ? 80 : 2048}
                  type={mode === 'join' ? 'url' : 'text'}
                  spellCheck={false}
                  autoCapitalize={mode === 'join' ? 'none' : undefined}
                  disabled={busy}
                />
              </label>
            )}
            {error && (
              <p role="alert">
                {t(
                  mode === 'join'
                    ? 'This invitation link is invalid, expired, or already used.'
                    : 'Could not create the crew.',
                )}
              </p>
            )}
            <button className="button primary" disabled={busy}>
              {t(busy ? 'Please wait…' : mode === 'create' ? 'Create crew' : 'Join crew')}
            </button>
          </form>
        </>
      ) : (
        <>
          <h2 ref={heading} tabIndex={-1}>
            {t('Choose your path')}
          </h2>
          <div className="crew-directions">
            {crewDirections.map(({ id, title, detail, icon: Icon }) => (
              <button
                type="button"
                key={id}
                className={'crew-direction crew-direction-' + id}
                aria-label={t(title)}
                aria-describedby={'crew-direction-detail-' + id}
                onClick={() => changeDirection(id)}
              >
                <span className="crew-direction-icon" aria-hidden="true">
                  <Icon size={22} />
                </span>
                <span className="crew-direction-arrow" aria-hidden="true">
                  <ArrowUpRight size={20} />
                </span>
                <span className="crew-direction-copy">
                  <strong>{t(title)}</strong>
                  <span id={'crew-direction-detail-' + id}>{t(detail)}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      <AccountSettings
        onSignOut={async () => {
          await client.auth.signOut({ scope: 'local' })
        }}
      />
      <button
        className="crew-back crew-signout"
        type="button"
        disabled={busy}
        onClick={() => void client.auth.signOut({ scope: 'local' })}
      >
        <LogOut size={15} /> {t('Sign out')}
      </button>
    </AccountScreen>
  )
}

function GameSession({
  client,
  user,
  crew,
  onLeave,
}: {
  client: SupabaseClient
  user: string
  crew: Crew
  onLeave: () => void
}) {
  const { t } = useLocale()
  const cache = useQueryClient()
  const key = ['live-world', user, crew.id]
  const query = useQuery({
    queryKey: key,
    queryFn: () => loadLiveWorld(client, user, crew.id),
    refetchInterval: 20000,
  })
  const locationKey = ['shared-locations', user, crew.id]
  const locations = useQuery({
    queryKey: locationKey,
    queryFn: () => loadSharedLocations(client, crew.id),
    refetchInterval: 20000,
  })
  const reload = useCallback(async () => {
    const next = await loadLiveWorld(client, user, crew.id)
    cache.setQueryData(['live-world', user, crew.id], next)
    return next.game
  }, [cache, client, crew.id, user])
  const refresh = useCallback(() => {
    void cache.invalidateQueries({ queryKey: ['live-world', user, crew.id] })
  }, [cache, crew.id, user])
  const prefWrites = useRef(Promise.resolve())
  const [preferenceError, setPreferenceError] = useState(false)
  useEffect(() => {
    const channel = client
      .channel('crew:' + crew.id)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'mission_instances', filter: 'crew_id=eq.' + crew.id },
        refresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'crew_members', filter: 'crew_id=eq.' + crew.id },
        refresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pets', filter: 'crew_id=eq.' + crew.id },
        refresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'saved_locations', filter: 'crew_id=eq.' + crew.id },
        refresh,
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'mission_templates', filter: 'crew_id=eq.' + crew.id },
        refresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sq_birthdays', filter: 'crew_id=eq.' + crew.id },
        refresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sq_rapport_consent', filter: 'crew_id=eq.' + crew.id },
        refresh,
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mission_objectives' }, refresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, refresh)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'xp_transactions', filter: 'player_id=eq.' + user },
        refresh,
      )
      .subscribe()
    return () => {
      void client.removeChannel(channel)
    }
  }, [client, crew.id, refresh, user])
  if (!query.data)
    return (
      <AccountScreen>
        <p role="status">{t(query.isError ? 'Could not load your world.' : 'Loading your world…')}</p>
        {query.isError && (
          <button className="button" onClick={refresh}>
            {t('Try again')}
          </button>
        )}
      </AccountScreen>
    )
  const world: LiveAccess = {
    ...query.data,
    sharedLocations: locations.data ?? [],
    async shareLocation(point) {
      await saveSharedLocation(client, crew.id, point)
      if (!point)
        cache.setQueryData<SharedLocation[]>(locationKey, (rows) =>
          rows?.filter((row) => row.player_id !== user),
        )
      await cache.invalidateQueries({ queryKey: locationKey })
    },
    ...liveMemoryAccess(client, user),
    crew,
    refresh,
    update(fn) {
      const current = cache.getQueryData<typeof query.data>(key) ?? query.data!
      const game = fn(current.game)
      cache.setQueryData(key, { ...current, game })
      prefWrites.current = prefWrites.current
        .then(() => savePreferences(client, game))
        .catch(() => setPreferenceError(true))
      return game
    },
    async setRapportConsent(partner, enabled) {
      await saveRapportConsent(client, crew.id, partner, enabled)
      await reload()
    },
    async saveBirthday(edit, id) {
      await saveBirthday(client, crew.id, edit, id)
      refresh()
    },
    async removeBirthday(id) {
      await removeBirthday(client, crew.id, id)
      refresh()
    },
    async leaveCrew() {
      await leaveLiveCrew(client)
      onLeave()
    },
    async editMission(id, changes, series) {
      const updatedId = await editLiveMission(client, id, changes, series)
      await reload()
      return updatedId
    },
    async stopRepeat(series) {
      await stopLiveRepeat(client, series)
      refresh()
    },
    async organizerAction(id, action) {
      await liveOrganizerAction(client, id, action)
      return reload()
    },
    async missionAction(id, action) {
      await liveMissionAction(client, id, action)
      return reload()
    },
    async createMission(mission, saveLocation) {
      await createLiveMission(client, crew.id, mission, saveLocation)
      await reload()
    },
    async objective(id, index, checked) {
      await liveObjective(client, id, index, checked)
      await reload()
    },
    invite: () => inviteToCrew(client, crew.id),
    async saveBase(point) {
      await saveHomeBase(client, crew.id, point)
      cache.setQueryData<typeof query.data>(key, (current) => current && { ...current, homeBase: point })
      refresh()
    },
    async savePet(pet, current) {
      await savePet(client, crew.id, pet, current)
      refresh()
    },
    async deletePet(id) {
      await deletePet(client, crew.id, id)
      cache.setQueryData<typeof query.data>(
        key,
        (current) =>
          current && {
            ...current,
            pets: current.pets.filter((pet) => pet.id !== id),
            game: {
              ...current.game,
              missions: current.game.missions.map((m) => (m.petId === id ? { ...m, petId: undefined } : m)),
            },
          },
      )
      refresh()
    },
    async saveProfile(edit) {
      await saveLiveProfile(client, user, edit)
      await reload()
    },
    async signOut() {
      await disablePush().catch(() => {})
      const { error } = await client.auth.signOut({ scope: 'local' })
      if (error) throw error
    },
  }
  return (
    <>
      <App live={world} />
      {preferenceError && (
        <button className="toast" role="status" onClick={() => setPreferenceError(false)}>
          {t('Could not save settings.')}
        </button>
      )}
    </>
  )
}

function SignedIn({
  client,
  user,
  invitation,
  dismissInvitation,
}: {
  client: SupabaseClient
  user: string
  invitation: string | null
  dismissInvitation: () => void
}) {
  const { t } = useLocale()
  const crew = useQuery({ queryKey: ['live-crew', user], queryFn: () => loadCrew(client) })
  if (crew.isPending || crew.isError)
    return (
      <AccountScreen>
        <p role="status">{t(crew.isError ? 'Could not load your world.' : 'Loading your world…')}</p>
        {crew.isError && (
          <button className="button" onClick={() => void crew.refetch()}>
            {t('Try again')}
          </button>
        )}
      </AccountScreen>
    )
  if (crew.data && invitation)
    return (
      <AccountScreen>
        <h2>{t('You already have a crew')}</h2>
        <p>{t('Each player can belong to one crew.')}</p>
        <button className="button primary" onClick={dismissInvitation}>
          {t('Continue to your world')}
        </button>
      </AccountScreen>
    )
  return crew.data ? (
    <GameSession
      key={crew.data.id}
      client={client}
      user={user}
      crew={crew.data}
      onLeave={() => void crew.refetch()}
    />
  ) : (
    <CrewOnboarding
      client={client}
      refresh={() => void crew.refetch()}
      invitation={invitation}
      dismissInvitation={dismissInvitation}
    />
  )
}

export function LiveApp() {
  const { t } = useLocale()
  const [session, setSession] = useState<Session | null>()
  const [invitation, setInvitation] = useState(() => parseInvitation(window.location.href))
  const dismissInvitation = () => {
    clearInvitation()
    setInvitation(null)
  }
  const cache = useQueryClient()
  useEffect(() => {
    if (!liveClient) return
    const { data } = liveClient.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT')
        cache.removeQueries({ predicate: ({ queryKey }) => String(queryKey[0]).startsWith('live-') })
      setSession(next)
    })
    return () => data.subscription.unsubscribe()
  }, [cache])
  if (session === undefined || !liveClient)
    return (
      <AccountScreen>
        <p role="status">{t('Loading your world…')}</p>
      </AccountScreen>
    )
  return session ? (
    <SignedIn
      key={session.user.id}
      client={liveClient}
      user={session.user.id}
      invitation={invitation}
      dismissInvitation={dismissInvitation}
    />
  ) : (
    <Login invited={!!invitation} />
  )
}
