import type { DrawFixture, DrawingState, FixtureKind, Point } from './types'
import { fixtureSpec, isGroundCover } from './fixtures'
import { placeOpenings } from './openings'
import { findRooms, pointInPolygon, type Room } from './rooms'
import { floorHoles, isStair, stairPlan } from './stairs'
import { EXTERIOR_WALL_THICKNESS, INTERIOR_WALL_THICKNESS } from './wallOutline'

/**
 * A whole room of furniture at one press: what goes in, and where it fits.
 *
 * Nothing here is a stored layout. Each set is a list of groups, largest first,
 * tried along every wall of the room as it stands: clear of the doors, of the
 * windows where a piece is tall, and with a way left to walk through.
 */
export const ROOM_SETS = ['living', 'dining', 'bedroom', 'work', 'reading'] as const
export type RoomSet = (typeof ROOM_SETS)[number]

export type Placed = Omit<DrawFixture, 'id'>

interface Rect {
  x: number
  y: number
  w: number
  d: number
  r: number
}

interface Part {
  kind: FixtureKind
  w: number
  d: number
  /** Middle, from the middle of the group's back edge; y goes into the room. */
  x: number
  y: number
  r?: number
}

interface Group {
  worth: number
  parts: Part[]
  /** Spots, in the same frame, one of which has to be walked up to. */
  reach: Point[]
  /** Its far side is a sofa's back, better off against a wall. */
  far?: number
  /** What has to stay empty between the parts: nobody watches a TV through a stove. */
  view?: Omit<Part, 'kind'>
}

/** Metres above the floor, for windows and sloping roofs. */
const HEIGHT: Partial<Record<FixtureKind, number>> = {
  sofa: 0.8, sofaL: 0.8, coffeeTable: 0.4, tv: 1.45, armchair: 0.9, floorLamp: 1.6, plantPot: 1.3,
  shelf: 1.9, lowShelf: 0.96, wardrobe: 2.2, closet: 2.1, desk: 1.1, bedDouble: 1.1, nightstand: 0.8,
  diningSet: 0.9, shoeCabinet: 1, wallArt: 1.95, rug: 0,
}

/** Plumbed, wired or built in, so it stays whatever the room becomes. */
const STAYS: FixtureKind[] = [
  'kitchen', 'counter', 'fridge', 'island', 'washer', 'acUnit', 'solar', 'woodStove', 'firewood', 'tatami',
]
/** Over the room or outside it, so not in the way. */
const OVERHEAD: FixtureKind[] = ['solar', 'acUnit', 'skylight', 'pendant', 'wallArt']

const FRONTS: Partial<Record<FixtureKind, number>> = {
  kitchen: 0.8, counter: 0.8, fridge: 0.7, washer: 0.6, shoeCabinet: 0.5, woodStove: 0.6,
  wardrobe: 0.6, closet: 0.6, shelf: 0.45, lowShelf: 0.4,
}

const turn = (p: Point, r: number): Point => ({
  x: p.x * Math.cos(r) - p.y * Math.sin(r),
  y: p.x * Math.sin(r) + p.y * Math.cos(r),
})
const from = (at: Point, r: number, p: Point): Point => {
  const q = turn(p, r)
  return { x: at.x + q.x, y: at.y + q.y }
}
const rectOf = (f: Placed): Rect => ({ x: f.x, y: f.y, w: f.width, d: f.depth, r: f.rotation })
const known = new WeakMap<Rect, Point[]>()
/** Kept, because the same walls are asked about thousands of times. */
function corners(rect: Rect): Point[] {
  let found = known.get(rect)
  if (!found) {
    const { x, y, w, d, r } = rect
    found = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => from({ x, y }, r, { x: (i * w) / 2, y: (j * d) / 2 }))
    known.set(rect, found)
  }
  return found
}
/** The gap between two shapes along one line, negative where they share some of it. */
function gapAlong(a: Point[], b: Point[], ux: number, uy: number): number {
  let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const p of a) {
    const v = p.x * ux + p.y * uy
    if (v < a0) a0 = v
    if (v > a1) a1 = v
  }
  for (const p of b) {
    const v = p.x * ux + p.y * uy
    if (v < b0) b0 = v
    if (v > b1) b1 = v
  }
  return Math.max(b0 - a1, a0 - b1)
}

