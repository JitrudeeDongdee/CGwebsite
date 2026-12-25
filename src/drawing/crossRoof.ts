import type { DrawingState, Point } from './types'
import type { RoofBounds } from './roof'

/**
 * Two gables meeting at a right angle, for a house whose top storey is an L
 * (or a plain rectangle, which gets a smaller gable over its front).
 *
 * Each gable is built whole and then trimmed wherever the other one stands
 * higher, which is exactly where the valley runs. Leaving the hidden parts in
 * would put strips of roof through the rooms below.
 */

/** The corner missing from an L: where the two inner walls meet, and which corner it is. */
export interface Notch {
  x: number
  z: number
  side: { x: 'min' | 'max'; z: 'min' | 'max' }
}

/** One gable, before trimming. */
export interface GablePart extends RoofBounds {
  ridge: 'x' | 'z'
  /** Which ends are a wall with the roof running out past it. */
  ends: { min: boolean; max: boolean }
}

/** A height that is linear over the plan: `c + x * dx + z * dz`. */
type Plane = (x: number, z: number) => number
export type Flat = [number, number]
/** Inside where this is not negative. */
export type Side = (u: number, v: number) => number

const NEAR = 0.05

/** The missing corner of an L-shaped shell, or null for any other shape. */
export function notchOf(
  state: DrawingState,
  exteriorWallIds: ReadonlySet<string>,
  bounds: RoofBounds | null,
): Notch | null {
  if (!bounds) return null
  const ids = new Set(state.walls.filter((w) => exteriorWallIds.has(w.id)).flatMap((w) => [w.a, w.b]))
  const nodes = [...ids].map((id) => state.nodes[id]).filter((n): n is NonNullable<typeof n> => n !== undefined)
  const near = (a: number, b: number) => Math.abs(a - b) < NEAR
  const sides = ['min', 'max'] as const
  const missing = sides.flatMap((x) =>
    sides
      .filter((z) => !nodes.some((n) => near(n.x, bounds[`${x}X`]) && near(n.y, bounds[`${z}Z`])))
      .map((z) => ({ x, z })),
  )
  if (missing.length !== 1) return null
  const [side] = missing
  // The walls either side of the missing corner stop short of it, here.
  const along = nodes.filter((n) => near(n.y, bounds[`${side.z}Z`])).map((n) => n.x)
  const across = nodes.filter((n) => near(n.x, bounds[`${side.x}X`])).map((n) => n.y)
  if (along.length === 0 || across.length === 0) return null
  const x = side.x === 'max' ? Math.max(...along) : Math.min(...along)
  const z = side.z === 'max' ? Math.max(...across) : Math.min(...across)
  // Without a corner there it is a stepped or slanted shape, not an L.
  if (!nodes.some((n) => near(n.x, x) && near(n.y, z))) return null
  return { x, z, side }
}

/** The long gable, and the one standing out from it. */
export function gableParts(bounds: RoofBounds, notch: Notch | null | undefined): [GablePart, GablePart] {
  const { minX, maxX, minZ, maxZ } = bounds
  const long = maxX - minX >= maxZ - minZ
  const both = { min: true, max: true }
  if (long) {
    const front = notch?.side.z !== 'min'
    const main: GablePart = {
      minX,
      maxX,
      minZ: notch && !front ? notch.z : minZ,
      maxZ: notch && front ? notch.z : maxZ,
      ridge: 'x',
      ends: both,
    }
    const middle = (main.minZ + main.maxZ) / 2
    const reach = Math.min((maxX - minX) * 0.5, (maxZ - minZ) * 0.9)
    const centre = (minX + maxX) / 2
    return [
      main,
      {
        minX: notch ? (notch.side.x === 'max' ? minX : notch.x) : centre - reach / 2,
        maxX: notch ? (notch.side.x === 'max' ? notch.x : maxX) : centre + reach / 2,
        minZ: front ? middle : minZ,
        maxZ: front ? maxZ : middle,
        ridge: 'z',
        ends: { min: !front, max: front },
      },
    ]
  }
  // The same thing turned a quarter.
  const turned = gableParts(
    { minX: minZ, maxX: maxZ, minZ: minX, maxZ: maxX },
    notch && { x: notch.z, z: notch.x, side: { x: notch.side.z, z: notch.side.x } },
  )
  return turned.map((part) => ({
    minX: part.minZ,
    maxX: part.maxZ,
    minZ: part.minX,
    maxZ: part.maxX,
    ridge: part.ridge === 'x' ? 'z' : 'x',
    ends: part.ends,
  })) as [GablePart, GablePart]
}

