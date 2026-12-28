import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  BookOpen,
  Pencil,
  ChevronRight,
  CircleCheck,
  Clock3,
  Crosshair,
  Heart,
  HeartHandshake,
  House,
  List,
  Map as MapIcon,
  MapPin,
  Plus,
  Refrigerator,
  Settings2,
  ShoppingCart,
  Sparkles,
  Target,
  Trophy,
  UtensilsCrossed,
  Users,
  X,
} from 'lucide-react'
import { WorldMap, CategoryIcon } from './WorldMap'
import {
  addMission,
  achievementProgress,
  canNotify,
  canOrganize,
  organizeMission,
  organizationXP,
  type OrganizerAction,
  changeRapportConsent,
  requestHasRapportPenalties,
  categories,
  petTitle,
  levelFor,
  materialize,
  nowFor,
  operate,
  players as demoPlayers,
  status,
  surprisesEnabled,
  total,
  visible,
  type Action,
  type Game,
  type Mission,
  type Category,
} from './game'
import { localizeMission, useLocale } from './locale'
import { useWorld } from './storage'
import type { LiveAccess } from './LiveApp'
import { Avatar } from './Avatar'
import { PetEditor, PetPortrait, petSpeciesLabel } from './PetEditor'
import { invitationLink } from './invitations'
import { SetupGuide } from './SetupGuide'
import { PushSettings } from './PushSettings'
import { ProfileEditor } from './ProfileEditor'
import { Birthdays } from './CrewBirthdays'
import { MissionMemories } from './MissionMemories'
import { canWriteMemory, demoMemoryAccess } from './memories'
import { RapportPanel } from './RapportPanel'
import { AchievementGallery } from './AchievementGallery'
import { AccountSettings } from './AccountSettings'
import { MissionEditor } from './MissionEditor'
import { MissionForm, type Draft } from './MissionForm'
import { AppearanceSetting, categoryTone } from './appearance'
import { Wordmark } from './Wordmark'
import { SettingToggle } from './SettingToggle'

const RecipeBookEmbedded = lazy(() => import('./RecipeBookEmbedded'))