/** Two turned rectangles sharing more than an edge. */
function overlap(a: Rect, b: Rect): boolean {
  if (Math.hypot(a.x - b.x, a.y - b.y) >= (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2) return false
  const [ca, cb] = [corners(a), corners(b)]
  for (const r of [a.r, b.r]) {
    const [ux, uy] = [Math.cos(r), Math.sin(r)]
    if (gapAlong(ca, cb, ux, uy) >= -0.005 || gapAlong(ca, cb, -uy, ux) >= -0.005) return false
  }
  return true
}

const holds = ({ x, y, w, d, r }: Rect, p: Point, margin = 0): boolean => {
  const q = turn({ x: p.x - x, y: p.y - y }, -r)
  return Math.abs(q.x) <= w / 2 + margin && Math.abs(q.y) <= d / 2 + margin
}

/** Whether changing what is in the room takes this piece away. */
function goes(fixture: DrawFixture, islands: DrawFixture[]): boolean {
  if (fixture.nodeId || STAYS.includes(fixture.kind)) return false
  const { group } = fixtureSpec(fixture.kind)
  if (group !== 'furniture' && group !== 'electronics') return false
  // A lamp over an island that stays, stays with it.
  if (fixture.kind === 'pendant') return !islands.some((one) => holds(rectOf(one), fixture, 0.3))
  return true
}

/** What would be taken out of this room. */
export function loosePieces(state: DrawingState, polygon: Point[]): DrawFixture[] {
  const islands = state.fixtures.filter((f) => f.kind === 'island')
  return state.fixtures.filter((f) => pointInPolygon(f, polygon) && goes(f, islands))
}

interface Edge {
  a: Point
  length: number
  /** Along it, and into the room. */
  u: Point
  n: Point
  half: number
}

interface Setting {
  polygon: Point[]
  area: number
  edges: Edge[]
  /** Nothing may stand here. */
  solid: Rect[]
  /** Nothing may stand here either, but it can be walked through. */
  clear: Rect[]
  /** In front of a window, and how high its sill is. */
  glass: { rect: Rect; sill: number }[]
  /** Spots that can be walked to now and still must be afterwards. */
  spots: Point[]
  kitchen: Point | null
  /** It had a shoe cabinet, which people still need by the door. */
  shoes: Placed | null
  headroom?: (p: Point) => number
}

/** Everything about the room that stays the same whatever is put in it. */
function settingOf(
  state: DrawingState,
  room: Room,
  below: DrawingState | null | undefined,
  headroom?: (p: Point) => number,
  tight = false,
): Setting {
  const { polygon } = room
  const { exteriorWallIds } = findRooms(state, below)
  const solid: Rect[] = []
  const clear: Rect[] = []
  const glass: Setting['glass'] = []
  const spots: Point[] = []

  const thick = new Map<string, number>()
  for (const wall of state.walls) {
    const [a, b] = [state.nodes[wall.a], state.nodes[wall.b]]
    if (!a || !b) continue
    const t = wall.thickness ?? (exteriorWallIds.has(wall.id) ? EXTERIOR_WALL_THICKNESS : INTERIOR_WALL_THICKNESS)
    thick.set([wall.a, wall.b].sort().join(), t)
    solid.push({
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      w: Math.hypot(b.x - a.x, b.y - a.y) + t,
      d: t,
      r: Math.atan2(b.y - a.y, b.x - a.x),
    })
  }

  // Straight stretches of wall, however many corners they are drawn with.
  const edges: Edge[] = []
  const at = (i: number) => polygon[(i + polygon.length) % polygon.length]
  polygon.forEach((a, i) => {
    const b = at(i + 1)
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length < 0.01) return
    const u = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
    let n = { x: -u.y, y: u.x }
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    if (!pointInPolygon({ x: mid.x + n.x * 0.05, y: mid.y + n.y * 0.05 }, polygon)) n = { x: -n.x, y: -n.y }
    const half = (thick.get([room.nodeIds[i], room.nodeIds[(i + 1) % polygon.length]].sort().join()) ?? 0.2) / 2
    const last = edges.at(-1)
    if (last && Math.abs(last.u.x * u.y - last.u.y * u.x) < 0.01 && last.n.x * n.x + last.n.y * n.y > 0.99) {
      last.length += length
      last.half = Math.max(last.half, half)
    } else edges.push({ a, length, u, n, half })
  })

  for (const { opening, center, width, direction, thickness } of placeOpenings(state, exteriorWallIds)) {
    const n = { x: -direction.y, y: direction.x }
    const side = [1, -1].find((s) =>
      pointInPolygon({ x: center.x + n.x * s * (thickness / 2 + 0.1), y: center.y + n.y * s * (thickness / 2 + 0.1) }, polygon),
    )
    if (!side) continue
    const r = Math.atan2(direction.y, direction.x)
    const strip = (deep: number, extra: number): Rect => {
      const out = side * (thickness / 2 + deep / 2)
      return { x: center.x + n.x * out, y: center.y + n.y * out, w: width + extra, d: deep, r }
    }
    if (opening.kind === 'door' || opening.open) {
      // A leaf swings by its own width; a wide one slides or comes in pairs.
      clear.push(strip(tight ? 0.8 : Math.min(0.95, Math.max(0.8, width)), 0.1))
      const out = side * (thickness / 2 + 0.4)
      spots.push({ x: center.x + n.x * out, y: center.y + n.y * out })
    } else {
      glass.push({ rect: strip(0.6, 0), sill: opening.sill ?? (opening.tall ? 0 : 0.9) })
    }
  }

  const step = (at: Point, towards: Point) => {
    const l = Math.hypot(towards.x, towards.y) || 1
    const [ux, uy] = [towards.x / l, towards.y / l]
    clear.push({ x: at.x + ux * 0.45, y: at.y + uy * 0.45, w: 0.9, d: 0.9, r: Math.atan2(uy, ux) })
    spots.push({ x: at.x + ux * 0.4, y: at.y + uy * 0.4 })
  }
  for (const hole of floorHoles(state, below)) {
    solid.push(rectOf(hole))
    if (!isStair(hole.kind)) continue
    const { outline, arrival } = stairPlan(hole.kind, hole.width, hole.depth)
    const [p, q] = [outline[arrival], outline[(arrival + 1) % outline.length]]
    const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
    const out = Math.abs(q.x - p.x) > Math.abs(q.y - p.y) ? { x: 0, y: Math.sign(mid.y) || 1 } : { x: Math.sign(mid.x) || 1, y: 0 }
    step(from(hole, hole.rotation, mid), turn(out, hole.rotation))
  }

  const loose = new Set(loosePieces(state, polygon).map((f) => f.id))
  let kitchen: Point | null = null
  const shoes = state.fixtures.find((f) => f.kind === 'shoeCabinet' && loose.has(f.id)) ?? null
  for (const f of state.fixtures) {
    if (loose.has(f.id) || OVERHEAD.includes(f.kind) || isGroundCover(f.kind) || f.kind === 'floorVoid') continue
    solid.push(rectOf(f))
    if (!pointInPolygon(f, polygon)) continue
    if (isStair(f.kind)) {
      const [p, q] = stairPlan(f.kind, f.width, f.depth).path
      step(from(f, f.rotation, p), turn({ x: p.x - q.x, y: p.y - q.y }, f.rotation))
    }
    const front = FRONTS[f.kind]
    if (front) {
      clear.push(frontOf(f, tight ? 0.5 : front))
      spots.push(from(f, f.rotation, { x: 0, y: f.depth / 2 + 0.35 }))
    }
    if (f.kind === 'kitchen' || (f.kind === 'counter' && !kitchen)) kitchen = { x: f.x, y: f.y }
  }
  // Only what comes near the room is worth asking about each time.
  const xs = polygon.map((p) => p.x)
  const ys = polygon.map((p) => p.y)
  const [cx, cy] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
  const box = { x: cx, y: cy, w: Math.max(...xs) - Math.min(...xs) + 0.4, d: Math.max(...ys) - Math.min(...ys) + 0.4, r: 0 }
  return { polygon, area: room.area, edges, solid: solid.filter((one) => overlap(one, box)), clear, glass, spots, kitchen, shoes, headroom }
}

