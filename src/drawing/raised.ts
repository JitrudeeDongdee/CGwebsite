import { entryDoors, type Bounds, type OpeningUnit } from './building3d'
import { isBalcony, isGroundCover, porchRails, verandaPosts } from './fixtures'
import { pointInPolygon } from './rooms'
import type { DrawFixture, Point } from './types'

/**
 * What a house standing clear of the ground needs: which things outside go up
 * with it, where the steps down are, and what holds it up. Worked out from the
 * plan every time, never stored.
 */

/** One going of an outdoor step. */
export const TREAD = 0.3
/** As narrow as steps out of wide glazing get. */
const NARROW = 1

/** ~170 mm a rise, which is what a stair actually is. */
export const stepsUp = (raise: number) => Math.max(1, Math.round(raise / 0.17))

/** Built onto the house at floor level: a porch, a veranda, a balcony drawn on the ground floor. */
export const isPlatform = (fixture: DrawFixture) => isBalcony(fixture.kind) && fixture.kind !== 'canopy'

/** A point in the fixture's own frame, its back at -y, on the plan. */
const from = (f: DrawFixture, x: number, y: number): Point => ({
  x: f.x + x * Math.cos(f.rotation) - y * Math.sin(f.rotation),
  y: f.y + x * Math.sin(f.rotation) + y * Math.cos(f.rotation),
})

export const cornersOf = (f: DrawFixture): Point[] =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => from(f, (x * f.width) / 2, (y * f.depth) / 2))

/** The top of a flight is level with the floor at (x, z), and it goes down along `out`. */
export interface Flight {
  id: string
  x: number
  z: number
  out: { x: number; z: number }
  angle: number
  width: number
  /** The ground-floor doors it is the way down from. */
  doors: string[]
  timber: boolean
}

/** Where a porch or veranda can be walked off: from and to along its front. */
function waysOff(f: DrawFixture): [number, number][] {
  if (f.kind === 'porch') {
    // Between the two lengths of its railing.
    const edges = porchRails(f.width).map(([at, long]) => [at - long / 2, at + long / 2])
    return [[edges.find(([, to]) => to < 0)?.[1] ?? -f.width / 2 + 0.15, edges.find(([at]) => at > 0)?.[0] ?? f.width / 2 - 0.15]]
  }
  if (f.kind !== 'veranda') return []
  const gaps = verandaPosts(f.width) - 1
  const bay = (f.width - 0.12) / gaps
  return Array.from({ length: gaps }, (_, i) => -f.width / 2 + 0.06 + bay * i)
    .map((at): [number, number] => [at + 0.12, at + bay - 0.12])
    .sort((one, two) => two[0] - one[0])
}

/** How far out of a door the raised floor ends: a door can stand in a recess. */
export function toEdge(x: number, z: number, out: { x: number; z: number }, base: Point[] | null): number {
  if (!base) return 0
  let last = 0
  for (let away = 0; away <= 3; away += 0.05) {
    if (pointInPolygon({ x: x + out.x * away, y: z + out.z * away }, base)) last = away
  }
  return last
}

/** A stretch of edge to come down from, and where along it the steps may be. */
interface Edge {
  id: string
  x: number
  z: number
  out: { x: number; z: number }
  angle: number
  from: number
  to: number
  doors: string[]
  timber: boolean
  /** The widest it wants to be. */
  most: number
  own?: DrawFixture
}

