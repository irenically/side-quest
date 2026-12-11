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
  onSelect,
  onHome,
  picking,
  onPick,
}: Props) {
  const { locale, t } = useLocale()
  const container = useRef<HTMLDivElement>(null)
  const holder = useRef<HTMLDivElement>(null)
  const map = useRef<maplibre.Map | null>(null)
  const current = useRef({ picking, onPick })
  current.current = { picking, onPick }
  const reduce = useReducedMotion()
  const [preference, setPreference] = useState(preferredMap)
  const [online, setOnline] = useState(navigator.onLine)
  const [tileError, setTileError] = useState(false)
  const real = preference === 'real' && online && !tileError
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

  const locationRequest = useRef(0)
  const pendingCenter = useRef(false)

  const cancelLocate = () => {
    locationRequest.current += 1
    pendingCenter.current = false
    setLocating(false)
    setLocationError('')
  }

  const locate = () => {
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

  const centerOnMiami = () => {
    cancelLocate()
    map.current?.flyTo({ center, zoom: defaultZoom(), duration: reduce ? 0 : 500 })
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
    if (!container.current) return
    setLoaded(false)
    setError(false)
    const minZoom = real ? 2 : 10
    const maxZoom = real ? 19 : 17
    const mode = real ? 'real' : 'demo'
    const savedView = views.current[mode]
    let initialLoad = true
    let world: maplibre.Map
    try {
      world = new maplibre.Map({
        container: container.current,
        style: real ? customStyle || realMapStyle(locale) : mapStyle,
        center: savedView?.center ?? center,
        zoom: savedView?.zoom ?? defaultZoom(),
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
    })
    world.on('error', () => {
      if (real) {
        if (initialLoad) setTileError(true)
      } else if (!world.isStyleLoaded()) setError(true)
    })
    world.on('click', (e) => {
      if (current.current.picking) current.current.onPick([e.lngLat.lng, e.lngLat.lat])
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
  }, [real, locale])
  useEffect(() => {
    const world = map.current
    if (!pendingCenter.current || !real || !loaded || !world || !position) return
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
    if (demo) add(home, t('Home Base'), '#ffbd72', <House size={17} />, onHome, 'home-pin')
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
  }, [demo, loaded, missions, now, selected, onSelect, onHome, picking, real, t])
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
    if (!loaded || !real || !world || !position) {
      setNearby(false)
      return
    }
    const playerPosition = maplibre.LngLat.convert(position)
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
  }, [loaded, locale, position, real])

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
      </div>
      {(locating || locationError || (tileError && position)) && (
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
          aria-label={t('Center on Miami')}
          title={t('Center on Miami')}
          onClick={centerOnMiami}
        >
          <MapPin size={18} />
        </button>
        <button
          aria-label={t(expanded ? 'Exit expanded map' : 'Expand map')}
          onClick={() => setExpanded(!expanded)}
        >
          <Expand size={16} />
        </button>
      </div>
      {picking && <div className="map-pick">{t('Select a location on the map')}</div>}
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