function frontOf(f: Placed, deep: number): Rect {
  const mid = from(f, f.rotation, { x: 0, y: f.depth / 2 + deep / 2 })
  return { ...mid, w: f.width, d: deep, r: f.rotation }
}

const CELL = 0.12
const BODY = 0.26

/** Which of these spots a person can walk between, starting from the first. */
function walkable({ polygon, solid }: Setting, pieces: Placed[], targets: Point[]): (p: Point) => boolean {
  const xs = polygon.map((p) => p.x)
  const ys = polygon.map((p) => p.y)
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)]
  const across = Math.ceil((Math.max(...xs) - x0) / CELL)
  const down = Math.ceil((Math.max(...ys) - y0) / CELL)
  const taken = [...solid, ...pieces.filter((f) => !isGroundCover(f.kind) && f.kind !== 'wallArt').map(rectOf)]
  const blocked = new Uint8Array(across * down)
  for (const one of taken) {
    const cs = corners({ ...one, w: one.w + BODY * 2, d: one.d + BODY * 2 })
    const lo = (v: number[], o: number) => Math.max(0, Math.floor((Math.min(...v) - o) / CELL))
    const hi = (v: number[], o: number, n: number) => Math.min(n - 1, Math.ceil((Math.max(...v) - o) / CELL))
    const [cx, cy] = [cs.map((p) => p.x), cs.map((p) => p.y)]
    for (let j = lo(cy, y0); j <= hi(cy, y0, down); j++) {
      for (let i = lo(cx, x0); i <= hi(cx, x0, across); i++) {
        if (holds(one, { x: x0 + (i + 0.5) * CELL, y: y0 + (j + 0.5) * CELL }, BODY)) blocked[j * across + i] = 1
      }
    }
  }
  /** The free cell nearest a spot, which may itself be tight against something. */
  const near = (p: Point) => {
    let best = -1
    let away = 0.3
    const [ci, cj] = [Math.floor((p.x - x0) / CELL), Math.floor((p.y - y0) / CELL)]
    for (let j = Math.max(0, cj - 3); j <= Math.min(down - 1, cj + 3); j++) {
      for (let i = Math.max(0, ci - 3); i <= Math.min(across - 1, ci + 3); i++) {
        const c = { x: x0 + (i + 0.5) * CELL, y: y0 + (j + 0.5) * CELL }
        const d = Math.hypot(c.x - p.x, c.y - p.y)
        if (d < away && !blocked[j * across + i] && pointInPolygon(c, polygon)) [best, away] = [j * across + i, d]
      }
    }
    return best
  }
  const seen = new Uint8Array(across * down)
  const start = targets.map(near).find((cell) => cell >= 0)
  const queue = start === undefined ? [] : [start]
  if (start !== undefined) seen[start] = 1
  while (queue.length > 0) {
    const cell = queue.pop()!
    const i = cell % across
    for (const next of [i > 0 ? cell - 1 : -1, i < across - 1 ? cell + 1 : -1, cell - across, cell + across]) {
      if (next < 0 || next >= seen.length || seen[next] || blocked[next]) continue
      seen[next] = 1
      queue.push(next)
    }
  }
  return (p) => {
    const cell = near(p)
    return cell >= 0 && seen[cell] === 1
  }
}

