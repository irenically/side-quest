import { LngLat, type LngLatLike } from 'maplibre-gl'
import type { Feature } from 'geojson'
import type { Locale } from './locale'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'

export const mapTileSourceId = 'openmaptiles'

const localityDistance: Record<string, number> = { city: 18000, town: 7000, village: 3500, hamlet: 1500 }
const districtDistance: Record<string, number> = { suburb: 2500, quarter: 1500, neighbourhood: 1200 }

export function nearbyPlace(
  features: Pick<Feature, 'geometry' | 'properties'>[],
  center: LngLatLike,
  locale: Locale,
): { locality?: string; district?: string } {
  const origin = LngLat.convert(center)
  let locality: string | undefined
  let district: string | undefined
  let closestLocality = Infinity
  let closestDistrict = Infinity
  for (const feature of features) {
    if (feature.geometry.type !== 'Point') continue
    const properties = feature.properties
    if (!properties) continue
    const kind = properties.class
    const name = properties['name:' + locale] || properties['name_' + locale] || properties.name
    if (typeof name !== 'string' || typeof kind !== 'string' || !name.trim()) continue
    const [lng, lat] = feature.geometry.coordinates
    const distance = origin.distanceTo(new LngLat(lng, lat))
    // A major city's label can sit several kilometres from its neighbourhoods.
    const majorCity = kind === 'city' && typeof properties.rank === 'number' && properties.rank <= 2
    const localityScore = majorCity && distance < 11000 ? distance * 0.45 : distance
    if (distance <= (localityDistance[kind] ?? -1) && localityScore < closestLocality) {
      locality = name
      closestLocality = localityScore
    } else if (distance <= (districtDistance[kind] ?? -1) && distance < closestDistrict) {
      district = name
      closestDistrict = distance
    }
  }
  return { locality, district: district === locality ? undefined : district }
}

// A z10 tile covers a broad area and contains place labels that may be outside the detailed viewport.
export function overviewTile(center: LngLatLike) {
  const point = LngLat.convert(center).wrap()
  const z = 10
  const size = 2 ** z
  const latitude = Math.max(-85.05112878, Math.min(85.05112878, point.lat))
  const x = Math.min(size - 1, Math.floor(((point.lng + 180) / 360) * size))
  const y = Math.max(
    0,
    Math.min(
      size - 1,
      Math.floor(((1 - Math.asinh(Math.tan((latitude * Math.PI) / 180)) / Math.PI) / 2) * size),
    ),
  )
  return { z, x, y }
}

export async function readOverviewPlaces(
  template: string,
  center: LngLatLike,
  signal: AbortSignal,
): Promise<Feature[]> {
  const { z, x, y } = overviewTile(center)
  const url = template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
  const response = await fetch(url, { signal })
  if (!response.ok) return []
  const layer = new VectorTile(new PbfReader(new Uint8Array(await response.arrayBuffer()))).layers.place
  if (!layer) return []
  return Array.from({ length: layer.length }, (_, i) => layer.feature(i).toGeoJSON(x, y, z))
}
