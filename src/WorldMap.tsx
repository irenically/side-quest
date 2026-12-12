import { useLocale } from './locale'
import { useEffect, useRef, useState } from 'react'
import * as maplibre from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import {
  Compass,
  Crosshair,
  Expand,
  Heart,
  House,
  PawPrint,
  Star,
  Diamond,
  CircleHelp,
  Plus,
  Minus,
  Layers2,
  MapPin,
} from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { createRoot, type Root } from 'react-dom/client'
import { categories, home, status, type Category, type Mission } from './game'
import { labels, mapStyle } from './mapStyle'
import { realMapStyle } from './realMapStyle'
import { mapTileSourceId, nearbyPlace, readOverviewPlaces } from './mapPlace'
import type { SharedLocation } from './liveWorld'
import type { Feature } from 'geojson'

maplibre.setWorkerUrl(workerUrl)

export const icons = { relationship: Heart, self: Star, pet: PawPrint, crew: Diamond, mystery: CircleHelp }
export const CategoryIcon = ({ category, size = 18 }: { category: Category; size?: number }) => {
  const Icon = icons[category]
  return <Icon size={size} />
}
interface Props {
  demo?: boolean
  missions: Mission[]
  now: Date
  selected?: string
  camera?: [number, number]
  homeBase?: [number, number]
  sharedLocations?: (SharedLocation & { name: string })[]
  locationOwner?: string
  shareLocation?: (point: [number, number] | null) => Promise<void>
  basePicking?: boolean
  baseDraft?: [number, number]
  onSelect: (m: Mission) => void
  onHome: () => void
  picking: boolean
  onPick: (p: [number, number]) => void
}
const center: [number, number] = [-80.198, 25.771]
const mapPreference = 'side-quest-map'
const defaultZoom = () => (window.innerWidth < 650 ? 11.42 : 11.85)
const customStyle = import.meta.env.VITE_MAP_STYLE_URL