const part = (kind: FixtureKind, x: number, y: number, w: number, d: number, r = 0): Part => ({ kind, x, y, w, d, r })

/** A TV on the wall, and a sofa `deep` metres out looking at it, perhaps from a little to one side. */
function lounge(sofa: 'sofaL' | 'sofa', w: number, tv: number, deep: number, worth: number, aside = 0): Group {
  const d = sofa === 'sofaL' ? 1.7 : 0.85
  const seat = deep - 0.85
  const table = Math.min(1, w * 0.5)
  const parts = [part('tv', 0, 0.2, tv, 0.4), part(sofa, aside, deep - d / 2, w, d, Math.PI)]
  const top = deep - d - 0.3 - 0.25
  if (top > 0.9) {
    parts.push(part('coffeeTable', aside, top, table, 0.5))
    const rug = Math.min(1.8, deep - 0.9)
    parts.push(part('rug', aside, seat - rug / 2 + 0.25, Math.min(2.6, w + 0.4), rug))
  }
  return { worth, parts, far: deep, view: { x: aside / 2, y: deep / 2, w: 0.8, d: deep - 1.4 }, reach: [{ x: -tv / 2 - 0.3, y: 0.9 }, { x: tv / 2 + 0.3, y: 0.9 }, { x: 0, y: 0.8 }] }
}

function bed(w: number, sides: number, worth: number): Group {
  const stand = w / 2 + 0.27
  const parts = [part('bedDouble', 0, 1, w, 2)]
  if (sides > 0) parts.push(part('nightstand', -stand, 0.2, 0.45, 0.4))
  if (sides > 1) parts.push(part('nightstand', stand, 0.2, 0.45, 0.4))
  if (sides > 1) parts.push(part('rug', 0, 1.5, w + 1, 1.5))
  return { worth, parts, reach: [{ x: -w / 2 - 0.35, y: 1.2 }, { x: w / 2 + 0.35, y: 1.2 }] }
}

const LIVING_DEPTHS = [2.3, 2.6, 3, 3.4, 3.8]

const WALL_GROUPS: Record<Exclude<RoomSet, 'dining'>, (area: number, across: number[]) => Group[]> = {
  living: (area, across) => {
    const deeps = [...LIVING_DEPTHS, ...across.filter((d) => d >= 2.2 && d <= 4.4)]
    return deeps.flatMap((deep) => [
      ...(area > 16 && deep >= 3.4 ? [lounge('sofaL', 2.6, 1.8, deep, 5)] : []),
      ...(deep >= 2.6 ? [lounge('sofa', 2, 1.6, deep, 4 - Math.abs(deep - 3.1) * 0.5)] : []),
      lounge('sofa', 1.6, 1.2, deep, 3 - Math.abs(deep - 2.8) * 0.5),
      // In a small room the two walls rarely have room straight across from each other.
      ...(area < 22 ? [0, 0.5, -0.5, 1, -1] : []).map((aside) =>
        lounge('sofa', 1.35, 1.1, deep, 2.4 - Math.abs(deep - 2.8) * 0.5 - Math.abs(aside) * 0.8, aside),
      ),
    ]).concat([
      // No wall to put a TV on across from it.
      { worth: 0.5, parts: [part('sofa', 0, 0.425, 1.6, 0.85), part('coffeeTable', 0, 1.4, 0.8, 0.5)], reach: [{ x: 1.1, y: 1 }, { x: -1.1, y: 1 }] },
      { worth: 0, parts: [part('sofa', 0, 0.425, 1.35, 0.85)], reach: [{ x: 0, y: 1.2 }] },
    ])
  },
  bedroom: () => [bed(1.6, 2, 4), bed(1.6, 1, 3), bed(1.6, 0, 2.2), bed(1.4, 1, 2), bed(1.4, 0, 1)],
  work: () => [
    { worth: 4, parts: [part('desk', -0.65, 0.5, 1.4, 1), part('shelf', 0.7, 0.2, 1.2, 0.4)], reach: [{ x: 0.7, y: 0.9 }, { x: -0.65, y: 1.3 }] },
    { worth: 2.5, parts: [part('desk', 0, 0.5, 1.4, 1)], reach: [{ x: 0, y: 1.3 }, { x: 1, y: 0.7 }, { x: -1, y: 0.7 }] },
    { worth: 1.5, parts: [part('desk', 0, 0.5, 1, 1)], reach: [{ x: 0, y: 1.3 }, { x: 0.8, y: 0.7 }, { x: -0.8, y: 0.7 }] },
  ],
  reading: () => [
    {
      worth: 4,
      parts: [
        part('shelf', -0.61, 0.2, 1.2, 0.4),
        part('shelf', 0.61, 0.2, 1.2, 0.4),
        part('rug', 0, 1.75, 2, 1.5),
        part('armchair', -1.05, 1.75, 0.8, 0.8, -Math.PI / 2),
        part('armchair', 1.05, 1.75, 0.8, 0.8, Math.PI / 2),
        part('coffeeTable', 0, 1.75, 0.7, 0.5),
      ],
      reach: [{ x: 0, y: 0.95 }, { x: 0, y: 2.5 }],
    },
    {
      worth: 2.5,
      parts: [part('shelf', -0.55, 0.2, 1.2, 0.4), part('armchair', 0.55, 0.4, 0.8, 0.8)],
      reach: [{ x: -0.55, y: 0.9 }, { x: 0.55, y: 1.2 }],
    },
    { worth: 1, parts: [part('armchair', 0, 0.4, 0.8, 0.8)], reach: [{ x: 0, y: 1.2 }] },
  ],
}

