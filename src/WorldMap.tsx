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
} from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { createRoot, type Root } from 'react-dom/client'
import { categories, home, status, type Category, type Mission } from './game'
import { labels, mapStyle } from './mapStyle'

maplibre.setWorkerUrl(workerUrl)

export const icons = { relationship: Heart, self: Star, pet: PawPrint, crew: Diamond, mystery: CircleHelp }
export const CategoryIcon = ({ category, size = 18 }: { category: Category; size?: number }) => {
  const Icon = icons[category]
  return <Icon size={size} />
}
interface Props {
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
export function WorldMap({ missions, now, selected, camera, onSelect, onHome, picking, onPick }: Props) {
  const { locale, t } = useLocale()
  const container = useRef<HTMLDivElement>(null)
  const holder = useRef<HTMLDivElement>(null)
  const map = useRef<maplibre.Map | null>(null)
  const current = useRef({ picking, onPick })
  current.current = { picking, onPick }
  const reduce = useReducedMotion()
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(false)
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    if (!container.current) return
    let world: maplibre.Map
    try {
      world = new maplibre.Map({
        container: container.current,
        style: import.meta.env.VITE_MAP_STYLE_URL || mapStyle,
        center,
        zoom: window.innerWidth < 650 ? 11.42 : 11.85,
        minZoom: 10,
        maxZoom: 17,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        fadeDuration: 0,
      })
    } catch {
      setError(true)
      return
    }
    map.current = world
    world.on('load', () => {
      setLoaded(true)
      setError(false)
    })
    world.on('error', () => {
      if (!world.isStyleLoaded()) setError(true)
    })
    world.on('click', (e) => {
      if (current.current.picking) current.current.onPick([e.lngLat.lng, e.lngLat.lat])
    })
    const resize = new ResizeObserver(() => world.resize())
    resize.observe(container.current)
    return () => {
      resize.disconnect()
      world.remove()
      map.current = null
    }
  }, [])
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
    if (!import.meta.env.VITE_MAP_STYLE_URL)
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
    add(home, t('Home Base'), '#ffbd72', <House size={17} />, onHome, 'home-pin')
    const p = document.createElement('span')
    p.className = 'player-dot'
    p.title = t('Demo player position')
    marker([-80.211, 25.765], p)
    return () => {
      all.forEach(({ marker, root }) => {
        marker.remove()
        if (root) queueMicrotask(() => root.unmount())
      })
    }
  }, [loaded, missions, now, selected, onSelect, onHome, picking, t])
  return (
    <div className={'map-frame ' + (expanded ? 'expanded' : '') + (picking ? ' picking' : '')} ref={holder}>
      <div ref={container} className="map-canvas" aria-label={t('Interactive world map')} />
      {error && <div className="map-error">{t('Map rendering is unavailable. Open Missions to play.')}</div>}
      <div className="map-shade" />
      <div className="world-heading">
        <div className="eyebrow">
          <span />
          {' ' + t('LIVE WORLD') + ' '}
          <i />
          {' ' + t('MIAMI, FL')}
        </div>
        <h1>
          {t('VICE')}
          <span>{(locale === 'ru' ? '' : ' ') + t('DISTRICT')}</span>
        </h1>
        <p>{t('Every street has a story.')}</p>
      </div>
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
          aria-label={t('Center world')}
          onClick={() =>
            map.current?.flyTo({
              center,
              zoom: window.innerWidth < 650 ? 11.42 : 11.85,
              essential: false,
              duration: reduce ? 0 : 500,
            })
          }
        >
          <Crosshair size={18} />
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
      <div className="map-credit">{t('SIDE QUEST CARTOGRAPHY')}</div>
    </div>
  )
}