/** The part of a convex polygon where `side` is not negative. */
function clip(poly: Flat[], side: Side): Flat[] {
  const out: Flat[] = []
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]
    const [da, db] = [side(...a), side(...b)]
    if (da >= 0) out.push(a)
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db)
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  })
  return out
}

function areaOf(poly: Flat[]): number {
  return Math.abs(poly.reduce((sum, [x, z], i) => {
    const [x2, z2] = poly[(i + 1) % poly.length]
    return sum + x * z2 - x2 * z
  }, 0) / 2)
}

/** A convex polygon with a convex region taken out of it, as convex pieces. */
export function without(poly: Flat[], region: Side[]): Flat[][] {
  const kept: Flat[][] = []
  let rest = poly
  for (const side of region) {
    const outside = clip(rest, (u, v) => -side(u, v))
    if (outside.length > 2 && areaOf(outside) > 1e-5) kept.push(outside)
    rest = clip(rest, side)
    if (rest.length < 3 || areaOf(rest) < 1e-5) return kept
  }
  return kept
}

/** The sides of a convex polygon, whichever way round it is drawn. */
export function sidesOf(poly: Flat[]): Side[] {
  const turn = Math.sign(
    poly.reduce((sum, [x, z], i) => {
      const [x2, z2] = poly[(i + 1) % poly.length]
      return sum + x * z2 - x2 * z
    }, 0),
  )
  return poly.map(([x, z], i) => {
    const [x2, z2] = poly[(i + 1) % poly.length]
    return (u, v) => turn * ((x2 - x) * (v - z) - (z2 - z) * (u - x))
  })
}

export interface CrossRoof {
  slopes: { ridge: 'x' | 'z'; points: [number, number, number][] }[]
  edges: [[number, number, number], [number, number, number]][]
  /** Wall closing each gable, before windows are cut in it. */
  walls: { along: 'x' | 'z'; at: number; points: Flat[] }[]
  apex: number
}