const DINING_SIZES: [number, number, number][] = [[2.2, 1.9, 4], [1.6, 1.8, 3], [1.2, 1.6, 2], [0.8, 1.5, 1]]

/** What a large room has space for besides, in order; a kitchen always wants a table. */
const BESIDES: Record<RoomSet, RoomSet[]> = {
  living: ['reading', 'work'],
  dining: ['reading', 'living'],
  bedroom: ['reading', 'work'],
  work: ['work', 'reading'],
  reading: ['work', 'reading'],
}

/** One piece against a wall wherever there is some to spare, biggest first. */
const EXTRAS: Record<RoomSet, [FixtureKind, number, number][][]> = {
  living: [[['shelf', 1.2, 0.4], ['lowShelf', 1.2, 0.35]]],
  dining: [[['lowShelf', 1.2, 0.35], ['shelf', 1.2, 0.4]]],
  bedroom: [[['wardrobe', 2, 0.6], ['wardrobe', 1.5, 0.6], ['wardrobe', 1, 0.6], ['lowShelf', 1.2, 0.35]], [['desk', 1.2, 1]]],
  work: [[['lowShelf', 1.2, 0.35]]],
  reading: [[['lowShelf', 1.2, 0.35]]],
}

interface Try {
  pieces: Placed[]
  reach: Point[]
  score: number
  /** Which way round it is, so that another one is really another. */
  way: string
}

class Filling {
  pieces: Placed[] = []
  zones: Rect[] = []
  reached: Point[] = []
  readonly set: Setting
  private readonly must: Point[]

  constructor(set: Setting) {
    this.set = set
    const open = walkable(set, [], set.spots)
    this.must = set.spots.filter(open)
  }

  /** Whether a piece can stand there, before asking if anyone can still get past. */
  fits(piece: Placed, own: Placed[] = []): boolean {
    const rect = rectOf(piece)
    const { set } = this
    const high = HEIGHT[piece.kind] ?? 1
    const cs = corners(rect)
    if (!cs.every((p) => pointInPolygon(p, set.polygon))) return false
    if (set.solid.some((one) => overlap(rect, one))) return false
    if (set.headroom && cs.some((p) => set.headroom!(p) < high)) return false
    const flat = isGroundCover(piece.kind)
    const others = [...this.pieces, ...own].filter((one) => isGroundCover(one.kind) === flat && one.kind !== 'wallArt')
    if (others.some((one) => overlap(rect, rectOf(one)))) return false
    if (flat) return true
    if (set.clear.some((one) => overlap(rect, one)) || this.zones.some((one) => overlap(rect, one))) return false
    if (high > 1.2 && set.glass.some(({ rect: pane, sill }) => high > sill && overlap(rect, pane))) return false
    const front = FRONTS[piece.kind]
    if (front) {
      const zone = frontOf(piece, front)
      if (!corners({ ...zone, w: zone.w * 0.9, d: zone.d * 0.9 }).every((p) => pointInPolygon(p, set.polygon))) return false
      if (set.solid.some((one) => overlap(zone, one))) return false
      if ([...this.pieces, ...own].some((one) => !isGroundCover(one.kind) && overlap(zone, rectOf(one)))) return false
    }
    return true
  }

  passable(pieces: Placed[], reach: Point[]): boolean {
    const spots = [...this.must, ...this.reached]
    const ok = walkable(this.set, [...this.pieces, ...pieces], spots.length > 0 ? spots : reach)
    return spots.every(ok) && (reach.length === 0 || reach.some(ok))
  }

  add(pieces: Placed[], reach: Point[] = []) {
    this.pieces.push(...pieces)
    for (const one of pieces) {
      const front = FRONTS[one.kind]
      if (front) this.zones.push(frontOf(one, front))
    }
    const ok = walkable(this.set, this.pieces, [...this.must, ...this.reached, ...reach])
    const got = reach.find(ok)
    if (got) this.reached.push(got)
  }

