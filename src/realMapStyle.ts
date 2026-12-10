import type { ExpressionSpecification, FilterSpecification, StyleSpecification } from 'maplibre-gl'
import type { Locale } from './locale'

export const realTileSource = 'https://tiles.openfreemap.org/planet'
import { mapTileSourceId as source } from './mapPlace'
const roads: FilterSpecification = [
  'match',
  ['get', 'class'],
  ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'],
  true,
  false,
]
const places: FilterSpecification = [
  'match',
  ['get', 'class'],
  ['city', 'town', 'village', 'suburb', 'neighbourhood', 'quarter'],
  true,
  false,
]

export function realMapStyle(locale: Locale): StyleSpecification {
  const name: ExpressionSpecification =
    locale === 'ru'
      ? ['coalesce', ['get', 'name:ru'], ['get', 'name']]
      : ['coalesce', ['get', 'name:en'], ['get', 'name']]
  return {
    version: 8,
    name: 'Side Quest — Real World',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { [source]: { type: 'vector', url: realTileSource } },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': '#232635' } },
      {
        id: 'residential',
        type: 'fill',
        source,
        'source-layer': 'landuse',
        filter: ['==', ['get', 'class'], 'residential'],
        paint: { 'fill-color': '#292b3b' },
      },
      {
        id: 'greenery',
        type: 'fill',
        source,
        'source-layer': 'landcover',
        filter: ['match', ['get', 'class'], ['wood', 'grass'], true, false],
        paint: { 'fill-color': '#293c42', 'fill-opacity': 0.65 },
      },
      {
        id: 'parks',
        type: 'fill',
        source,
        'source-layer': 'park',
        paint: { 'fill-color': '#2a3d42', 'fill-opacity': 0.68 },
      },
      {
        id: 'water',
        type: 'fill',
        source,
        'source-layer': 'water',
        paint: { 'fill-color': '#141e32', 'fill-outline-color': '#46546a' },
      },
      {
        id: 'waterways',
        type: 'line',
        source,
        'source-layer': 'waterway',
        paint: {
          'line-color': '#354b62',
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.4, 17, 2.2],
        },
      },
      {
        id: 'building',
        type: 'fill',
        source,
        'source-layer': 'building',
        minzoom: 12,
        paint: { 'fill-color': '#35364a', 'fill-outline-color': '#454355' },
      },
      {
        id: 'streets',
        type: 'line',
        source,
        'source-layer': 'transportation',
        minzoom: 10,
        filter: ['match', ['get', 'class'], ['minor', 'service', 'track', 'path'], true, false],
        paint: {
          'line-color': '#576075',
          'line-opacity': 0.8,
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.28, 15, 1.4, 18, 3.6],
        },
      },
      {
        id: 'road-casing',
        type: 'line',
        source,
        'source-layer': 'transportation',
        filter: roads,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#161828',
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1, 12, 3.5, 18, 14],
        },
      },
      {
        id: 'road',
        type: 'line',
        source,
        'source-layer': 'transportation',
        filter: roads,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['match', ['get', 'class'], ['motorway', 'trunk'], '#a084a2', '#777487'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.5, 12, 1.65, 18, 9],
        },
      },
      {
        id: 'street-labels',
        type: 'symbol',
        source,
        'source-layer': 'transportation_name',
        minzoom: 13,
        layout: {
          'symbol-placement': 'line',
          'text-field': name,
          'text-font': ['Noto Sans Regular'],
          'text-size': 10,
          'symbol-spacing': 300,
        },
        paint: { 'text-color': '#c2b9cf', 'text-halo-color': '#1b1b2b', 'text-halo-width': 1.25 },
      },
      {
        id: 'water-labels',
        type: 'symbol',
        source,
        'source-layer': 'water_name',
        minzoom: 9,
        layout: {
          'text-field': name,
          'text-font': ['Noto Sans Regular'],
          'text-letter-spacing': 0.18,
          'text-size': 11,
          'text-transform': 'uppercase',
        },
        paint: { 'text-color': '#7d98bc', 'text-halo-color': '#151e30', 'text-halo-width': 1 },
      },
      {
        id: 'place-labels',
        type: 'symbol',
        source,
        'source-layer': 'place',
        minzoom: 3,
        filter: places,
        layout: {
          'text-field': name,
          'text-font': ['Noto Sans Regular'],
          'text-letter-spacing': 0.1,
          'text-size': ['interpolate', ['linear'], ['zoom'], 3, 9, 13, 12, 18, 15],
          'text-transform': 'uppercase',
        },
        paint: { 'text-color': '#d6c6df', 'text-halo-color': '#211b31', 'text-halo-width': 1.4 },
      },
    ],
  }
}