const stamp = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
const dateLabel = (d: string, locale: string) =>
  new Date(d).toLocaleString(locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const tint = (category: Category) => ({ '--accent': categoryTone(category) }) as CSSProperties
const loc = (m: Mission, t: (message: string) => string) =>
  m.place === 'map' ? m.location || t('Pinned location') : m.place === 'home' ? t('Home Base') : t('Anywhere')
const quickInvites = {
  kiss: { label: 'Kiss', description: 'Want a kiss? Only if you feel like it.', icon: Heart },
  hug: { label: 'Hugs', description: 'Want a hug? Only if you feel like it.', icon: HeartHandshake },
} as const
type QuickInvite = keyof typeof quickInvites

const terminal = ['completed', 'expired', 'declined', 'cancelled', 'archived']
const nav = [
  { path: '/', label: 'World', icon: MapIcon },
  { path: '/missions', label: 'Missions', icon: List },
  { path: '/new', label: 'New Mission', icon: Plus },
]
const emptyDraft = {
  title: '',
  description: '',
  category: 'self',
  assignee: 'me',
  xp: 50,
  place: 'anywhere',
} as const
function sound(success: boolean) {
  try {
    const ctx = new AudioContext()
    const start = ctx.currentTime
    const notes = success ? [261.63, 392, 523.25] : [330, 440]
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain(),
        t = start + i * 0.09
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.001, t)
      gain.gain.exponentialRampToValueAtTime(0.13, t + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.3)
    })
    window.setTimeout(() => void ctx.close(), 750)
  } catch {
    /* audio is optional */
  }
}
function MissionCard({ m, now, onClick }: { m: Mission; now: Date; onClick: () => void }) {
  const { t } = useLocale()
  const state = status(m, now)
  return (
    <button className="mission-card" style={tint(m.category)} onClick={onClick}>
      <span className="mission-icon">
        <CategoryIcon category={m.category} />
      </span>
      <span className="mission-info">
        <span className="mission-type">
          {m.surprise
            ? t('SURPRISE QUEST')
            : state === 'incoming'
              ? t('INCOMING SIDE QUEST')
              : state === 'active'
                ? t('IN PROGRESS')
                : m.kind === 'pet'
                  ? t('PET TRANSMISSION')
                  : m.kind === 'daily'
                    ? t('DAILY MISSION')
                    : m.kind === 'coop'
                      ? t('CO-OP MISSION')
                      : state === 'upcoming'
                        ? t('UPCOMING MISSION')
                        : t(categories[m.category].label)}
        </span>
        <strong>{m.title}</strong>
        <small>
          <MapPin size={12} />
          {loc(m, t)}
        </small>
      </span>
      <span className="card-end">
        <b>
          +{m.xp}
          {' ' + t('XP')}
        </b>
        <ChevronRight size={15} />
      </span>
    </button>
  )
}
function Modal({
  children,
  title,
  onClose,
  extra = '',
  settingsLayout = false,
  view,
}: {
  children: ReactNode
  title: string
  onClose: () => void
  extra?: string
  settingsLayout?: boolean
  view?: string
}) {
  const { t } = useLocale()
  const reduced = useReducedMotion()
  const dialog = useRef<HTMLElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const previous = document.activeElement
    const focusable = () =>
      Array.from(
        dialog.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary',
        ) || [],
      ).filter((element) => element.getClientRects().length > 0)
    focusable()[0]?.focus()
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current()
      if (event.key !== 'Tab') return
      const elements = focusable(),
        first = elements[0],
        last = elements.at(-1)
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => {
      window.removeEventListener('keydown', keyboard)
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [])
  useEffect(() => {
    if (view) dialog.current?.querySelector<HTMLButtonElement>('header button')?.focus()
  }, [view])
  return (
    <motion.div
      className={'scrim ' + extra + (settingsLayout ? ' settings-scrim' : '')}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.section
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={settingsLayout ? 'dialog settings-dialog' : 'dialog'}
        initial={reduced ? false : { y: 22, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        onClick={(e) => e.stopPropagation()}
      >
        {settingsLayout ? (
          <>
            <header className="settings-dialog-header">
              <h2>{title}</h2>
              <button className="icon-button" aria-label={t('Close')} onClick={onClose}>
                <X size={20} />
              </button>
            </header>
            <div key={view} className="settings-dialog-body">{children}</div>
          </>
        ) : (
          <>
            <button className="close icon-button" aria-label={t('Close')} onClick={onClose}>
              <X size={20} />
            </button>
            {children}
          </>
        )}
      </motion.section>
    </motion.div>
  )
}
export function DemoApp() {
  const demoWorld = useWorld()
  return <App demoWorld={demoWorld} />
}

export function App(
  access: { live: LiveAccess; demoWorld?: never } | { live?: never; demoWorld: ReturnType<typeof useWorld> },
) {
  const { live } = access
  const { locale, setLocale, t } = useLocale()
  const { game, update, refresh } = live ?? access.demoWorld!
  const players = live?.players ?? demoPlayers
  const [, setTick] = useState(Date.now())
  const now = nowFor(game)
  const navigate = useNavigate()
  const url = useLocation()
  type HomeApp = 'cart' | 'supplies' | 'recipes'
  const requestedHomeApp = new URLSearchParams(url.search).get('home')
  const activeHomeApp: HomeApp | null = requestedHomeApp === 'cart' || requestedHomeApp === 'supplies' || requestedHomeApp === 'recipes'
    ? requestedHomeApp : null
  const [visitedHomeApps, setVisitedHomeApps] = useState<HomeApp[]>([])
  useEffect(() => {
    if (activeHomeApp) setVisitedHomeApps(current => current.includes(activeHomeApp) ? current : [...current, activeHomeApp])
  }, [activeHomeApp])
  const setHomeApp = (app: HomeApp | null) => {
    const params = new URLSearchParams(url.search)
    if (app) params.set('home', app)
    else params.delete('home')
    setHomeAppsOpen(false)
    navigate({ pathname: url.pathname, search: params.toString() ? '?' + params : '', hash: url.hash }, { replace: !app })
  }
  const [quickInvite, setQuickInvite] = useState<QuickInvite>()
  const sendingQuickInvite = useRef(false)
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState(() => {
    const id = new URLSearchParams(window.location.search).get('mission')
    return live && game.missions.some((m) => m.id === id && visible(m, game.player))
      ? (id ?? undefined)
      : undefined
  })
  useEffect(() => {
    const target = new URL(window.location.href)
    if (target.searchParams.has('mission')) {
      target.searchParams.delete('mission')
      window.history.replaceState(window.history.state, '', target)
    }
  }, [])
  useEffect(() => {
    const target = new URL(window.location.href)
    if (!live || !target.searchParams.has('birthdays')) return
    target.searchParams.delete('birthdays')
    window.history.replaceState(window.history.state, '', target)
    void navigate('/profile/dates', { replace: true })
  }, [live, navigate])
  const profilePath = url.pathname === '/crew'
    ? url.hash === '#birthdays' && live ? '/profile/dates' : '/profile/crew'
    : url.pathname === '/reputation' || url.pathname === '/profile/reputation' ? '/profile' : url.pathname
  const inProfile = profilePath === '/profile' || profilePath.startsWith('/profile/')
  const pageBody = useRef<HTMLElement>(null)
  useEffect(() => {
    if (inProfile) pageBody.current?.scrollTo({ top: 0 })
  }, [inProfile, profilePath])
  const [panel, setPanel] = useState<
    'settings' | 'home' | 'inbox' | 'contacts' | 'pet' | 'edit-pet'
  >()
  const [settingsSection, setSettingsSection] = useState<'game' | 'notifications' | 'account'>('game')
  const [contact, setContact] = useState('boss')
  const [feed, setFeed] = useState<'available' | 'upcoming'>('available')
  const [tab, setTab] = useState('Available')
  const [filter, setFilter] = useState('all')
  const [placeFilter, setPlaceFilter] = useState('all')
  const [repeatFilter, setRepeatFilter] = useState(false)
  const [draft, setDraft] = useState<Partial<Draft>>(emptyDraft)
  const [missionPicking, setPicking] = useState(false)
  const [basePicking, setBasePicking] = useState(false)
  const [homeAppsOpen, setHomeAppsOpen] = useState(false)
  const [baseDraft, setBaseDraft] = useState<[number, number]>()
  const picking = missionPicking || basePicking
  const [camera, setCamera] = useState<[number, number]>()
  const [celebrate, setCelebrate] = useState<{ m: Mission; xp: number; level: boolean; unlock: string[] }>()
  const [toast, setToast] = useState('')
  const [online, setOnline] = useState(navigator.onLine)
  const [announcement, setAnnouncement] = useState<string>()
  const reduced = useReducedMotion()
  const player = players.find((p) => p.id === game.player)!
  const ownProfile = live?.players.find((p) => p.id === game.player)
  const displayName = (name: string) => (live ? name : t(name))
  const avatarFor = (id: string) => (
    <Avatar
      id={id}
      name={players.find((p) => p.id === id)?.name}
      url={live?.players.find((p) => p.id === id)?.avatarUrl}
    />
  )
  const contactPet = live?.pets.find((pet) => pet.id === contact)
  const petContact = contact === 'boss' || !!contactPet
  const recipients = players.filter((p) => p.id !== game.player)
  const other = recipients[0]
  const [busy, setBusy] = useState(false)
  const [inviteUrl, setInviteUrl] = useState('')
  const startBasePicker = () => {
    setPanel(undefined)
    setCamera(undefined)
    setBaseDraft(undefined)
    setBasePicking(true)
  }
  const saveBase = async () => {
    if (!live || !baseDraft || busy) return
    setBusy(true)
    try {
      await live.saveBase(baseDraft)
      setBasePicking(false)
      setBaseDraft(undefined)
      setToast(t('Home Base saved.'))
    } catch {
      setToast(t('Could not save Home Base.'))
    } finally {
      setBusy(false)
    }
  }
  const stopRepeat = async (series: string) => {
    if (!live || busy || !window.confirm(t('Stop future repeats? Existing progress is kept.'))) return
    setBusy(true)
    try {
      await live.stopRepeat(series)
      setToast(t('Future repeats stopped.'))
    } catch {
      setToast(t('Could not stop repeats.'))
    } finally {
      setBusy(false)
    }
  }
  const toggleObjective = async (mission: Mission, index: number, checked: boolean) => {
    if (busy) return
    if (live) {
      setBusy(true)
      try {
        await live.objective(mission.id, index, checked)
      } catch {
        setToast(t('Could not update mission.'))
      } finally {
        setBusy(false)
      }
      return
    }
    update((g) => ({
      ...g,
      missions: g.missions.map((m) =>
        m.id === mission.id
          ? { ...m, objectives: m.objectives?.map((o, i) => (i === index ? { ...o, checked } : o)) }
          : m,
      ),
    }))
  }
  const contactXP = game.awards
    .filter((a) => a.player === player.id && a.contact === contact)
    .reduce((n, a) => n + a.xp, 0)
  const xp = total(game),
    level = levelFor(xp)
  const missions = game.missions
    .filter(
      (m) =>
        visible(m, player.id) &&
        (!m.surprise ||
          m.done?.length ||
          (surprisesEnabled(game) && !game.settings.paused && !terminal.includes(status(m, now)))) &&
        (!m.after ||
          game.missions.some(
            (p) => p.id === m.after && p.done?.length && ['completed', 'archived'].includes(p.state),
          )),
    )
    .map((m) => (live && !m.surprise ? m : localizeMission(locale, m)))
  const stateOf = (m: Mission) => status(m, now)
  const canSeeFeed = (m: Mission) =>
    m.assigned.includes(player.id) && (!game.settings.paused || m.category === 'pet')
  const available = missions.filter(
    (m) =>
      canSeeFeed(m) &&
      (m.kind !== 'event' || surprisesEnabled(game)) &&
      ['available', 'incoming', 'active'].includes(stateOf(m)),
  )
  const upcoming = missions.filter((m) => canSeeFeed(m) && stateOf(m) === 'upcoming')
  const incoming = available.filter((m) => stateOf(m) === 'incoming')
  const tracked = available.find((m) => m.id === game.tracking[player.id])
  const mission = missions.find((m) => m.id === selected)
  const memoryProps = {
    access: live ?? demoMemoryAccess(game),
    scope: live?.crew.id ?? 'demo',
    actor: player.id,
    titles: new Map(missions.map((item) => [item.id, item.title])),
    names: new Map(players.map((contact) => [contact.id, displayName(contact.name)])),
  }
  const editSeed = mission?.repeatSeed
    ? (missions.find((m) => m.id === mission.repeatSeed) ?? mission)
    : mission
  const canEdit =
    !!live &&
    !!mission &&
    !mission.surprise &&
    mission.owner === player.id &&
    (mission.template
      ? !mission.repeatStopped
      : !mission.done?.length &&
        !mission.objectives?.some((step) => step.checked) &&
        ['available', 'incoming', 'upcoming'].includes(status(mission, now)))
  const missionPet = live?.pets.find((pet) => pet.id === mission?.petId)
  const waiting = available.find((m) => m.id === announcement)
  const world = url.pathname === '/' || picking
  const localTime = stamp(now)
  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 15000)
    const network = () => setOnline(navigator.onLine)
    window.addEventListener('online', network)
    window.addEventListener('offline', network)
    window.addEventListener('storage', refresh)
    return () => {
      clearInterval(id)
      window.removeEventListener('online', network)
      window.removeEventListener('offline', network)
      window.removeEventListener('storage', refresh)
    }
  }, [refresh])
  useEffect(() => {
    if (live) return
    const next = materialize(game, nowFor(game))
    if (next !== game) update((g) => materialize(g, nowFor(g)))
  })
  useEffect(() => {
    if (announcement && !waiting) {
      setAnnouncement(undefined)
      return
    }
    if (!canNotify(game, localTime) || panel || quickInvite || selected || celebrate || announcement) return
    const next = available.find(
      (m) =>
        (m.notify || m.surprise) &&
        stateOf(m) !== 'active' &&
        !(game.dismissed[player.id] || []).includes(m.id),
    )
    if (next) {
      setAnnouncement(next.id)
      if (game.settings.sound) sound(false)
      if (game.settings.vibration) navigator.vibrate?.(45)
    }
  })
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(''), 2500)
    return () => clearTimeout(id)
  }, [toast])
  const dismiss = (id: string) => {
    setAnnouncement(undefined)
    update((g) => ({
      ...g,
      dismissed: { ...g.dismissed, [g.player]: [...(g.dismissed[g.player] || []), id] },
    }))
  }
  const open = (m: Mission) => {
    setEditing(false)
    setPanel(undefined)
    setSelected(m.id)
  }
  const action = async (m: Mission, act: Action) => {
    if (busy) return
    let updated: Game
    if (live && act !== 'track') {
      setBusy(true)
      try {
        updated = await live.missionAction(m.id, act)
      } catch {
        setToast(t('Could not update mission.'))
        return
      } finally {
        setBusy(false)
      }
    } else updated = update((g) => operate(g, m.id, act))
    const gained = total(updated) - xp
    if (act === 'complete' && gained > 0) {
      const previous = new Map(achievementProgress(game).map(({ id, count }) => [id, count]))
      const unlock = achievementProgress(updated)
        .filter(({ id, count, goal }) => (previous.get(id) ?? 0) < goal && count >= goal)
        .map(({ title }) => title)
      setSelected(undefined)
      setAnnouncement(undefined)
      if (
        game.settings.intensity === 'low' ||
        (m.kind === 'daily' && levelFor(total(updated)) === level && !unlock.length)
      )
        setToast(
          unlock.length
            ? t('Achievement unlocked: {title}', { title: unlock.map((tTitle) => t(tTitle)).join(' · ') })
            : t('Mission passed  ·  +{xp} XP', { xp: gained }),
        )
      else setCelebrate({ m, xp: gained, level: levelFor(total(updated)) > level, unlock })
      if (game.settings.sound) sound(true)
      if (game.settings.vibration) navigator.vibrate?.([35, 45, 65])
    } else if (act === 'complete' && updated.missions.find((x) => x.id === m.id)?.done?.includes(player.id)) {
      setSelected(undefined)
      setToast(t('Contribution recorded. Waiting for your crew.'))
    } else if (act === 'track') {
      setToast(t('Objective tracked'))
      setSelected(undefined)
    } else if (act === 'accept') {
      setToast(t('Mission accepted'))
    } else if (act === 'decline' || act === 'cancel' || act === 'archive') {
      setSelected(undefined)
      setToast(
        act === 'decline'
          ? t('Request declined')
          : act === 'archive'
            ? t('Mission archived')
            : t(m.surprise ? 'Surprise quest skipped' : 'Mission cancelled'),
      )
    }
  }
  const organizerAction = async (mission: Mission, act: OrganizerAction) => {
    if (busy) return
    setBusy(true)
    try {
      const next = live
        ? await live.organizerAction(mission.id, act)
        : update((current) => organizeMission(current, mission.id, act))
      if (act === 'organize' && next.missions.find((item) => item.id === mission.id)?.organizedAt)
        setToast(t('Organization recorded · +{xp} XP', { xp: organizationXP }))
      if (act === 'reveal') setToast(t('Surprise revealed to the crew'))
    } catch {
      setToast(t('Could not update mission.'))
    } finally {
      setBusy(false)
    }
  }
  const create = async (data: Draft, quick = false) => {
    if (busy) return
    const recipient = players.find((p) => p.id === data.recipient && p.id !== player.id) ?? other
    const request = data.assignee === 'partner' && !!recipient
    const scheduled = (s?: string) => (s ? new Date(s).toISOString() : undefined)
    const id = crypto.randomUUID()
    const organizing = data.assignee === 'crew' && players.length > 1 && !!data.organize && !data.recurrence
    const m: Mission = {
      id,
      title: data.title.trim(),
      description: data.description.trim(),
      category: data.category,
      xp: data.xp,
      owner: player.id,
      assigned: request ? [recipient.id] : data.assignee === 'crew' ? players.map((p) => p.id) : [player.id],
      place: data.place,
      point: data.place === 'map' ? data.point : undefined,
      location: data.location || undefined,
      state: request ? 'incoming' : 'available',
      release: scheduled(data.release),
      deadline: scheduled(data.deadline),
      preferred: scheduled(data.preferred),
      recurrence: data.recurrence || undefined,
      repeatStart: data.repeatStart || undefined,
      reset: data.reset || undefined,
      timezone: data.timezone || undefined,
      weekdays: data.weekdays,
      endTime: data.endTime || undefined,
      organizer: organizing ? player.id : undefined,
      private: organizing ? !!data.surprise : data.private && data.assignee === 'me',
      affectsAffinity:
        data.assignee === 'me' && data.category === 'self'
          ? !!data.affectsAffinity && !data.private
          : undefined,
      rule: data.assignee === 'crew' ? (data.shared && !organizing ? 'shared' : 'all') : undefined,
      objectives: data.objectives
        ?.split('\n')
        .map((title) => title.trim())
        .filter(Boolean)
        .map((title) => ({ title, checked: false })),
      sequential: data.sequential,
      notify: data.notify || request,
      petId: data.category === 'pet' ? data.petId || undefined : undefined,
      contact: !live && data.category === 'pet' ? 'boss' : request ? player.id : undefined,
      kind: request
        ? 'request'
        : data.assignee === 'crew'
          ? 'coop'
          : data.category === 'pet'
            ? 'pet'
            : data.recurrence === 'daily'
              ? 'daily'
              : 'personal',
    }
    if (live) {
      setBusy(true)
      try {
        await live.createMission(m, !!data.saveLocation)
      } catch {
        setToast(t('Could not create the mission.'))
        return
      } finally {
        setBusy(false)
      }
    } else
      update((g) => {
        const favorite =
          data.saveLocation && !m.private && m.point && m.location
            ? { id: crypto.randomUUID(), name: m.location, point: m.point }
            : undefined
        return addMission(favorite ? { ...g, favorites: [...(g.favorites || []), favorite] } : g, m, now)
      })
    if (quick) setQuickInvite(undefined)
    else {
      setDraft(emptyDraft)
      navigate('/')
    }
    setToast(request ? t('Side quest sent') : t('Mission added to the world'))
  }
  const sendQuickInvite = async (kind: QuickInvite, recipient: string) => {
    if (busy || sendingQuickInvite.current || !recipients.some((p) => p.id === recipient)) return
    const { label, description } = quickInvites[kind]
    sendingQuickInvite.current = true
    try {
      await create(
        {
          ...emptyDraft,
          title: t(label),
          description: t(description),
          category: 'relationship',
          assignee: 'partner',
          recipient,
        },
        true,
      )
    } finally {
      sendingQuickInvite.current = false
    }
  }
  const journal = missions.filter((m) => {
    const s = stateOf(m)
    const valid =
      tab === 'Sent'
        ? m.owner === player.id && !m.assigned.includes(player.id)
        : tab === 'Available'
          ? s === 'available' && m.assigned.includes(player.id)
          : tab === 'Archived'
            ? ['archived', 'expired', 'declined', 'cancelled'].includes(s)
            : s === tab.toLowerCase() && (tab !== 'Incoming' || m.assigned.includes(player.id))
    return (
      valid &&
      (filter === 'all' || m.category === filter) &&
      (placeFilter === 'all' || m.place === placeFilter) &&
      (!repeatFilter || m.recurrence)
    )
  })
  const clockShift = (minutes: number) =>
    update((g) => {
      const clock = new Date(+nowFor(g) + minutes * 60000).toISOString()
      return materialize({ ...g, clock }, new Date(clock))
    })
  const pref = <K extends keyof Game['settings']>(key: K, value: Game['settings'][K]) =>
    update((g) =>
      !live && key === 'random'
        ? { ...g, surpriseOptIns: { ...g.surpriseOptIns, [g.player]: !!value } }
        : { ...g, settings: { ...g.settings, [key]: value } },
    )
  const switchPlayer = () => {
    if (!other) return
    setSelected(undefined)
    setAnnouncement(undefined)
    setPanel(undefined)
    update((g) => ({ ...g, player: other.id }))
    setToast(t('Now playing as {name}', { name: t(other.name) }))
    if (profilePath === '/profile') navigate(url.state?.returnTo ?? '/')
  }
  const settingsContent = (
    <>
      {live && (
        <div className="settings-sections" role="group" aria-label={t('Settings sections')}>
          {([
            ['game', 'Game'],
            ['notifications', 'Push notifications'],
            ['account', 'Account'],
          ] as const).map(([section, label]) => (
            <button key={section} type="button" className="button"
              aria-pressed={settingsSection === section}
              onClick={() => setSettingsSection(section)}>
              {t(label)}
            </button>
          ))}
        </div>
      )}
      {settingsSection === 'game' && (
        <>
          <AppearanceSetting />
          <section className="gameplay-settings" aria-label={t('GAME OPTIONS')}>
            <div className="options">
              <label>
                {t('Language')}
                <select
                  value={locale}
                  onChange={(e) => setLocale(e.target.value === 'ru' ? 'ru' : 'en')}
                >
                  <option value="en">English</option>
                  <option value="ru">Русский</option>
                </select>
              </label>
              <div className="setting-list">
                {([
                  ['sound', 'Sound effects'],
                  ['vibration', 'Vibration'],
                  ['announcements', 'Mission announcements'],
                  ['random', 'Optional world events'],
                  ['paused', 'Pause optional gameplay'],
                ] as const).map(([key, label]) => (
                  <SettingToggle key={key} label={t(label)}
                    checked={key === 'random' ? surprisesEnabled(game) : (game.settings[key] ?? true)}
                    onChange={(e) => pref(key, e.target.checked)} />
                ))}
              </div>
              <label>
                {t('Animation intensity')}
                <select
                  value={game.settings.intensity}
                  onChange={(e) => pref('intensity', e.target.value as 'low' | 'full')}
                >
                  <option value="full">{t('Cinematic')}</option>
                  <option value="low">{t('Compact')}</option>
                </select>
              </label>
              <fieldset className="gameplay-quiet-hours">
                <legend>{t('In-game quiet hours')}</legend>
                <label>
                  {t('Quiet hours start')}
                  <input type="time" value={game.settings.quietFrom}
                    onChange={(e) => pref('quietFrom', e.target.value)} />
                </label>
                <label>
                  {t('Quiet hours end')}
                  <input type="time" value={game.settings.quietTo}
                    onChange={(e) => pref('quietTo', e.target.value)} />
                </label>
              </fieldset>
            </div>
          </section>
        </>
      )}
      {settingsSection === 'notifications' && live && <PushSettings />}
      {settingsSection === 'account' && live && (
        <>
          <AccountSettings onSignOut={live.signOut} onLeave={live.leaveCrew} inline />
          <button className="button" onClick={() => void live.signOut().catch(() => setToast(t('Could not sign out.')))}>
            {t('Sign out')}
          </button>
        </>
      )}
      {!live && (
        <div className="demo-clock">
          <div className="eyebrow">
            <Clock3 size={13} />
            {' ' + t('DEMO CLOCK')}
          </div>
          <input
            aria-label={t('Demo date and time')}
            type="datetime-local"
            value={new Date(+now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16)}
            onChange={(e) => {
              if (e.target.value) {
                const clock = new Date(e.target.value).toISOString()
                update((g) => materialize({ ...g, clock }, new Date(clock)))
              }
            }}
          />
          <div className="dialog-actions">
            <button className="button" onClick={() => clockShift(60)}>
              {t('+1 hour')}
            </button>
            <button className="button" onClick={() => clockShift(1440)}>
              {t('+1 day')}
            </button>
            <button className="button" onClick={() => clockShift(10080)}>
              {t('+1 week')}
            </button>
            <button className="button" onClick={() => update((g) => ({ ...g, clock: undefined }))}>
              {t('Live time')}
            </button>
          </div>
        </div>
      )}
    </>
  )
  const daytime = now.getHours()
  return (
    <div
      className={
        'shell ' +
        (daytime < 5 || daytime >= 21
          ? 'night'
          : daytime < 11
            ? 'morning'
            : daytime < 17
              ? 'afternoon'
              : 'evening')
      }
    >
      <header className="topbar">
        <NavLink
          to="/"
          className="brand"
          onClick={() => {
            setPicking(false)
            setBasePicking(false)
          }}
        >
          <Wordmark variant="hud" />
        </NavLink>
        <div className="world-status">
          <span className="online-dot" />
          {online ? t('WORLD ONLINE') : t('OFFLINE MODE')}
          <i /> <Clock3 size={14} />
          <button onClick={() => setPanel('settings')} title={t('Open demo clock')}>
            {localTime}
          </button>
        </div>
        <div className="top-actions">
          <button
            className="icon-button notification"
            aria-label={t('Incoming missions')}
            onClick={() => setPanel('inbox')}
          >
            <Bell size={19} />
            {incoming.length > 0 && <b />}
          </button>
          {!live && (
            <button
              className="icon-button settings-button"
              aria-label={t('Settings')}
              onClick={() => setPanel('settings')}
            >
              <Settings2 size={18} />
            </button>
          )}
          <button
            className="profile"
            onClick={() => {
              setPanel(undefined)
              setSelected(undefined)
              setPicking(false)
              setBasePicking(false)
              navigate('/profile', { state: { returnTo: url.pathname + url.hash } })
            }}
            aria-label={t('My profile')}
          >
            {avatarFor(player.id)}
            <span className="profile-name">
              <strong>{displayName(player.name)}</strong>
              <small>
                {t('LEVEL') + ' '}
                {String(level).padStart(2, '0')}{' '}
                <span className="xp-track">
                  <i style={{ width: (xp % 250) / 2.5 + '%' }} />
                </span>
              </small>
            </span>
          </button>
        </div>
      </header>
      {(
        <main className="world" hidden={!world}>
          <div className="world-body">
            <WorldMap
              demo={!live}
              missions={missions.filter(
                (m) =>
                  (!game.settings.paused || m.category === 'pet') &&
                  (m.kind !== 'event' || surprisesEnabled(game)),
              )}
              now={now}
              camera={camera}
              homeBase={live?.homeBase}
              sharedLocations={live?.sharedLocations.map((row) => ({
                ...row,
                name: players.find((contact) => contact.id === row.player_id)?.name ?? t('Crew member'),
              }))}
              locationOwner={player.id}
              shareLocation={live?.shareLocation}
              basePicking={basePicking}
              baseDraft={basePicking ? baseDraft : undefined}
              selected={selected}
              onSelect={open}
              onHome={() => setPanel('home')}
              picking={picking}
              onPick={(point) => {
                if (basePicking) {
                  setBaseDraft(point)
                  return
                }
                setDraft({ ...draft, place: 'map', point })
                setPicking(false)
                navigate('/new')
              }}
            />
            {basePicking && (
              <div className="base-picker-actions">
                <button
                  type="button"
                  className="button"
                  disabled={busy}
                  onClick={() => setBasePicking(false)}
                >
                  {t('Cancel')}
                </button>
                <button
                  type="button"
                  className="button primary"
                  disabled={!baseDraft || busy}
                  onClick={saveBase}
                >
                  {t(busy ? 'Please wait…' : 'Save Home Base')}
                </button>
              </div>
            )}
            {missionPicking && (
              <button className="button pick-back" onClick={() => setPicking(false)}>
                <ArrowLeft size={15} />
                {' ' + t('Back to mission')}
              </button>
            )}
          </div>
          {!picking && (
            <aside className="feed">
              {!!recipients.length && (
                <div className="quick-invites" role="group" aria-label={t('Quick side quests')}>
                  {(Object.keys(quickInvites) as QuickInvite[]).map((kind) => {
                    const { icon: Icon, label } = quickInvites[kind]
                    return (
                      <button
                        key={kind}
                        type="button"
                        className={'button quick-' + kind}
                        disabled={busy}
                        onClick={() => {
                          if (recipients.length > 1) setQuickInvite(kind)
                          else if (other) void sendQuickInvite(kind, other.id)
                        }}
                      >
                        <Icon size={18} aria-hidden="true" /> {t(label)}
                      </button>
                    )
                  })}
                </div>
              )}
              <div className="feed-header">
                <span className="eyebrow">
                  <i />
                  {' ' + t('THE DISTRICT')}
                </span>
                <div>
                  <h2>{t('MISSION FEED')}</h2>
                  <span className="feed-signal">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                </div>
                <p>{t('Find your next move.')}</p>
              </div>
              <div className="feed-tabs">
                <button
                  className={feed === 'available' ? 'current' : ''}
                  onClick={() => setFeed('available')}
                >
                  {t('Available') + ' '}
                  <b>{available.length}</b>
                </button>
                <button className={feed === 'upcoming' ? 'current' : ''} onClick={() => setFeed('upcoming')}>
                  {t('Upcoming') + ' '}
                  <b>{upcoming.length}</b>
                </button>
              </div>
              {tracked && (
                <button className="tracked" style={tint(tracked.category)} onClick={() => open(tracked)}>
                  <span className="tracked-icon">
                    <Target size={22} />
                  </span>
                  <span>
                    <small>{t('TRACKED OBJECTIVE')}</small>
                    <strong>{tracked.title}</strong>
                    <i>
                      {tracked.objectives?.find((o) => !o.checked)?.title || tracked.description.split('.')[0]}
                    </i>
                  </span>
                  <ArrowUpRight size={17} />
                </button>
              )}
              <div className="feed-list">
                {(feed === 'available' ? available : upcoming).slice(0, 5).map((m) => (
                  <MissionCard key={m.id} m={m} now={now} onClick={() => open(m)} />
                ))}
                {!(feed === 'available' ? available : upcoming).length && (
                  <p className="empty">{t('Quiet in the district for now.')}</p>
                )}
              </div>
              <div className="feed-bottom">
                <NavLink to="/missions" className="journal-link">
                  {t('OPEN MISSION JOURNAL') + ' '}
                  <ArrowRight size={15} />
                </NavLink>
              </div>
            </aside>
          )}
        </main>
      )}
      {!world && (
        <main className={inProfile ? "page profile-page" : "page"} ref={pageBody}>
          {url.pathname === '/missions' && (
            <>
              <div className="page-head">
                <div className="eyebrow">
                  <i />
                  {' ' + t('FIELD LOG')}
                </div>
                <h1>
                  {locale === 'ru' ? 'ЖУРНАЛ' : 'MISSION'} <em>{t('JOURNAL')}</em>
                </h1>
                <p>{t('Choose what feels right today.')}</p>
              </div>
              <div className="page-tabs" role="group" aria-label={t('Mission journal')}>
                {['Available', 'Active', 'Incoming', 'Upcoming', 'Sent', 'Completed', 'Archived'].map((s) => (
                  <button className={tab === s ? 'current' : ''} aria-pressed={tab === s} key={s} onClick={() => setTab(s)}>
                    {t(s)}
                  </button>
                ))}
              </div>
              <div className="filters">
                <select
                  aria-label={t('Category filter')}
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">{t('All categories')}</option>
                  {Object.entries(categories).map(([k, v]) => (
                    <option key={k} value={k}>
                      {t(v.label)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={t('Location filter')}
                  value={placeFilter}
                  onChange={(e) => setPlaceFilter(e.target.value)}
                >
                  <option value="all">{t('All locations')}</option>
                  <option value="anywhere">{t('Anywhere')}</option>
                  <option value="home">{t('Home Base')}</option>
                  <option value="map">{t('On the map')}</option>
                </select>
                <SettingToggle
                  label={t('Recurring only')}
                  checked={repeatFilter}
                  onChange={(e) => setRepeatFilter(e.target.checked)}
                />
              </div>
              <div className="page-grid">
                {journal.map((m) => (
                  <MissionCard key={m.id} m={m} now={now} onClick={() => open(m)} />
                ))}
              </div>
              {!journal.length && <p className="empty">{t('Nothing on this frequency right now.')}</p>}
              {tab === 'Completed' && <MissionMemories {...memoryProps} />}
            </>
          )}
          {url.pathname === '/new' && (
            <>
              <div className="page-head">
                <h1>{t('NEW') + ' '}<em>{t('MISSION')}</em></h1>
              </div>
              <MissionForm
                key={player.id}
                draft={draft}
                partner={other ? displayName(other.name) : undefined}
                crewMembers={live ? players.filter((p) => p.id !== player.id) : undefined}
                pets={live?.pets}
                live={!!live}
                busy={busy}
                favorites={game.favorites || []}
                onSubmit={(data) => void create(data)}
                onPick={(data) => {
                  setDraft(data)
                  setPicking(true)
                }}
              />
            </>
          )}
          {inProfile && (
            <header className="profile-page-header">
              <Link className="profile-world-link" to="/"><ArrowLeft size={17} /> {t('Return to the world')}</Link>
              <h1>{t('My profile')}</h1>
              <nav className="profile-page-tabs" aria-label={t('My profile')}>
                {[
                  { path: '/profile', label: 'Overview', icon: Users },
                  { path: '/profile/crew', label: 'Crew', icon: Users },
                  ...(live ? [{ path: '/profile/dates', label: 'Important dates', icon: CalendarDays }] : []),
                  { path: '/profile/settings', label: 'Settings', icon: Settings2 },
                  { path: '/profile/help', label: 'Help', icon: BookOpen },
                ].map(({ path, label, icon: Icon }) => (
                  <Link key={path} to={path} aria-current={profilePath === path ? 'page' : undefined}>
                    <Icon size={16} aria-hidden="true" /> {t(label)}
                  </Link>
                ))}
              </nav>
            </header>
          )}
          {profilePath === '/profile' && (
            <div className="profile-page-content">
              <section className="profile-overview rep-summary" aria-label={t('Overview')}>
                {avatarFor(player.id)}
                <div>
                  <strong>{displayName(player.name)}</strong>
                  <small>{t('LEVEL')} {level} · {xp} {t('lifetime XP ·')} {250 - (xp % 250)} {t('XP to next level')}</small>
                  <progress aria-label={t('XP to next level')} value={xp % 250} max={250} />
                </div>
                {ownProfile && (
                  <Link className="button profile-edit-action" to="/profile/edit">
                    <Pencil size={16} aria-hidden="true" /> {t('Edit profile')}
                  </Link>
                )}
              </section>
              <section className="profile-page-section">
                <h2>{t('Reputation')}</h2>
                <div className="page-grid">
                  {Object.entries(categories)
                    .filter(([id]) => id !== 'mystery')
                    .map(([id, c]) => {
                      const earned = game.awards
                        .filter(
                          (a, i, all) =>
                            a.category === id &&
                            (id === 'crew'
                              ? all.findIndex((x) => x.mission === a.mission) === i
                              : a.player === player.id),
                        )
                        .reduce((n, a) => n + a.xp, 0)
                      return (
                        <div className="reputation-bar" key={id} style={tint(id as Category)}>
                          <CategoryIcon category={id as Category} />
                          <strong>
                            {t(c.label)}
                            {' ' + t('· LVL') + ' '}
                            {levelFor(earned)}
                          </strong>
                          <small>
                            {earned}
                            {' ' + t('XP')}
                          </small>
                          <span className="xp-track">
                            <i style={{ width: (earned % 250) / 2.5 + '%' }} />
                          </span>
                        </div>
                      )
                    })}
                </div>
                <RapportPanel
                  game={game}
                  now={now}
                  contacts={players
                    .filter((contact) => contact.id !== player.id)
                    .map((contact) => ({ id: contact.id, name: displayName(contact.name) }))}
                  onConsent={async (id, enabled) => {
                    if (live) await live.setRapportConsent(id, enabled)
                    else update((current) => changeRapportConsent(current, id, enabled))
                  }}
                />
                <AchievementGallery game={game} />
                {game.awards.some((award) => award.player === player.id) && (
                  <>
                    <h2 className="subhead">{t('XP HISTORY')}</h2>
                    <div className="page-grid">
                      {game.awards
                        .filter((award) => award.player === player.id)
                        .slice()
                        .reverse()
                        .map((award) => (
                          <div className="achievement" key={award.id} style={tint(award.category)}>
                            <CategoryIcon category={award.category} />
                            <span>
                              <strong>
                                {missions.find((m) => m.id === award.mission)?.title || t('Mission')}
                              </strong>
                              <small>
                                {t(
                                  award.kind === 'organization'
                                    ? 'Organization XP'
                                    : categories[award.category].label,
                                )}
                              </small>
                            </span>
                            <b>
                              +{award.xp}
                              {' ' + t('XP')}
                            </b>
                          </div>
                        ))}
                    </div>
                  </>
                )}
              </section>
              {!live && other && (
                <div className="profile-page-links">
                  <button className="button" type="button" onClick={switchPlayer}>
                    <ArrowDownUp size={16} aria-hidden="true" /> {t('Switch to')} {t(other.name)}
                  </button>
                </div>
              )}
            </div>
          )}
          {profilePath === '/profile/edit' && (
            <section className="profile-page-section">
              <h2>{t('Edit profile')}</h2>
              {live && ownProfile && (
                <ProfileEditor player={ownProfile} save={live.saveProfile} onSaved={() => {
                  navigate('/profile')
                  setToast(t('Profile saved'))
                }} />
              )}
              <Link className="button" to="/profile">{t('Back')}</Link>
            </section>
          )}
          {profilePath === '/profile/help' && <SetupGuide demo={!live} />}
          {profilePath === '/profile/settings' && <section className="profile-page-content">{settingsContent}</section>}
          {(profilePath === '/profile/crew' || profilePath === '/profile/dates') && (
            <>
              {profilePath === '/profile/crew' && (
                <div className="page-head crew-heading">
                  <h2>{live?.crew.name ?? t('Crew')}</h2>
                </div>
              )}
              {profilePath === '/profile/crew' && (
                <>
                  <section className="crew-section" aria-labelledby="crew-members-title">
                    <h2 id="crew-members-title">{t('Crew members')}</h2>
                    <div className="page-grid">
                      {players.map((p) => (
                        <button
                          key={p.id}
                          className="contact-card"
                          onClick={() => {
                            if (p.id === player.id) navigate('/profile')
                            else {
                              setContact(p.id)
                              setPanel('contacts')
                            }
                          }}
                        >
                          {avatarFor(p.id)}
                          <span>
                            <strong>{displayName(p.name)}</strong>
                            <small>{t(p.title)}</small>
                          </span>
                          <ChevronRight size={18} />
                        </button>
                      ))}
                    </div>
                  </section>
                  <section className="crew-section" aria-labelledby="crew-npcs-title">
                    <div className="crew-section-heading">
                      <h2 id="crew-npcs-title">{t('NPC contacts')}</h2>
                      {live && (
                        <button type="button" className="button" onClick={() => setPanel('pet')}>
                          <Plus size={16} /> {t('Add NPC contact')}
                        </button>
                      )}
                    </div>
                    <div className="page-grid">
                      {!live && (
                        <button
                          type="button"
                          className="contact-card"
                          onClick={() => {
                            setContact('boss')
                            setPanel('contacts')
                          }}
                        >
                          {avatarFor('boss')}
                          <span>
                            <strong>{t('The Boss')}</strong>
                            <small>{t('Household crime syndicate leader')}</small>
                          </span>
                          <ChevronRight size={18} />
                        </button>
                      )}
                      {live?.pets.map((pet) => (
                        <button
                          key={pet.id}
                          className="contact-card"
                          onClick={() => {
                            setContact(pet.id)
                            setPanel('contacts')
                          }}
                        >
                          <PetPortrait url={pet.avatarUrl} />
                          <span>
                            <strong>{pet.name}</strong>
                            <small>
                              {pet.nickname ||
                                pet.npcRole ||
                                (pet.species === 'cat' ? t('The Boss') : petSpeciesLabel(pet.species, t))}
                            </small>
                          </span>
                          <ChevronRight size={18} />
                        </button>
                      ))}
                    </div>
                  </section>
                </>
              )}
              {live && profilePath === '/profile/crew' && (
                <div className="crew-management">
                  <section className="crew-section" aria-labelledby="crew-invite-title">
                    <h2 id="crew-invite-title">{t('Invitation link')}</h2>
                    <button
                      className="button primary"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true)
                        setInviteUrl('')
                        try {
                          setInviteUrl(invitationLink(await live.invite()))
                        } catch {
                          setToast(t('Could not generate an invitation.'))
                        } finally {
                          setBusy(false)
                        }
                      }}
                    >
                      {t('Generate invitation')}
                    </button>
                    {inviteUrl && (
                      <div className="crew-invite">
                        <label>
                          {t('Invitation link')}
                          <input readOnly value={inviteUrl} onFocus={(e) => e.target.select()} />
                        </label>
                        <button
                          type="button"
                          className="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(inviteUrl)
                              setToast(t('Invitation link copied.'))
                            } catch {
                              setToast(t('Select the invitation link and copy it.'))
                            }
                          }}
                        >
                          {t('Copy link')}
                        </button>
                      </div>
                    )}
                  </section>
                  <section className="crew-section" aria-labelledby="crew-base-title">
                    <h2 id="crew-base-title">{t('Home Base')}</h2>
                    <button type="button" className="button" onClick={startBasePicker}>
                      <House size={18} /> {t(live.homeBase ? 'Move Home Base' : 'Set Home Base')}
                    </button>
                  </section>
                </div>
              )}
              {live && profilePath === '/profile/dates' && (
                <Birthdays
                  records={live.birthdays}
                  holidays={live.holidays}
                  players={players}
                  player={player.id}
                  now={now}
                  save={live.saveBirthday}
                  remove={live.removeBirthday}
                />
              )}
            </>
          )}
          {!inProfile && !nav.some((n) => n.path === url.pathname) && (
            <NavLink to="/" className="button">
              {t('Return to the world')}
            </NavLink>
          )}
        </main>
      )}
      <nav className="nav" aria-label={t('Primary navigation')}>
        {nav.map((n) => (
          <NavLink
            key={n.path}
            to={n.path}
            end
            className={n.path === '/new' ? 'new-nav' : ''}
            onClick={() => {
              setHomeAppsOpen(false)
              setPicking(false)
              setBasePicking(false)
              setSelected(undefined)
              setPanel(undefined)
            }}
          >
            <span>
              <n.icon size={19} />
            </span>
            {t(n.label)}
          </NavLink>
        ))}
        <button type="button" className={homeAppsOpen ? 'active' : ''} onClick={() => setHomeAppsOpen(!homeAppsOpen)} aria-expanded={homeAppsOpen}>
          <span><UtensilsCrossed size={19} aria-hidden="true" /></span>
          {t('Home apps')}
        </button>
        {homeAppsOpen && <div className="home-app-menu" aria-label={t('Home apps')}>
          <button type="button" onClick={() => setHomeApp('cart')}><ShoppingCart size={19} aria-hidden="true" />{t('Shopping list')}</button>
          {live && <button type="button" onClick={() => setHomeApp('supplies')}><Refrigerator size={19} aria-hidden="true" />{t('Supplies')}</button>}
          {live && <button type="button" onClick={() => setHomeApp('recipes')}><BookOpen size={19} aria-hidden="true" />{t('Recipe book')}</button>}
        </div>}
      </nav>
      {visitedHomeApps.length > 0 && <section className="home-app-screen" hidden={!activeHomeApp} aria-label={t('Home apps')}>
        <div className="home-app-header">
          <button type="button" onClick={() => setHomeApp(null)} aria-label={t('Back to the world')}><ArrowLeft size={20} /> Side Quest</button>
          <strong>{t(activeHomeApp === 'cart' ? 'Shopping list' : activeHomeApp === 'supplies' ? 'Supplies' : 'Recipe book')}</strong>
          <button type="button" onClick={() => setHomeApp(null)} aria-label={t('Close')}><X size={20} /></button>
        </div>
        <div className="home-app-frames">
          {visitedHomeApps.map(app => app === 'recipes'
            ? <div key={app} className={'recipe-app-host' + (app === activeHomeApp ? ' active' : '')}>
                <Suspense fallback={<p role="status">{t('Recipe book')}…</p>}><RecipeBookEmbedded /></Suspense>
              </div>
            : <iframe
            key={app}
            title={t(app === 'cart' ? 'Shopping list' : 'Supplies')}
            src={import.meta.env.BASE_URL + (app === 'cart' ? 'fellowship-of-the-cart/' : 'poka-svezhee/')}
            className={app === activeHomeApp ? 'active' : ''}
            onLoad={event => {
              const frame = event.currentTarget
              let document: Document | null
              try {
                document = frame.contentDocument
                if (frame.contentWindow?.location.pathname === import.meta.env.BASE_URL) { setHomeApp(null); return }
              } catch { return }
              if (!document) return
              document.addEventListener('click', click => {
                const target = click.target
                const anchor = target instanceof Element ? target.closest('a[href]') : null
                if (!(anchor instanceof HTMLAnchorElement) || anchor.origin !== window.location.origin || anchor.pathname !== import.meta.env.BASE_URL) return
                if (click instanceof MouseEvent && (click.button !== 0 || click.metaKey || click.ctrlKey || click.shiftKey || click.altKey)) return
                click.preventDefault()
                setHomeApp(null)
              }, true)
            }}
          />)}
        </div>
      </section>}
      <AnimatePresence>
        {quickInvite && (
          <Modal
            key="quick-invite"
            title={t('Choose who to invite')}
            onClose={() => setQuickInvite(undefined)}
          >
            <h2>{t('Choose who to invite')}</h2>
            <div className="dialog-list">
              {recipients.map((recipient) => (
                <button
                  key={recipient.id}
                  type="button"
                  className="contact-card"
                  disabled={busy}
                  onClick={() => void sendQuickInvite(quickInvite, recipient.id)}
                >
                  {avatarFor(recipient.id)}
                  <span>
                    <strong>{displayName(recipient.name)}</strong>
                  </span>
                  <ChevronRight size={18} />
                </button>
              ))}
            </div>
          </Modal>
        )}
        {mission && (
          <Modal
            key="mission"
            title={mission.title}
            onClose={() => {
              setEditing(false)
              setSelected(undefined)
            }}
          >
            {editing && live && editSeed ? (
              <MissionEditor
                mission={editSeed}
                save={async (changes) => {
                  const id = await live.editMission(
                    mission.template ?? mission.id,
                    changes,
                    !!mission.template,
                  )
                  setSelected(id)
                  setEditing(false)
                  setToast(t('Mission changes saved.'))
                }}
                cancel={() => setEditing(false)}
              />
            ) : (
              <div className="mission-detail" style={tint(mission.category)}>
                <span className="mission-icon">
                  <CategoryIcon category={mission.category} size={23} />
                </span>
                <div className="eyebrow">
                  {mission.surprise
                    ? t('SURPRISE QUEST')
                    : stateOf(mission) === 'incoming'
                      ? t('INCOMING TRANSMISSION')
                      : t(categories[mission.category].label)}{' '}
                  / {t(stateOf(mission))}
                </div>
                <h2>{mission.title}</h2>
                <p>{mission.description}</p>
                {missionPet && (
                  <div className="detail-contact">
                    <PetPortrait url={missionPet.avatarUrl} />
                    <span>{missionPet.nickname || missionPet.name}</span>
                  </div>
                )}
                {mission.contact && (
                  <div className="detail-contact">
                    {avatarFor(mission.contact)}
                    <span>
                      {mission.contact === 'boss'
                        ? t('The Boss · Fictional transmission')
                        : displayName(players.find((p) => p.id === mission.contact)?.name || '')}
                    </span>
                  </div>
                )}
                <div className="mission-meta">
                  <span>
                    <MapPin size={14} /> {loc(mission, t)}
                  </span>
                  <strong>
                    +{mission.xp}
                    {' ' + t('XP')}
                  </strong>
                </div>
                {live && mission.recurrence && (
                  <p className="date">
                    {t(
                      mission.recurrence === 'daily'
                        ? 'Daily'
                        : mission.recurrence === 'weekly'
                          ? 'Weekly'
                          : 'Selected weekdays',
                    )}
                    {mission.timezone && ' · ' + mission.timezone}
                  </p>
                )}
                {mission.release && stateOf(mission) === 'upcoming' && (
                  <p className="date">
                    <Clock3 size={14} />
                    {' ' + t('Releases') + ' '}
                    {dateLabel(mission.release, locale)}
                  </p>
                )}
                {mission.preferred && (
                  <p className="date">
                    <Clock3 size={14} />
                    {' ' + t('Suggested') + ' '}
                    {dateLabel(mission.preferred, locale)}
                  </p>
                )}
                {mission.deadline && !mission.surprise && (
                  <p className="date">
                    <Clock3 size={14} />
                    {' ' + t('Closes') + ' '}
                    {dateLabel(mission.deadline, locale)}
                  </p>
                )}
                {stateOf(mission) === 'incoming' && requestHasRapportPenalties(game, mission) && (
                  <p className="date">
                    {t(
                      mission.deadline
                        ? 'Game affinity: −4 if declined, −6 if accepted and missed.'
                        : 'Game affinity: −4 if declined.',
                    )}
                  </p>
                )}
                {stateOf(mission) === 'active' &&
                  game.rapportEvents?.some(
                    (event) => event.mission === mission.id && event.kind === 'missed',
                  ) && <p className="date">{t('Game affinity: −6 if the deadline is missed.')}</p>}
                {mission.objectives?.map((o, index) => (
                  <label className="objective" key={index}>
                    <input
                      type="checkbox"
                      checked={o.checked}
                      disabled={
                        busy ||
                        !mission.assigned.includes(player.id) ||
                        !['available', 'active'].includes(stateOf(mission)) ||
                        !!mission.done?.includes(player.id) ||
                        !!(mission.sequential && mission.objectives?.slice(0, index).some((x) => !x.checked))
                      }
                      onChange={() => void toggleObjective(mission, index, !o.checked)}
                    />
                    {o.title}
                  </label>
                ))}
                {mission.organizer && (
                  <div className="organizer-options">
                    <p>
                      {t(mission.organizedAt ? 'Organized by {name}' : 'Organizer · {name}', {
                        name: displayName(
                          players.find((contact) => contact.id === mission.organizer)?.name ?? '',
                        ),
                      })}
                    </p>
                    {mission.private && <p>{t('Surprise visible only to you')}</p>}
                    {canOrganize(mission, player.id, now) && (
                      <button
                        className="button"
                        disabled={busy}
                        onClick={() => void organizerAction(mission, 'organize')}
                      >
                        {t('Mark as organized')}
                      </button>
                    )}
                    {mission.private &&
                      mission.organizer === player.id &&
                      ['available', 'upcoming'].includes(stateOf(mission)) && (
                        <button
                          className="button"
                          disabled={busy}
                          onClick={() => void organizerAction(mission, 'reveal')}
                        >
                          {t('Reveal to crew')}
                        </button>
                      )}
                  </div>
                )}
                {mission.rule === 'all' && (
                  <p className="date">
                    <Users size={15} /> {mission.done?.length || 0}
                    {' ' + t('of') + ' '}
                    {mission.assigned.length}
                    {' ' + t('crew contributions')}
                  </p>
                )}
                {['completed', 'archived'].includes(mission.state) && !!mission.done?.length && (
                  <MissionMemories
                    key={mission.id}
                    {...memoryProps}
                    mission={mission.id}
                    canWrite={canWriteMemory(game, mission)}
                  />
                )}
                <div className="dialog-actions">
                  {mission.assigned.includes(player.id) && stateOf(mission) === 'incoming' && (
                    <>
                      <button className="button primary" onClick={() => action(mission, 'accept')}>
                        {t('Accept mission')}
                      </button>
                      <button className="button" onClick={() => action(mission, 'decline')}>
                        {t('Decline')}
                      </button>
                    </>
                  )}
                  {mission.assigned.includes(player.id) &&
                    !(mission.private && mission.organizer) &&
                    ['available', 'active'].includes(stateOf(mission)) &&
                    !mission.done?.includes(player.id) && (
                      <>
                        <button
                          className="button primary"
                          disabled={busy || mission.objectives?.some((o) => !o.checked)}
                          onClick={() => action(mission, 'complete')}
                        >
                          <CircleCheck size={17} />
                          {' ' + t('Complete mission')}
                        </button>
                        <button className="button" onClick={() => action(mission, 'track')}>
                          <Crosshair size={16} />
                          {' ' + t('Track')}
                        </button>
                      </>
                    )}
                  {mission.point && (
                    <button
                      className="button"
                      onClick={() => {
                        setCamera([...(mission.point as [number, number])])
                        setSelected(undefined)
                        navigate('/')
                      }}
                    >
                      <MapPin size={15} />
                      {' ' + t('Locate')}
                    </button>
                  )}
                  {mission.owner === player.id && !terminal.includes(stateOf(mission)) && (
                    <button className="button" onClick={() => action(mission, 'cancel')}>
                      {t(mission.surprise ? 'Skip surprise quest' : 'Cancel mission')}
                    </button>
                  )}
                  {canEdit && (
                    <button className="button" type="button" onClick={() => setEditing(true)}>
                      {t(mission.template ? 'Edit future repeats' : 'Edit mission')}
                    </button>
                  )}
                  {live && mission.template && mission.owner === player.id && !mission.repeatStopped && (
                    <button
                      className="button"
                      disabled={busy}
                      onClick={() => void stopRepeat(mission.template!)}
                    >
                      {t('Stop repeats')}
                    </button>
                  )}
                  {terminal.includes(stateOf(mission)) && stateOf(mission) !== 'archived' && (
                    <button className="button" onClick={() => action(mission, 'archive')}>
                      {t('Archive')}
                    </button>
                  )}
                </div>
              </div>
            )}
          </Modal>
        )}
        {panel && (
          <Modal
            key="panel"
            view={panel}
            settingsLayout={panel === 'settings'}
            title={t({
              inbox: 'Incoming missions',
              home: 'Home Base',
              contacts: 'Contact',
              pet: 'Add NPC contact',
              'edit-pet': 'Edit NPC contact',
              settings: 'Settings',
            }[panel])}
            onClose={() => setPanel(undefined)}
          >
            {panel === 'home' && (
              <>
                <div className="eyebrow">
                  <House size={15} />
                  {' ' + t('SAFEHOUSE')}
                </div>
                <h2>{t('HOME BASE')}</h2>
                <p>
                  {t(
                    live
                      ? 'Your household missions are here.'
                      : 'A place to recharge, play and check in with The Boss.',
                  )}
                </p>
                {live && (
                  <button type="button" className="button" onClick={startBasePicker}>
                    {t(live.homeBase ? 'Move Home Base' : 'Set Home Base')}
                  </button>
                )}
                <div className="dialog-list">
                  {available
                    .filter((m) => m.place !== 'map')
                    .map((m) => (
                      <MissionCard key={m.id} m={m} now={now} onClick={() => open(m)} />
                    ))}
                </div>
              </>
            )}
            {panel === 'inbox' && (
              <>
                <div className="eyebrow">
                  <Bell size={15} />
                  {' ' + t('TRANSMISSIONS')}
                </div>
                <h2>{t('INCOMING')}</h2>
                <div className="dialog-list">
                  {incoming.map((m) => (
                    <MissionCard key={m.id} m={m} now={now} onClick={() => open(m)} />
                  ))}
                  {!incoming.length && <p>{t('No incoming requests.')}</p>}
                </div>
              </>
            )}
            {panel === 'contacts' && (
              <>
                {contactPet ? <PetPortrait url={contactPet.avatarUrl} /> : avatarFor(contact)}
                <div className="eyebrow">{contactPet ? t('NPC CONTACT') : t('CREW CONTACT')}</div>
                <h2>
                  {contact === 'boss'
                    ? t('THE BOSS')
                    : (contactPet?.name ?? displayName(players.find((p) => p.id === contact)?.name || ''))}
                </h2>
                <p>
                  {contact === 'boss'
                    ? t('Household crime syndicate leader. Conditionally satisfied.')
                    : contactPet
                      ? [
                          contactPet.nickname,
                          contactPet.npcRole || (contactPet.species === 'cat' ? t('The Boss') : null),
                          petSpeciesLabel(contactPet.species, t),
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : t(players.find((p) => p.id === contact)?.title || '')}
                </p>
                {contactPet?.description && <p>{contactPet.description}</p>}
                <p>
                  {contactXP}
                  {' ' + t('contact XP')}
                  {petContact ? ' · ' + t(petTitle(contactXP)) : ''}
                </p>
                <div className="dialog-list">
                  {missions
                    .filter(
                      (m) =>
                        m.petId === contact ||
                        m.contact === contact ||
                        (m.assigned.includes(contact) && m.category === 'relationship'),
                    )
                    .map((m) => (
                      <MissionCard key={m.id} m={m} now={now} onClick={() => open(m)} />
                    ))}
                </div>
                <button
                  className="button primary"
                  onClick={() => {
                    setDraft({
                      ...emptyDraft,
                      category: petContact ? 'pet' : contact === player.id ? 'self' : 'relationship',
                      petId: contactPet?.id,
                      assignee: contact !== player.id && !petContact ? 'partner' : 'me',
                      recipient: contact,
                      place: petContact ? 'home' : 'anywhere',
                    })
                    setPanel(undefined)
                    navigate('/new')
                  }}
                >
                  {t('New mission')}
                </button>
              </>
            )}
            {panel === 'contacts' && contactPet && (
              <button type="button" className="button" onClick={() => setPanel('edit-pet')}>
                {t('Edit NPC contact')}
              </button>
            )}
            {live && (panel === 'pet' || (panel === 'edit-pet' && contactPet)) && (
              <>
                <h2>{t(panel === 'pet' ? 'Add NPC contact' : 'Edit NPC contact')}</h2>
                <PetEditor
                  key={panel === 'edit-pet' ? contactPet?.id : 'new'}
                  pet={panel === 'edit-pet' ? contactPet : undefined}
                  save={live.savePet}
                  remove={live.deletePet}
                  onSaved={() => {
                    setPanel(undefined)
                    setToast(t('NPC contact saved.'))
                  }}
                  onRemoved={() => {
                    setPanel(undefined)
                    setToast(t('NPC contact removed.'))
                  }}
                />
              </>
            )}
            {panel === 'settings' && settingsContent}
          </Modal>
        )}
        {waiting && !panel && !quickInvite && !selected && !celebrate && (
          <motion.aside
            className="transmission"
            style={tint(waiting.category)}
            initial={reduced ? false : { y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
            role="status"
          >
            <button
              className="close icon-button"
              aria-label={t('Dismiss transmission')}
              onClick={() => dismiss(waiting.id)}
            >
              <X size={17} />
            </button>
            {avatarFor(waiting.contact || waiting.owner)}
            <div className="eyebrow">{t(waiting.surprise ? 'SURPRISE QUEST' : 'INCOMING TRANSMISSION')}</div>
            <h3>{waiting.title}</h3>
            <p>{waiting.description}</p>
            {stateOf(waiting) === 'incoming' && requestHasRapportPenalties(game, waiting) && (
              <p>
                {t(
                  waiting.deadline
                    ? 'Game affinity: −4 if declined, −6 if accepted and missed.'
                    : 'Game affinity: −4 if declined.',
                )}
              </p>
            )}
            <div className="dialog-actions">
              {waiting.surprise && (
                <button
                  className="button"
                  onClick={() => {
                    dismiss(waiting.id)
                    void action(waiting, 'cancel')
                  }}
                >
                  {t('Skip surprise quest')}
                </button>
              )}
              {stateOf(waiting) === 'incoming' && (
                <button
                  className="button primary"
                  onClick={() => {
                    dismiss(waiting.id)
                    action(waiting, 'accept')
                  }}
                >
                  {t('Accept')}
                </button>
              )}
              <button
                className="button"
                onClick={() => {
                  dismiss(waiting.id)
                  open(waiting)
                }}
              >
                {t('View details')}
              </button>
              {stateOf(waiting) === 'incoming' && (
                <button
                  className="button"
                  onClick={() => {
                    dismiss(waiting.id)
                    action(waiting, 'decline')
                  }}
                >
                  {t('Decline')}
                </button>
              )}
            </div>
          </motion.aside>
        )}
        {celebrate && (
          <Modal
            key="celebrate"
            title={t('Mission passed')}
            extra="celebrate"
            onClose={() => setCelebrate(undefined)}
          >
            <div className="completion" style={tint(celebrate.m.category)}>
              <div className="celebration-sparks" aria-hidden="true">
                {Array.from({ length: 12 }, (_, i) => (
                  <i
                    key={i}
                    style={{ '--angle': i * 30 + 'deg', '--delay': i * 0.024 + 's' } as CSSProperties}
                  />
                ))}
              </div>
              <Sparkles size={42} />
              <div className="eyebrow">
                {celebrate.level
                  ? t('LEVEL UP')
                  : celebrate.m.kind === 'coop'
                    ? t('CREW VICTORY')
                    : t('OBJECTIVE COMPLETE')}
              </div>
              <h2>
                {t('MISSION')}
                <br />
                {t('PASSED')}
              </h2>
              <strong>
                +{celebrate.xp} {t(categories[celebrate.m.category].label).toLocaleUpperCase(locale)}
                {' ' + t('XP')}
              </strong>
              <motion.span className="xp-track">
                <motion.i
                  initial={{ width: reduced ? (xp % 250) / 2.5 + '%' : '0%' }}
                  animate={{ width: (xp % 250) / 2.5 + '%' }}
                  transition={{ duration: reduced ? 0 : 1 }}
                />
              </motion.span>
              <p>{!live && celebrate.m.category === 'pet' ? t('The Boss approves.') : celebrate.m.title}</p>
              {celebrate.unlock.map((title) => (
                <p key={title}>
                  <Trophy size={14} />
                  {' ' + t('Unlocked ·') + ' '}
                  {t(title)}
                </p>
              ))}
              <button className="button primary" onClick={() => setCelebrate(undefined)}>
                {t('Back to the world') + ' '}
                <ArrowRight size={16} />
              </button>
            </div>
          </Modal>
        )}
      </AnimatePresence>
      {toast && (
        <div className="toast" role="status">
          <CircleCheck size={18} />
          {toast}
        </div>
      )}
    </div>
  )
}