  /** The light a low piece would stand in: not forbidden, only worse. */
  shade(pieces: Placed[]): number {
    return this.set.glass.filter(({ rect, sill }) =>
      pieces.some((one) => (HEIGHT[one.kind] ?? 0) > sill + 0.05 && !isGroundCover(one.kind) && overlap(rectOf(one), rect)),
    ).length
  }

  /** Every way a group goes against a wall, best first. */
  alongWalls(groups: Group[]): Try[] {
    const { set } = this
    const found: Try[] = []
    set.edges.forEach((edge, e) => {
      const r = Math.atan2(-edge.n.x, edge.n.y)
      const gaps = set.headroom ? [0, 0.3, 0.6, 0.9, 1.2] : [0]
      for (const group of groups) {
        const left = Math.min(...group.parts.filter((p) => p.kind !== 'rug').map((p) => p.x - (p.r ? Math.max(p.w, p.d) : p.w) / 2))
        const right = Math.max(...group.parts.filter((p) => p.kind !== 'rug').map((p) => p.x + (p.r ? Math.max(p.w, p.d) : p.w) / 2))
        if (Math.min(right - left, group.parts[0].w) > edge.length) continue
        for (const gap of gaps) {
          let best: Try | null = null
          for (let t = 0.1; t < edge.length; t += 0.1) {
            const off = edge.half + 0.02 + gap
            const base = { x: edge.a.x + edge.u.x * t + edge.n.x * off, y: edge.a.y + edge.u.y * t + edge.n.y * off }
            if (!pointInPolygon({ x: base.x + edge.n.x * 0.1, y: base.y + edge.n.y * 0.1 }, set.polygon)) continue
            const pieces: Placed[] = []
            let ok = true
            for (const one of group.parts) {
              const piece: Placed = {
                kind: one.kind,
                ...from(base, r, { x: one.x, y: one.y }),
                rotation: r + (one.r ?? 0),
                width: one.w,
                depth: one.d,
              }
              if (this.fits(piece, pieces)) pieces.push(piece)
              // A rug that has no room is no reason not to put the bed there.
              else if (one.kind !== 'rug') {
                ok = false
                break
              }
            }
            if (!ok) continue
            const { view } = group
            if (view) {
              const sight = { ...from(base, r, view), w: view.w, d: view.d, r }
              if (set.solid.some((one) => overlap(one, sight))) continue
              if (this.pieces.some((one) => !isGroundCover(one.kind) && overlap(rectOf(one), sight))) continue
            }
            let score = group.worth - this.shade(pieces) * 0.8 - gap * 0.5
            if (group.far !== undefined) {
              const behind = from(base, r, { x: 0, y: group.far + 0.2 })
              if (set.solid.some((one) => holds(one, behind))) score += 1.2
            }
            // Out from under the cook's feet, and in the middle of its wall rather than off to one side.
            if (set.kitchen) score += Math.min(4, Math.hypot(base.x - set.kitchen.x, base.y - set.kitchen.y)) * 0.35
            score -= (Math.abs(t - edge.length / 2) / edge.length) * 0.6
            if (!best || score > best.score) {
              best = { pieces, reach: group.reach.map((p) => from(base, r, p)), score, way: `${e}` }
            }
          }
          if (best) found.push(best)
        }
      }
    })
    return found.sort((a, b) => b.score - a.score)
  }

  /** A dining table stands out in the room, chairs all round. */
  inTheOpen(): Try[] {
    const { polygon, kitchen, solid } = this.set
    const xs = polygon.map((p) => p.x)
    const ys = polygon.map((p) => p.y)
    const main = this.set.edges.reduce((a, b) => (b.length > a.length ? b : a))
    const lie = Math.atan2(main.u.y, main.u.x)
    const found: Try[] = []
    for (const [w, d, worth] of DINING_SIZES) {
      for (const [k, r] of [lie, lie + Math.PI / 2].entries()) {
        for (let x = Math.min(...xs) + 0.6; x < Math.max(...xs); x += 0.25) {
          for (let y = Math.min(...ys) + 0.6; y < Math.max(...ys); y += 0.25) {
            const piece: Placed = { kind: 'diningSet', x, y, rotation: r, width: w, depth: d }
            if (!this.fits(piece)) continue
            let score = worth - this.shade([piece]) * 0.2
            // Room to pull a chair out on as many sides as there can be.
            const taken = [...solid, ...this.pieces.filter((one) => !isGroundCover(one.kind)).map(rectOf)]
            for (const roomy of [0.3, 0.6, 0.9]) {
              if (!taken.some((one) => overlap({ x, y, w: w + roomy * 2, d: d + roomy * 2, r }, one))) score += 0.5
            }
            if (kitchen) score -= Math.min(6, Math.hypot(x - kitchen.x, y - kitchen.y)) * 0.3
            const reach = [[0, d / 2 + 0.3], [0, -d / 2 - 0.3], [w / 2 + 0.3, 0], [-w / 2 - 0.3, 0]]
            found.push({ pieces: [piece], reach: reach.map(([i, j]) => from({ x, y }, r, { x: i, y: j })), score, way: `${k}:${Math.round(x / 2)}:${Math.round(y / 2)}` })
          }
        }
      }
    }
    return found.sort((a, b) => b.score - a.score)
  }

