import type { StyleSpecification, FillLayerSpecification, LineLayerSpecification } from 'maplibre-gl'
import type { Feature, Geometry } from 'geojson'

type XY = [number, number]
const xy = (x: number, y: number): XY => [-80.25 + x * 0.001, 25.72 + y * 0.001]
const features: Feature<Geometry>[] = []
const poly = (points: XY[], kind: string) =>
  features.push({
    type: 'Feature',
    properties: { kind },
    geometry: { type: 'Polygon', coordinates: [[...points, points[0]].map(([x, y]) => xy(x, y))] },
  })
const line = (points: XY[], kind: string) =>
  features.push({
    type: 'Feature',
    properties: { kind },
    geometry: { type: 'LineString', coordinates: points.map(([x, y]) => xy(x, y)) },
  })
const label = (x: number, y: number, name: string) =>
  features.push({
    type: 'Feature',
    properties: { kind: 'label', name },
    geometry: { type: 'Point', coordinates: xy(x, y) },
  })
const mainland: XY[] = [
  [-160, -110],
  [64, -110],
  [65, -10],
  [57, 4],
  [55, 18],
  [58, 27],
  [53, 39],
  [56, 46],
  [51, 54],
  [54, 67],
  [50, 77],
  [53, 89],
  [47, 103],
  [48, 180],
  [-160, 180],
]
const key: XY[] = [
  [77, -80],
  [89, -80],
  [88, -4],
  [91, 11],
  [88, 23],
  [98, 35],
  [96, 49],
  [103, 63],
  [104, 80],
  [100, 89],
  [105, 111],
  [102, 180],
  [86, 180],
  [89, 99],
  [87, 84],
  [90, 72],
  [85, 61],
  [86, 50],
  [79, 42],
  [78, 32],
  [81, 22],
  [77, 12],
  [74, -5],
]
const islands: XY[][] = [
  [
    [61, 29],
    [66, 33],
    [71, 29],
    [69, 23],
    [63, 22],
  ],
  [
    [64, 50],
    [66, 54],
    [72, 53],
    [73, 49],
    [68, 47],
  ],
  [
    [64, 72],
    [72, 75],
    [76, 73],
    [74, 68],
    [65, 66],
  ],
]
const land = [mainland, key, ...islands]
const inside = (x: number, y: number, p: XY[]) =>
  p.reduce((v, [ax, ay], i) => {
    const [bx, by] = p[(i + 1) % p.length]
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !v : v
  }, false)
const river: XY[] = [
  [-150, 50],
  [-38, 52],
  [-23, 49],
  [-12, 53],
  [-3, 52],
  [8, 47],
  [16, 48],
  [23, 44],
  [31, 44],
  [39, 38],
  [45, 36],
  [59, 31],
  [61, 35],
  [47, 40],
  [41, 42],
  [33, 48],
  [23, 49],
  [16, 53],
  [8, 52],
  [-3, 57],
  [-12, 57],
  [-24, 54],
  [-38, 57],
  [-150, 55],
]
land.forEach((p) => poly(p, 'land'))
const rng = (x: number, y: number) => {
  const z = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return z - Math.floor(z)
}
const allowed = (x: number, y: number) => land.some((p) => inside(x, y, p)) && !inside(x, y, river)
const warp = (x: number, y: number): XY => [
  x + Math.sin(y / 13) * 1.4 + y * 0.064,
  y + Math.sin(x / 11) * 1.7 - x * 0.042,
]
for (let x = -92; x < 125; x += 2.65)
  for (let y = -35; y < 142; y += 2.45) {
    const corners = [warp(x, y), warp(x + 2.65, y), warp(x + 2.65, y + 2.45), warp(x, y + 2.45)]
    if (!corners.every(([a, b]) => allowed(a, b))) continue
    const r = rng(x, y)
    if (r > 0.28)
      poly(
        [
          warp(x + 0.24, y + 0.23),
          warp(x + 2.35, y + 0.23),
          warp(x + 2.35, y + 2.19),
          warp(x + 0.24, y + 2.19),
        ],
        r > 0.88 ? 'park' : r > 0.58 ? 'block' : 'blockAlt',
      )
    line([corners[0], corners[1]], Math.round(y / 2.45) % 6 === 0 ? 'road' : 'street')
    line([corners[0], corners[3]], Math.round(x / 2.65) % 6 === 0 ? 'road' : 'street')
    if (r > 0.48 && r < 0.86)
      for (let b = 0; b < 3; b++) {
        const bx = x + 0.44 + b * 0.61,
          by = y + 0.48 + r * 0.35
        poly([warp(bx, by), warp(bx + 0.43, by), warp(bx + 0.43, by + 0.82), warp(bx, by + 0.82)], 'building')
      }
  }
