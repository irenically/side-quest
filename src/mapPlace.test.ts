import { describe, expect, it } from 'vitest'
import type { Feature } from 'geojson'
import { nearbyPlace, overviewTile } from './mapPlace'

function place(lng: number, lat: number, kind: string, name: string, russian?: string): Feature {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lng, lat] },
    properties: { class: kind, name, 'name:ru': russian },
  }
}

describe('labels from map tiles', () => {
  it('picks the nearby locality and district with localized names', () => {
    const data = [
      place(2.35, 48.86, 'city', 'Paris', 'Париж'),
      place(2.36, 48.86, 'quarter', 'Le Marais', 'Маре'),
      place(2.38, 48.88, 'quarter', 'La Villette'),
    ]
    expect(nearbyPlace(data, [2.36, 48.86], 'ru')).toEqual({ locality: 'Париж', district: 'Маре' })
    expect(nearbyPlace(data, [2.36, 48.86], 'en')).toEqual({ locality: 'Paris', district: 'Le Marais' })
  })

  it('ignores distant names and non-place features', () => {
    const data = [place(2.35, 48.86, 'city', 'Paris'), place(0, 0, 'state', 'Region')]
    expect(nearbyPlace(data, [0, 0], 'en')).toEqual({})
  })

  it('shows a local district when a locality is unavailable and avoids duplicate labels', () => {
    expect(nearbyPlace([place(2.35, 48.86, 'suburb', 'District')], [2.35, 48.86], 'en')).toEqual({
      district: 'District',
    })
    const data = [place(2.35, 48.86, 'town', 'Same'), place(2.35, 48.86, 'suburb', 'Same')]
    expect(nearbyPlace(data, [2.35, 48.86], 'en').district).toBeUndefined()
  })
})

it('uses a broad tile around the position, with valid edge coordinates', () => {
  expect(overviewTile([2.3624, 48.8574])).toEqual({ z: 10, x: 518, y: 352 })
  expect(overviewTile([180, -90]).y).toBe(1023)
})

it('does not pick a smaller town across the river over the major city around its district', () => {
  const city = place(-74.0, 40.71, 'city', 'New York')
  city.properties = { ...city.properties, rank: 1 }
  const town = place(-74.02, 40.76, 'town', 'West New York')
  const district = place(-73.982, 40.765, 'neighbourhood', 'Columbus Circle')
  expect(nearbyPlace([city, town, district], [-73.9818, 40.7635], 'en')).toEqual({
    locality: 'New York',
    district: 'Columbus Circle',
  })
})
