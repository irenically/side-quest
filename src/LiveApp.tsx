import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { App } from './App'
import { useLocale } from './locale'
import { authenticate, liveClient, type AuthCode } from './liveClient'
import {
  createCrew,
  createLiveMission,
  inviteToCrew,
  joinCrew,
  liveMissionAction,
  liveObjective,
  loadCrew,
  loadLiveWorld,
  savePreferences,
  saveLiveProfile,
  type Crew,
  type Player,
  type ProfileEdit,
} from './liveWorld'
import type { Action, Game, Mission } from './game'

export type LiveAccess = {
  game: Game
  players: Player[]
  crew: Crew
  update: (fn: (game: Game) => Game) => Game
  refresh: () => void
  missionAction: (id: string, action: Action) => Promise<Game>
  createMission: (mission: Mission, saveLocation: boolean) => Promise<void>
  objective: (id: string, index: number, checked: boolean) => Promise<void>
  invite: () => Promise<string>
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

function AccountScreen({ children }: { children: ReactNode }) {
  const { locale, setLocale, t } = useLocale()
  return (
    <main className="account-screen">
      <section className="account-card">
        <header>
          <h1>
            SIDE <span>QUEST</span>
          </h1>
          <select
            aria-label={t('Language')}
            value={locale}
            onChange={(e) => setLocale(e.target.value === 'ru' ? 'ru' : 'en')}
          >
            <option value="en">English</option>
            <option value="ru">Русский</option>
          </select>
        </header>
        {children}
      </section>
    </main>
  )
}

function Login({ demoLink }: { demoLink: string }) {
  const { t } = useLocale()
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AuthCode>()
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    setError(undefined)
    setBusy(true)
    setError(await authenticate(mode, String(fields.get('nick')), String(fields.get('password'))))
    setBusy(false)
  }
  return (
    <AccountScreen>
      <h2>{t(mode === 'login' ? 'Sign in' : 'Create account')}</h2>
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
        <label>
          {t('Password')}
          <input
            key={mode}
            name="password"
            type="password"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            required
            minLength={8}
            maxLength={72}
          />
        </label>
        {error && <p role="alert">{t(authErrors[error])}</p>}
        <button className="button primary" disabled={busy}>
          {t(busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account')}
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
        <a href={demoLink}>{t('Try the demo')}</a>
      </div>
    </AccountScreen>
  )
}

function CrewOnboarding({ client, refresh }: { client: SupabaseClient; refresh: () => void }) {
  const { t } = useLocale()
  const [mode, setMode] = useState<'create' | 'join'>('create')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const value = String(new FormData(event.currentTarget).get('crew')).trim()
    setBusy(true)
    setError(false)
    try {
      if (mode === 'create') await createCrew(client, value)
      else await joinCrew(client, value)
      refresh()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <AccountScreen>
      <h2>{t('Your household crew')}</h2>
      <p>{t('Create a crew for your household, or join with an invitation code.')}</p>
      <div className="account-links">
        <button
          className="button"
          aria-pressed={mode === 'create'}
          onClick={() => {
            setMode('create')
            setError(false)
          }}
        >
          {t('Create crew')}
        </button>
        <button
          className="button"
          aria-pressed={mode === 'join'}
          onClick={() => {
            setMode('join')
            setError(false)
          }}
        >
          {t('Join crew')}
        </button>
      </div>
      <form className="mission-form" onSubmit={submit}>
        <label>
          {t(mode === 'create' ? 'Crew name' : 'Invitation code')}
          <input
            key={mode}
            name="crew"
            required
            maxLength={mode === 'create' ? 80 : 36}
            spellCheck={false}
            autoCapitalize={mode === 'join' ? 'none' : undefined}
          />
        </label>
        {error && (
          <p role="alert">
            {t(mode === 'join' ? 'The invitation code is invalid or expired.' : 'Could not create the crew.')}
          </p>
        )}
        <button className="button primary" disabled={busy}>
          {t(busy ? 'Please wait…' : mode === 'create' ? 'Create crew' : 'Join crew')}
        </button>
      </form>
      <div className="account-links">
        <button className="button" onClick={() => void client.auth.signOut({ scope: 'local' })}>
          {t('Sign out')}
        </button>
      </div>
    </AccountScreen>
  )
}

function GameSession({ client, user, crew }: { client: SupabaseClient; user: string; crew: Crew }) {
  const { t } = useLocale()
  const cache = useQueryClient()
  const key = ['live-world', user, crew.id]
  const query = useQuery({
    queryKey: key,
    queryFn: () => loadLiveWorld(client, user, crew.id),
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
    async saveProfile(edit) {
      await saveLiveProfile(client, user, edit)
      await reload()
    },
    async signOut() {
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

function SignedIn({ client, user }: { client: SupabaseClient; user: string }) {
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
  return crew.data ? (
    <GameSession client={client} user={user} crew={crew.data} />
  ) : (
    <CrewOnboarding client={client} refresh={() => void crew.refetch()} />
  )
}

export function LiveApp({ demoLink }: { demoLink: string }) {
  const { t } = useLocale()
  const [session, setSession] = useState<Session | null>()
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
    <SignedIn key={session.user.id} client={liveClient} user={session.user.id} />
  ) : (
    <Login demoLink={demoLink} />
  )
}