/** Steps down from everywhere you walk out: off the front of a porch, or straight out of a door with none. */
export function entryFlights(units: OpeningUnit[], site: DrawFixture[], raise: number, base: Point[] | null): Flight[] {
  if (raise <= 0.05) return []
  const platforms = site.filter(isPlatform)
  const reach = stepsUp(raise) * TREAD
  const doors = entryDoors(units).map((door) => ({
    door,
    on: platforms.find((f) => pointInPolygon({ x: door.x + door.outward!.x * 0.4, y: door.z + door.outward!.z * 0.4 }, cornersOf(f))),
  }))

  /** How much of the garden stands where a flight would, `at` along the edge. */
  const inWay = ({ x: ex, z: ez, out, own }: Edge, at: number, width: number) => {
    const [x, z] = [ex - out.z * at, ez + out.x * at]
    return site.filter((one) => {
      if (one === own || isGroundCover(one.kind) || one.kind === 'pool' || one.kind === 'canopy' || one.kind === 'column') return false
      const [dx, dz] = [one.x - x, one.y - z]
      const away = dx * out.x + dz * out.z
      const aside = Math.abs(dz * out.x - dx * out.z)
      // Its reach across and along the flight, whichever way it is turned.
      const turn = one.rotation - Math.atan2(out.z, out.x)
      const [c, n] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))]
      const along = (one.width * c + one.depth * n) / 2
      const across = (one.width * n + one.depth * c) / 2
      return aside < width / 2 + across && away + along > 0.15 && away - along < reach
    }).length
  }

  const edges: Edge[] = platforms.flatMap((f): Edge[][] => {
    const front = from(f, 0, f.depth / 2)
    const out = { x: -Math.sin(f.rotation), z: Math.cos(f.rotation) }
    const on = doors.filter((one) => one.on === f).map(({ door }) => door.id)
    const ways = waysOff(f).map(([a, b]): Edge => ({
      // Along an edge is `out` turned a quarter, which runs against the fixture's own x.
      id: f.id, x: front.x, z: front.y, out, angle: f.rotation, from: -b, to: -a, doors: on, timber: f.kind === 'veranda', most: f.kind === 'veranda' ? f.width * 0.4 : Infinity, own: f,
    }))
    return ways.length ? [ways] : []
  }).map((ways) =>
    ways
      .map((edge) => ({ edge, got: settle(edge) }))
      .reduce((best, one) => (one.got.blocked < best.got.blocked || (one.got.blocked === best.got.blocked && one.got.width > best.got.width + 0.3) ? one : best))
      .edge,
  )

  // Doors side by side in one wall share their steps.
  for (const { door, on } of doors) {
    if (on) continue
    const out = door.outward!
    const away = toEdge(door.x, door.z, out, base)
    const [x, z] = [door.x + out.x * away, door.z + out.z * away]
    const [a, b] = [-door.width / 2 - 0.25, door.width / 2 + 0.25]
    const beside = edges.find((one) => {
      if (one.own || one.out.x * out.x + one.out.z * out.z < 0.99) return false
      const [dx, dz] = [x - one.x, z - one.z]
      const at = dz * out.x - dx * out.z
      return Math.abs(dx * out.x + dz * out.z) < 0.1 && at + a < one.to && at + b > one.from
    })
    if (beside) {
      const at = (z - beside.z) * out.x - (x - beside.x) * out.z
      beside.from = Math.min(beside.from, at + a)
      beside.to = Math.max(beside.to, at + b)
      beside.doors.push(door.id)
    } else {
      edges.push({ id: door.id, x, z, out, angle: door.angle, from: a, to: b, doors: [door.id], timber: false, most: Infinity })
    }
  }

  /** The widest flight clear of the garden, as near the middle as it goes. */
  function settle(edge: Edge): { at: number; width: number; blocked: number } {
    const full = Math.min(edge.to - edge.from, edge.most)
    const middle = (edge.from + edge.to) / 2
    let best = { at: middle, width: full, blocked: inWay(edge, middle, full) }
    // A plain door keeps its whole width: steps down one side of it lead nowhere.
    const least = full > 2.2 ? NARROW : full
    for (let width = full; width >= least - 0.001 && best.blocked > 0; width -= 0.05) {
      const slack = (edge.to - edge.from - width) / 2
      for (let off = 0; off <= slack + 0.001 && best.blocked > 0; off += 0.05) {
        for (const at of [middle + off, middle - off]) {
          const blocked = inWay(edge, at, width)
          if (blocked < best.blocked) best = { at, width, blocked }
        }
      }
    }
    return best
  }

  return edges.map((edge) => {
    const { at, width } = settle(edge)
    const { id, x, z, out, angle, doors, timber } = edge
    return { id, x: x - out.z * at, z: z + out.x * at, out, angle, width, doors, timber }
  })
}

/** A storey's outline, or its box when it has none. */
export const outlineOr = (outline: Point[] | null | undefined, box: Bounds | null | undefined): Point[] | null =>
  outline ??
  (box
    ? [
        { x: box.minX, y: box.minZ },
        { x: box.maxX, y: box.minZ },
        { x: box.maxX, y: box.maxZ },
        { x: box.minX, y: box.maxZ },
      ]
    : null)

/** Under every corner, set back from the edge, and about every 2 m between them. */
export function pierSpots(outline: Point[], inset = 0.35): Point[] {
  const spots: Point[] = []
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]
    const long = Math.hypot(b.x - a.x, b.y - a.y)
    if (long < inset * 2) return
    const [dx, dy] = [(b.x - a.x) / long, (b.y - a.y) / long]
    const probe = { x: (a.x + b.x) / 2 - dy * 0.05, y: (a.y + b.y) / 2 + dx * 0.05 }
    const side = pointInPolygon(probe, outline) ? 1 : -1
    const run = long - inset * 2
    const gaps = Math.max(1, Math.round(run / 2))
    for (let k = 0; k <= gaps; k++) {
      const along = inset + (run * k) / gaps
      const spot = { x: a.x + dx * along - dy * inset * side, y: a.y + dy * along + dx * inset * side }
      if (!spots.some((one) => Math.hypot(one.x - spot.x, one.y - spot.y) < 0.6)) spots.push(spot)
    }
  })
  return spots
}