function preferredMap(): 'real' | 'demo' {
  try {
    return localStorage.getItem(mapPreference) === 'demo' ? 'demo' : 'real'
  } catch {
    return 'real'
  }
}
export function WorldMap({
  demo = true,
  missions,
  now,
  selected,
  camera,
  homeBase,
  sharedLocations,
  locationOwner,
  shareLocation,
  basePicking,
  baseDraft,
  onSelect,
  onHome,
  picking,
  onPick,
}: Props) {
  const { locale, t } = useLocale()
  const container = useRef<HTMLDivElement>(null)
  const holder = useRef<HTMLDivElement>(null)
  const map = useRef<maplibre.Map | null>(null)
  const current = useRef({ picking, onPick, homeBase, camera })
  current.current = { picking, onPick, homeBase, camera }
  const interacted = useRef(false)
  const reduce = useReducedMotion()
  const [preference, setPreference] = useState(preferredMap)
  const [online, setOnline] = useState(navigator.onLine)
  const [tileError, setTileError] = useState(false)
  const real = !demo || (preference === 'real' && online && !tileError)
  const [attempt, setAttempt] = useState(0)
  const unavailable = !demo && (!online || tileError)
  const views = useRef<Partial<Record<'real' | 'demo', { center: maplibre.LngLatLike; zoom: number }>>>({})
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [position, setPosition] = useState<[number, number]>()
  const [nearby, setNearby] = useState(false)
  const [place, setPlace] = useState<{ locality?: string; district?: string }>({})
  const placeTitle = nearby ? place.locality || place.district : undefined
  const placeSubtitle = nearby && place.locality ? place.district : undefined
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')

  const [sharing, setSharing] = useState(false)
  const [shareMessage, setShareMessage] = useState('')
  const visibleLocations = sharedLocations?.filter((row) => Date.parse(row.shared_at) > +now - 86400000)
  const ownLocation = visibleLocations?.find((row) => row.player_id === locationOwner)
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' })

  async function shareCurrentLocation(remove = false) {
    if (!shareLocation || sharing) return
    setSharing(true)
    setShareMessage('')
    try {
      let point: [number, number] | null = null
      if (!remove) {
        if (!navigator.geolocation) throw new Error('Location is unavailable in this browser.')
        point = await new Promise<[number, number]>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(
            ({ coords }) => resolve([coords.longitude, coords.latitude]),
            (error) =>
              reject(
                new Error(
                  error.code === 1
                    ? 'Location access is blocked. Allow it in your browser settings and try again.'
                    : 'Could not get your location. Check that location services are on, then try again.',
                ),
              ),
            { enableHighAccuracy: false, maximumAge: 0, timeout: 15000 },
          ),
        )
      }
      try {
        await shareLocation(point)
        setShareMessage(point ? 'Location shared' : 'Shared location removed')
      } catch {
        setShareMessage('Could not update shared location.')
      }
    } catch (error) {
      setShareMessage(error instanceof Error ? error.message : 'Could not update shared location.')
    } finally {
      setSharing(false)
    }
  }

  const locationRequest = useRef(0)
  const pendingCenter = useRef(false)

  const cancelLocate = () => {
    locationRequest.current += 1
    pendingCenter.current = false
    setLocating(false)
    setLocationError('')
  }

  const locate = () => {
    interacted.current = true
    if (locating) return
    if (!online) {
      setLocationError('Connect to the internet to show your location on the real map.')
      return
    }
    if (!navigator.geolocation) {
      setLocationError('Location is unavailable in this browser.')
      return
    }
    const request = ++locationRequest.current
    setLocationError('')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== locationRequest.current) return
        setLocating(false)
        const point: [number, number] = [coords.longitude, coords.latitude]
        pendingCenter.current = true
        setPosition(point)
        setPreference('real')
        setTileError(false)
        if (!demo && tileError) setAttempt((value) => value + 1)
      },
      (failure) => {
        if (request !== locationRequest.current) return
        setLocating(false)
        setLocationError(
          failure.code === 1
            ? 'Location access is blocked. Allow it in your browser settings and try again.'
            : failure.code === 3
              ? 'Location timed out. Check that location services are on, then try again.'
              : 'Could not get your location. Check that location services are on, then try again.',
        )
      },
      { enableHighAccuracy: false, maximumAge: 30000, timeout: 20000 },
    )
  }

  useEffect(() => {
    if (demo || !navigator.permissions || !navigator.geolocation) return
    let cancelled = false
    const request = locationRequest.current
    void navigator.permissions
      .query({ name: 'geolocation' })
      .then(({ state }) => {
        if (cancelled || interacted.current || state !== 'granted') return
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => {
            if (cancelled || request !== locationRequest.current) return
            pendingCenter.current = !interacted.current && !current.current.camera
            setPosition([coords.longitude, coords.latitude])
          },
          () => {},
          { enableHighAccuracy: false, maximumAge: 30000, timeout: 7000 },
        )
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [demo])

  const centerOnBase = () => {
    interacted.current = true
    cancelLocate()
    const point = demo ? center : homeBase
    if (point)
      map.current?.flyTo({ center: point, zoom: demo ? defaultZoom() : 15, duration: reduce ? 0 : 500 })
    if (!demo && !picking) onHome()
  }
  useEffect(() => {
    const sync = () => {
      setOnline(navigator.onLine)
      if (navigator.onLine) setTileError(false)
    }
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
    }
  }, [])
  const toggleMap = () => {
    cancelLocate()
    const next = real || !online ? 'demo' : 'real'
    setPreference(next)
    setTileError(false)
    try {
      localStorage.setItem(mapPreference, next)
    } catch {
      /* The choice still applies to this view. */
    }
  }
  useEffect(() => {
    setLoaded(false)
    if (!container.current || (!demo && !online)) return
    setError(false)
    const minZoom = real ? 2 : 10
    const maxZoom = real ? 19 : 17
    const mode = real ? 'real' : 'demo'
    const savedView = views.current[mode]
    const base = current.current.homeBase
    const defaultCenter: [number, number] = demo ? center : (base ?? [0, 20])
    const initialZoom = demo ? defaultZoom() : base ? 15 : 2
    let initialLoad = true
    let world: maplibre.Map
    try {
      world = new maplibre.Map({
        container: container.current,
        style: real ? customStyle || realMapStyle(locale) : mapStyle,
        center: savedView?.center ?? defaultCenter,
        zoom: savedView?.zoom ?? initialZoom,
        minZoom,
        maxZoom,
        attributionControl: { compact: false },
        dragRotate: false,
        pitchWithRotate: false,
        fadeDuration: 0,
      })
    } catch {
      setError(true)
      return
    }
    map.current = world
    const deadline = real ? window.setTimeout(() => setTileError(true), 9500) : undefined
    world.on('load', () => {
      initialLoad = false
      window.clearTimeout(deadline)
      setLoaded(true)
      setError(false)
      if (!demo) setTileError(false)
    })
    world.on('error', () => {
      if (real) {
        if (initialLoad) setTileError(true)
      } else if (!world.isStyleLoaded()) setError(true)
    })
    world.on('movestart', (event) => {
      if (event.originalEvent) interacted.current = true
    })
    world.on('click', (e) => {
      interacted.current = true
      if (!current.current.picking) return
      const point = e.lngLat.wrap()
      current.current.onPick([point.lng, point.lat])
    })
    const resize = new ResizeObserver(() => world.resize())
    resize.observe(container.current)
    return () => {
      window.clearTimeout(deadline)
      resize.disconnect()
      views.current[mode] = { center: world.getCenter(), zoom: world.getZoom() }
      world.remove()
      map.current = null
    }
  }, [real, locale, demo, online, attempt])
  useEffect(() => {
    const world = map.current
    if (!pendingCenter.current || !real || !world || !position) return
    pendingCenter.current = false
    world.jumpTo({ center: position, zoom: 15 })
  }, [real, loaded, position])
  useEffect(() => {
    if (!camera || !map.current || !loaded) return
    if (reduce) map.current.jumpTo({ center: camera, zoom: 13 })
    else map.current.flyTo({ center: camera, zoom: 13, duration: 650 })
  }, [camera, loaded, reduce])
  useEffect(() => {
    const world = map.current
    if (!loaded || !world) return
    const all: { marker: maplibre.Marker; root?: Root }[] = []
    const marker = (point: [number, number], el: HTMLElement, root?: Root) =>
      all.push({ marker: new maplibre.Marker({ element: el }).setLngLat(point).addTo(world), root })
    if (!real)
      labels.forEach((f) => {
        if (f.geometry.type !== 'Point') return
        const d = document.createElement('span')
        d.className = 'map-label ' + (f.properties?.name === 'BISCAYNE BAY' ? 'bay' : '')
        d.textContent = t(f.properties?.name || '')
        marker(f.geometry.coordinates as [number, number], d)
      })
    const add = (
      point: [number, number],
      label: string,
      color: string,
      content: React.ReactNode,
      select: () => void,
      extra = '',
    ) => {
      const d = document.createElement('button')
      d.className = 'pin ' + extra
      d.style.setProperty('--accent', color)
      d.setAttribute('aria-label', label)
      d.onclick = (e) => {
        if (!picking) {
          e.stopPropagation()
          select()
        }
      }
      const root = createRoot(d)
      root.render(content)
      marker(point, d, root)
    }
    for (const m of missions) {
      const s = status(m, now)
      if (m.place !== 'map' || !m.point || !['available', 'active', 'incoming', 'upcoming'].includes(s))
        continue
      add(
        m.point,
        m.title,
        categories[m.category].color,
        <>
          <CategoryIcon category={m.category} size={17} />
          {s === 'incoming' && <b>!</b>}
        </>,
        () => onSelect(m),
        s + ' ' + (m.deadline ? 'timed ' : '') + (selected === m.id ? 'selected' : ''),
      )
    }
    const base = demo ? home : homeBase
    if (base && !baseDraft) add(base, t('Home Base'), '#ffbd72', <House size={17} />, onHome, 'home-pin')
    if (baseDraft) {
      const pin = document.createElement('span')
      pin.className = 'pin home-pin base-draft-pin'
      pin.style.setProperty('--accent', '#ffbd72')
      const root = createRoot(pin)
      root.render(<House size={17} />)
      marker(baseDraft, pin, root)
    }
    if (!real && demo) {
      const p = document.createElement('span')
      p.className = 'player-dot'
      p.title = t('Demo player position')
      marker([-80.211, 25.765], p)
    }
    return () => {
      all.forEach(({ marker, root }) => {
        marker.remove()
        if (root) queueMicrotask(() => root.unmount())
      })
    }
  }, [demo, loaded, missions, now, selected, onSelect, onHome, picking, real, t, homeBase, baseDraft])
  useEffect(() => {
    const world = map.current
    if (!loaded || !real || !world || !position) return
    const dot = document.createElement('span')
    dot.className = 'player-dot real-position'
    dot.setAttribute('role', 'img')
    dot.setAttribute('aria-label', t('Your location'))
    dot.title = t('Your location')
    const marker = new maplibre.Marker({ element: dot }).setLngLat(position).addTo(world)
    return () => {
      marker.remove()
    }
  }, [loaded, position, real, t])
  useEffect(() => {
    const world = map.current
    if (!real || !loaded || !world || !sharedLocations) return
    const markers = sharedLocations
      .filter((row) => row.player_id !== locationOwner && Date.parse(row.shared_at) > +now - 86400000)
      .map((row) => {
        const pin = document.createElement('span')
        pin.className = 'crew-location-marker'
        pin.setAttribute('role', 'img')
        pin.setAttribute('aria-label', t('Last location shared by {name}', { name: row.name }))
        pin.title =
          row.name +
          ' · ' +
          new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(
            new Date(row.shared_at),
          )
        pin.textContent = row.name
        return new maplibre.Marker({ element: pin }).setLngLat([row.longitude, row.latitude]).addTo(world)
      })
    return () => markers.forEach((marker) => marker.remove())
  }, [loaded, real, sharedLocations, locationOwner, now, locale, t])
  const referencePoint = position ?? homeBase
  const referenceLng = referencePoint?.[0]
  const referenceLat = referencePoint?.[1]
  useEffect(() => {
    const world = map.current
    if (!loaded || !real || !world || referenceLng === undefined || referenceLat === undefined) {
      setNearby(false)
      return
    }
    const playerPosition = new maplibre.LngLat(referenceLng, referenceLat)
    const isNearby = () => world.getZoom() >= 12 && world.getCenter().distanceTo(playerPosition) < 3000
    const source = world.getSource<maplibre.VectorTileSource>(mapTileSourceId)
    const request = new AbortController()
    let overview: Feature[] = []
    const readPlace = () => {
      if (!isNearby()) return
      const detail = source ? world.querySourceFeatures(mapTileSourceId, { sourceLayer: 'place' }) : []
      const next = nearbyPlace([...detail, ...overview], playerPosition, locale)
      setPlace((previous) =>
        previous.locality === next.locality && previous.district === next.district ? previous : next,
      )
    }
    const updateNearby = () => {
      const close = isNearby()
      setNearby(close)
      if (close) readPlace()
    }
    setPlace({})
    updateNearby()
    const tileTemplate = !customStyle && source?.tiles[0]
    if (tileTemplate) {
      void readOverviewPlaces(tileTemplate, playerPosition, request.signal)
        .then((features) => {
          if (request.signal.aborted) return
          overview = features
          readPlace()
        })
        .catch(() => {
          // The detailed tile labels remain usable when the overview tile cannot load.
        })
    }
    world.on('moveend', updateNearby)
    world.on('idle', readPlace)
    return () => {
      request.abort()
      world.off('moveend', updateNearby)
      world.off('idle', readPlace)
    }
  }, [loaded, locale, referenceLng, referenceLat, real])

  return (
    <div
      data-map={real ? 'real' : 'demo'}
      className={'map-frame ' + (expanded ? 'expanded' : '') + (picking ? ' picking' : '')}
      ref={holder}
    >
      <div ref={container} className="map-canvas" aria-label={t('Interactive world map')} />
      {error && <div className="map-error">{t('Map rendering is unavailable. Open Missions to play.')}</div>}
      <div className="map-shade" />
      <div className="world-heading">
        <div className="eyebrow">
          <span />
          {real ? t('LIVE WORLD') : t('DEMO WORLD')}
          {!real && (
            <>
              <i />
              {t('MIAMI, FL')}
            </>
          )}
        </div>
        {real ? (
          <h1 className={placeTitle ? 'world-place-name' : undefined}>
            <span>{placeTitle || t(nearby ? 'YOUR AREA' : 'WORLD MAP')}</span>
          </h1>
        ) : (
          <h1>
            {t('VICE')}
            <span>{(locale === 'ru' ? '' : ' ') + t('DISTRICT')}</span>
          </h1>
        )}
        <p className={placeSubtitle ? 'world-place-district' : undefined}>
          {placeSubtitle || t('Every street has a story.')}
        </p>
        {shareLocation && !picking && (
          <details className="crew-location-share">
            <summary className="map-mode">{t('Crew locations')}</summary>
            <div className="crew-location-content">
              <p>{t('Sharing sends one point to your crew. It disappears after 24 hours.')}</p>
              <button
                className="button"
                type="button"
                disabled={sharing}
                onClick={() => void shareCurrentLocation()}
              >
                {t('Share my current location')}
              </button>
              {ownLocation && (
                <button
                  className="button"
                  type="button"
                  disabled={sharing}
                  onClick={() => void shareCurrentLocation(true)}
                >
                  {t('Remove my shared location')}
                </button>
              )}
              {shareMessage && <p role="status">{t(shareMessage)}</p>}
              {visibleLocations
                ?.filter((row) => row.player_id !== locationOwner)
                .map((row) => (
                  <button
                    key={row.player_id}
                    type="button"
                    className="button"
                    disabled={!loaded}
                    onClick={() => {
                      interacted.current = true
                      cancelLocate()
                      map.current?.jumpTo({ center: [row.longitude, row.latitude], zoom: 15 })
                    }}
                  >
                    {row.name} · {dateFormat.format(new Date(row.shared_at))}
                  </button>
                ))}
            </div>
          </details>
        )}
        {demo && (
          <button
            type="button"
            className="map-mode"
            disabled={!online}
            onClick={toggleMap}
            aria-label={t(real ? 'Show demo map' : 'Show real map')}
            title={t(real ? 'Show demo map' : 'Show real map')}
          >
            <Layers2 size={13} />
            {t(real ? 'Real map' : tileError || !online ? 'Offline map' : 'Demo map')}
          </button>
        )}
      </div>
      {(locating || locationError || (demo && tileError && position)) && (
        <div className="map-location-message" role="status">
          {t(
            locating
              ? 'Finding your location…'
              : locationError ||
                  'Your location is available, but the real map could not load. Tap the crosshair to retry.',
          )}
        </div>
      )}
      <div className="map-tools">
        <button
          title={t('Reset map bearing')}
          aria-label={t('Reset map bearing')}
          onClick={() => map.current?.resetNorth()}
        >
          <Compass size={19} />
        </button>
        <div>
          <button aria-label={t('Zoom in')} onClick={() => map.current?.zoomIn()}>
            <Plus size={18} />
          </button>
          <button aria-label={t('Zoom out')} onClick={() => map.current?.zoomOut()}>
            <Minus size={18} />
          </button>
        </div>
        <button
          type="button"
          aria-label={t('My location')}
          title={t('My location')}
          disabled={locating}
          onClick={locate}
        >
          <Crosshair size={18} />
        </button>
        <button
          type="button"
          aria-label={t(demo ? 'Center on Miami' : 'Home Base')}
          title={t(demo ? 'Center on Miami' : 'Home Base')}
          onClick={centerOnBase}
        >
          {demo ? <MapPin size={18} /> : <House size={18} />}
        </button>
        {demo && !picking && (
          <button type="button" aria-label={t('Home Base')} title={t('Home Base')} onClick={onHome}>
            <House size={18} />
          </button>
        )}
        <button
          aria-label={t(expanded ? 'Exit expanded map' : 'Expand map')}
          onClick={() => setExpanded(!expanded)}
        >
          <Expand size={16} />
        </button>
      </div>
      {unavailable && (
        <div className="map-error map-unavailable" role="status">
          <p>
            {t(online ? 'The real map could not load.' : 'Connect to the internet to load the real map.')}
          </p>
          {online && (
            <button
              type="button"
              className="button"
              onClick={() => {
                setTileError(false)
                setAttempt((value) => value + 1)
              }}
            >
              {t('Retry map')}
            </button>
          )}
        </div>
      )}
      {picking && loaded && !unavailable && (
        <div className="map-pick">
          {t(basePicking ? 'Tap the map to place your crew base' : 'Select a location on the map')}
          {basePicking && (
            <button
              type="button"
              className="button"
              onClick={() => {
                const point = map.current?.getCenter().wrap()
                if (point) {
                  interacted.current = true
                  onPick([point.lng, point.lat])
                }
              }}
            >
              {t('Use map center')}
            </button>
          )}
        </div>
      )}
      <div className="map-legend">
        <span className="legend-title">{t('MAP KEY')}</span>
        {Object.entries(categories).map(([id, c]) => (
          <span key={id} style={{ color: c.color }}>
            <CategoryIcon category={id as Category} size={12} />
            <i>{t(c.label)}</i>
          </span>
        ))}
      </div>
      {!real && <div className="map-credit">{t('SIDE QUEST CARTOGRAPHY')}</div>}
    </div>
  )
}