poly(river, 'river')
for (const points of [
  [
    [-100, 23],
    [-14, 24],
    [3, 29],
    [29, 31],
    [45, 33],
    [61, 35],
    [78, 32],
    [88, 36],
  ],
  [
    [9, -55],
    [12, 3],
    [16, 24],
    [17, 41],
    [19, 61],
    [14, 81],
    [15, 135],
  ],
  [
    [42, -49],
    [43, 7],
    [42, 26],
    [45, 35],
    [43, 59],
    [44, 90],
    [40, 125],
  ],
  [
    [-95, 74],
    [-3, 75],
    [21, 73],
    [41, 72],
    [60, 72],
    [72, 71],
    [88, 72],
    [99, 73],
  ],
  [
    [84, -40],
    [83, 16],
    [87, 33],
    [92, 43],
    [94, 66],
    [97, 83],
    [95, 120],
  ],
  [
    [55, 50],
    [66, 51],
    [83, 48],
    [96, 47],
  ],
  [
    [-55, 8],
    [-4, 11],
    [10, 14],
    [37, 15],
    [53, 13],
  ],
] as XY[][])
  line(points, 'arterial')
for (let i = 0; i < 34; i++) {
  const x = 59 + rng(i, 7) * 68,
    y = -8 + rng(i, 4) * 124
  if (!allowed(x, y))
    line(
      [
        [x, y],
        [x + 1 + rng(i, 2) * 3, y + 0.35],
      ],
      'ripple',
    )
}
label(19, 79, 'LITTLE HAVANA')
label(41, 62, 'DOWNTOWN')
label(15, 24, 'HORIZON PARK')
label(77, 55, 'BISCAYNE BAY')
label(97, 68, 'NEON KEY')
label(55, 8, 'SOUTH POINT')
label(31, 92, 'VICE DISTRICT')
const data = { type: 'FeatureCollection' as const, features }
export const labels = features.filter((f) => f.geometry.type === 'Point')
export const mapStyle: StyleSpecification = {
  version: 8,
  sources: { world: { type: 'geojson', data } },
  layers: [
    { id: 'water', type: 'background', paint: { 'background-color': '#141c2c' } },
    ...[
      ['land', '#252834', '#414552'],
      ['block', '#2d303b', '#2d303b'],
      ['blockAlt', '#282b37', '#282b37'],
      ['park', '#26383b', '#364143'],
      ['building', '#383a46', '#383a46'],
      ['river', '#151e30', '#394354'],
    ].map<FillLayerSpecification>(([kind, color, edge]) => ({
      id: kind,
      type: 'fill' as const,
      source: 'world',
      filter: ['==', ['get', 'kind'], kind],
      paint: { 'fill-color': color, 'fill-outline-color': edge },
    })),
    ...[
      ['ripple', '#233148', 0.7],
      ['street', '#434552', 0.7],
      ['road', '#535563', 1.0],
      ['arterial', '#151923', 4],
      ['arterialGlow', '#777681', 1.45],
    ].map<LineLayerSpecification>(([kind, color, w]) => ({
      id: String(kind),
      type: 'line' as const,
      source: 'world',
      filter: ['==', ['get', 'kind'], kind === 'arterialGlow' ? 'arterial' : String(kind)],
      layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const },
      paint: {
        'line-color': String(color),
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, Number(w) * 0.6, 15, Number(w) * 1.8],
      },
    })),
  ],
}