  options(set: RoomSet): Try[] {
    if (set === 'dining') return this.inTheOpen()
    const across = this.set.edges.flatMap((edge) => {
      const mid = { x: edge.a.x + (edge.u.x * edge.length) / 2, y: edge.a.y + (edge.u.y * edge.length) / 2 }
      let deep = edge.half + 0.1
      while (deep < 8 && pointInPolygon({ x: mid.x + edge.n.x * deep, y: mid.y + edge.n.y * deep }, this.set.polygon)) deep += 0.05
      return [0.1, 0.15, 0.2].map((wall) => deep - 0.05 - edge.half - wall - 0.04)
    })
    return this.alongWalls(WALL_GROUPS[set](this.set.area, [...new Set(across.map((d) => Math.round(d * 100) / 100))]))
  }

  /** The best few that leave a way through, each a different way round. */
  choices(set: RoomSet, count: number): Try[] {
    const good: Try[] = []
    const ways = new Map<string, number>()
    for (const one of this.options(set)) {
      if (good.length === count) break
      if (good.some((other) => other.way === one.way)) continue
      const tried = ways.get(one.way) ?? 0
      if (tried > 12) continue
      ways.set(one.way, tried + 1)
      if (this.passable(one.pieces, one.reach)) good.push(one)
    }
    return good
  }

  /** One piece flat against a wall, tucked into a corner where it can be. */
  against(kind: FixtureKind, w: number, d: number): boolean {
    const spare: Try[] = []
    const reach = kind === 'desk' ? [{ x: 0, y: d + 0.25 }, { x: w / 2 + 0.3, y: d - 0.2 }, { x: -w / 2 - 0.3, y: d - 0.2 }] : [{ x: 0, y: d + 0.3 }]
    for (const [e, edge] of this.set.edges.entries()) {
      const r = Math.atan2(-edge.n.x, edge.n.y)
      const off = edge.half + 0.02 + d / 2
      for (let t = w / 2; t <= edge.length - w / 2 + 0.01; t += 0.1) {
        const at = { x: edge.a.x + edge.u.x * t + edge.n.x * off, y: edge.a.y + edge.u.y * t + edge.n.y * off }
        const piece: Placed = { kind, ...at, rotation: r, width: w, depth: d }
        if (!this.fits(piece)) continue
        const back = from(at, r, { x: 0, y: -d / 2 })
        spare.push({
          pieces: [piece],
          reach: reach.map((p) => from(back, r, p)),
          score: -Math.min(t, edge.length - t) - this.shade([piece]) * 2,
          way: `${e}`,
        })
      }
    }
    const good = spare.sort((a, b) => b.score - a.score).slice(0, 12).find((one) => this.passable(one.pieces, one.reach))
    if (good) this.add(good.pieces, good.reach)
    return good !== undefined
  }

  /** A lamp by the seat, a plant in a corner: the nearest spot to where it is wanted. */
  beside(kind: FixtureKind, size: number, wanted: Point[]): boolean {
    for (const p of wanted) {
      const piece: Placed = { kind, x: p.x, y: p.y, rotation: 0, width: size, depth: size }
      if (this.fits(piece) && this.passable([piece], [])) {
        this.add([piece])
        return true
      }
    }
    return false
  }

  /** Prints on the wall over the main piece, or on the longest bare stretch. */
  hang() {
    const main = this.pieces.filter((one) => ['sofa', 'sofaL', 'bedDouble', 'desk', 'diningSet'].includes(one.kind))
    let best: { piece: Placed; score: number } | null = null
    for (const edge of this.set.edges) {
      const r = Math.atan2(-edge.n.x, edge.n.y)
      const off = edge.half + 0.05
      for (let t = 0.75; t <= edge.length - 0.75; t += 0.1) {
        const at = { x: edge.a.x + edge.u.x * t + edge.n.x * off, y: edge.a.y + edge.u.y * t + edge.n.y * off }
        const piece: Placed = { kind: 'wallArt', ...at, rotation: r, width: 1.2, depth: 0.1 }
        const wide = { ...rectOf(piece), w: 1.3, d: 0.2 }
        const own = this.pieces.filter((one) => (HEIGHT[one.kind] ?? 1) > 1.2)
        if (own.some((one) => overlap(rectOf(one), wide))) continue
        if (this.set.glass.some(({ rect }) => overlap(rect, wide)) || this.set.clear.some((one) => overlap(one, wide))) continue
        // Its own wall is behind it; anything else there is a stair, a fridge or a wall across.
        const face = { ...at, x: at.x + edge.n.x * 0.12, y: at.y + edge.n.y * 0.12, w: 1.3, d: 0.1, r }
        if (this.set.solid.some((one) => overlap(one, face))) continue
        if (this.set.headroom && this.set.headroom(at) < 2) continue
        const near = Math.min(9, ...main.map((one) => Math.hypot(one.x - at.x, one.y - at.y)))
        const score = -near - Math.abs(t - edge.length / 2) * 0.1
        if (!best || score > best.score) best = { piece, score }
      }
    }
    if (best) this.pieces.push(best.piece)
  }