export function crossRoof(
  bounds: RoofBounds,
  notch: Notch | null | undefined,
  { eaves, slope, overhang }: { eaves: number; slope: number; overhang: number },
): CrossRoof {
  const parts = gableParts(bounds, notch).map((part) => {
    const alongX = part.ridge === 'x'
    const [lo, hi] = alongX ? [part.minZ, part.maxZ] : [part.minX, part.maxX]
    const middle = (lo + hi) / 2
    const ridgeY = eaves + (slope * (hi - lo)) / 2
    const start = (alongX ? part.minX : part.minZ) - (part.ends.min ? overhang : 0)
    const end = (alongX ? part.maxX : part.maxZ) + (part.ends.max ? overhang : 0)
    const flat = (along: number, across: number): Flat => (alongX ? [along, across] : [across, along])
    const height = (sign: 1 | -1): Plane => (x, z) => ridgeY - sign * slope * ((alongX ? z : x) - middle)
    return { part, alongX, lo, hi, middle, ridgeY, start, end, flat, heights: [height(-1), height(1)] as const }
  })

  const slopes: CrossRoof['slopes'] = []
  const edges: CrossRoof['edges'] = []
  const walls: CrossRoof['walls'] = []

  parts.forEach((one, index) => {
    const other = parts[1 - index]
    const over = sidesOf([
      other.flat(other.start, other.lo - overhang),
      other.flat(other.end, other.lo - overhang),
      other.flat(other.end, other.hi + overhang),
      other.flat(other.start, other.hi + overhang),
    ]).map<Side>((side) => (u, v) => side(u, v) + 1e-6)
    /** Where the other gable stands higher than this height. */
    const hidden = (mine: Plane): Side[] => [
      ...over,
      ...other.heights.map<Side>((theirs) => (x, z) => theirs(x, z) - mine(x, z) + 1e-6),
    ]

    one.heights.forEach((height, i) => {
      const outer = i === 0 ? one.lo - overhang : one.hi + overhang
      const whole = [
        one.flat(one.start, outer),
        one.flat(one.end, outer),
        one.flat(one.end, one.middle),
        one.flat(one.start, one.middle),
      ]
      const at = ([x, z]: Flat): [number, number, number] => [x, height(x, z), z]
      const cut = hidden(height)
      for (const poly of without(whole, cut)) {
        slopes.push({ ridge: one.part.ridge, points: poly.map(at) })
      }

      const edge = (a: Flat, b: Flat) => {
        for (const [from, to] of visible(a, b, cut)) edges.push([at(from), at(to)])
      }
      edge(whole[0], whole[1])
      if (one.part.ends.min) edge(whole[3], whole[0])
      if (one.part.ends.max) edge(whole[1], whole[2])
    })

    const [first, last] = one.alongX ? [one.part.minX, one.part.maxX] : [one.part.minZ, one.part.maxZ]
    for (const [end, at] of [
      [one.part.ends.min, first],
      [one.part.ends.max, last],
    ] as const) {
      if (!end) continue
      walls.push({
        along: one.alongX ? 'z' : 'x',
        at,
        points: [
          [one.lo, eaves],
          [one.middle, one.ridgeY],
          [one.hi, eaves],
        ],
      })
    }
  })

  return { slopes, edges, walls, apex: Math.max(...parts.map((one) => one.ridgeY)) }
}

/** The stretches of a line outside a convex region. */
export function visible(a: Flat, b: Flat, region: Side[]): [Flat, Flat][] {
  let [from, to] = [0, 1]
  for (const side of region) {
    const [da, db] = [side(...a), side(...b)]
    if (da < 0 && db < 0) return [[a, b]]
    if (da < 0) from = Math.max(from, da / (da - db))
    else if (db < 0) to = Math.min(to, da / (da - db))
  }
  if (from >= to) return [[a, b]]
  const at = (t: number): Flat => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  const out: [Flat, Flat][] = []
  if (from > 1e-3) out.push([a, at(from)])
  if (to < 1 - 1e-3) out.push([at(to), b])
  return out
}

/** The outer walls as one closed loop, or null when they do not make one. */
export function outlineOf(state: DrawingState, exteriorWallIds: ReadonlySet<string>): Point[] | null {
  const next = new Map<string, string[]>()
  for (const wall of state.walls) {
    if (!exteriorWallIds.has(wall.id)) continue
    next.set(wall.a, [...(next.get(wall.a) ?? []), wall.b])
    next.set(wall.b, [...(next.get(wall.b) ?? []), wall.a])
  }
  if (next.size < 3 || [...next.values()].some((ends) => ends.length !== 2)) return null
  const [start] = next.keys()
  const loop = [start]
  for (let before = '', at = start; ; ) {
    const ends = next.get(at)!
    const to = ends[0] === before ? ends[1] : ends[0]
    if (to === start) break
    loop.push(to)
    ;[before, at] = [at, to]
    if (loop.length > next.size) return null
  }
  if (loop.length !== next.size) return null
  return loop.map((id) => ({ x: state.nodes[id].x, y: state.nodes[id].y }))
}