  dress(set: RoomSet) {
    const { shoes } = this.set
    if (shoes) {
      const { kind, x, y, rotation, width, depth } = shoes
      const same: Placed = { kind, x, y, rotation, width, depth }
      if (this.fits(same) && this.passable([same], [])) this.add([same])
      else this.against(kind, width, depth)
    }
    for (const sizes of EXTRAS[set]) sizes.some(([kind, w, d]) => this.against(kind, w, d))
    const seats = this.pieces.filter((one) => ['sofa', 'sofaL', 'armchair'].includes(one.kind))
    const beside = seats.flatMap((one) =>
      [1, -1].map((s) => from(one, one.rotation, { x: s * (one.width / 2 + 0.28), y: -one.depth / 2 + 0.28 })),
    )
    if (seats.length > 0) this.beside('floorLamp', 0.45, beside)
    const inCorners = this.set.polygon.flatMap((_, i, all) => {
      const p = all[i]
      return [0.45, 0.55].flatMap((off) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sy]) => ({ x: p.x + sx * off, y: p.y + sy * off })))
    })
    this.beside('plantPot', 0.6, inCorners)
    this.hang()
  }
}

/** How many ways round a set is offered. */
export const WAYS = 3

/**
 * The ways a set goes into a room, best first; empty when it does not fit.
 * They depend on the room and what stays in it, not on what is in it now.
 */
export function roomLayouts(
  set: RoomSet,
  state: DrawingState,
  room: Room,
  below?: DrawingState | null,
  headroom?: (p: Point) => number,
): Placed[][] {
  let setting = settingOf(state, room, below, headroom)
  let choices = new Filling(setting).choices(set, WAYS)
  if (choices.length === 0) {
    // A small room that does without some of the elbow room at the kitchen.
    setting = settingOf(state, room, below, headroom, true)
    choices = new Filling(setting).choices(set, WAYS)
  }
  return choices.map((main) => {
    const fill = new Filling(setting)
    fill.add(main.pieces, main.reach)
    const { area, kitchen } = setting
    const besides: RoomSet[] = [
      ...(kitchen && set !== 'dining' ? (['dining'] as const) : []),
      ...BESIDES[set].slice(0, area > 34 ? 2 : area > 20 ? 1 : 0),
    ]
    for (const extra of besides) {
      const [one] = fill.choices(extra, 1)
      if (one) fill.add(one.pieces, one.reach)
    }
    fill.dress(set)
    return fill.pieces
  })
}

/** Names that go on being true. A hall is still the way through, whatever stands in it. */
const FITTING: Record<RoomSet, string[]> = {
  living: ['living', 'livingKitchen', 'studio', 'tatami'],
  dining: ['dining', 'kitchen'],
  bedroom: ['bedroom', 'bedroom1', 'bedroom2', 'bedroom3', 'master', 'loft', 'studio'],
  work: ['work'],
  reading: ['reading'],
}
const HALLS = ['entrance', 'landing', 'family']

/** What the room is called once it is something else, or null to leave its name alone. */
export function nameFor(set: RoomSet, now: string | null, kitchen: boolean): string | null {
  if (now) {
    // One the customer typed is theirs.
    if (!now.startsWith('rooms.')) return null
    if ([...FITTING[set], ...HALLS].includes(now.slice('rooms.'.length))) return null
  }
  if (set === 'living') return kitchen ? 'rooms.livingKitchen' : 'rooms.living'
  if (set === 'dining') return kitchen ? 'rooms.kitchen' : 'rooms.dining'
  if (set === 'bedroom') return kitchen ? 'rooms.studio' : 'rooms.bedroom'
  return `rooms.${set}`
}

/** Out with what was in the room, in with these. A null name leaves the room's as it is. */
export function refurnish(state: DrawingState, room: Room, pieces: Placed[], name: string | null): DrawingState {
  const out = new Set(loosePieces(state, room.polygon).map((f) => f.id))
  const fixtures = [
    ...state.fixtures.filter((f) => !out.has(f.id)),
    ...pieces.map((one) => ({ ...one, id: `fixture_${crypto.randomUUID()}` })),
  ]
  if (!name) return { ...state, fixtures }
  const label = state.roomLabels.find((one) => pointInPolygon(one, room.polygon))
  const roomLabels = label
    ? state.roomLabels.map((one) => (one === label ? { ...one, name } : one))
    : [...state.roomLabels, { id: `label_${crypto.randomUUID()}`, ...room.centroid, name }]
  return { ...state, fixtures, roomLabels }
}
