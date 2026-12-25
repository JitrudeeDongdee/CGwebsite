import type { DrawFixture, DrawingState, Point } from './types'
import { distanceToSegment } from './geometry'
import { findRooms, pointInPolygon } from './rooms'
import { EXTERIOR_WALL_THICKNESS, INTERIOR_WALL_THICKNESS } from './wallOutline'

/** How near a wall a picture has to come to be hung on it. */
const REACH = 0.75

const hangs = (fixture: DrawFixture) => fixture.kind === 'wallArt'

/**
 * A picture let go near a wall goes flat against its face, looking away from
 * it. Anything else, and a picture out in the room, stays as it is.
 */
export function hung(state: DrawingState, fixture: DrawFixture): DrawFixture {
  if (!hangs(fixture)) return fixture
  let near: { a: Point; b: Point; thickness?: number; id: string } | null = null
  let best = REACH
  for (const { id, a: from, b: to, thickness } of state.walls) {
    const [a, b] = [state.nodes[from], state.nodes[to]]
    if (!a || !b) continue
    const away = distanceToSegment(fixture, a, b)
    if (away < best) {
      best = away
      near = { a, b, thickness, id }
    }
  }
  if (!near) return fixture

  const { a, b } = near
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  if (length === 0) return fixture
  const along = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
  const out = { x: -along.y, y: along.x }
  const half = Math.min(fixture.width, length) / 2
  const t = Math.max(half, Math.min(length - half, (fixture.x - a.x) * along.x + (fixture.y - a.y) * along.y))
  const foot = { x: a.x + along.x * t, y: a.y + along.y * t }

  const { rooms, exteriorWallIds } = findRooms(state)
  const off = (fixture.x - a.x) * out.x + (fixture.y - a.y) * out.y
  let side = Math.sign(off)
  // On the line itself, which the grid makes common: the side with a room.
  if (Math.abs(off) < 0.02) {
    const inside = { x: foot.x + out.x * 0.3, y: foot.y + out.y * 0.3 }
    side = rooms.some(({ polygon }) => pointInPolygon(inside, polygon)) ? 1 : -1
  }

  const thickness = near.thickness ?? (exteriorWallIds.has(near.id) ? EXTERIOR_WALL_THICKNESS : INTERIOR_WALL_THICKNESS)
  const gap = side * (thickness / 2 + fixture.depth / 2)
  return {
    ...fixture,
    x: foot.x + out.x * gap,
    y: foot.y + out.y * gap,
    rotation: Math.atan2(-out.x * side, out.y * side),
  }
}

/**
 * Turning a picture on a wall sends it to the wall it looks at, so it stays in
 * the room and in sight. Null for anything that turns on the spot.
 */
export function hungAcross(state: DrawingState, fixture: DrawFixture): DrawFixture | null {
  const now = hung(state, fixture)
  if (now === fixture) return null
  const look = { x: -Math.sin(now.rotation), y: Math.cos(now.rotation) }
  let far = Infinity
  for (const { a: from, b: to } of state.walls) {
    const [a, b] = [state.nodes[from], state.nodes[to]]
    if (!a || !b) continue
    const [ex, ey] = [b.x - a.x, b.y - a.y]
    const cross = look.x * ey - look.y * ex
    if (Math.abs(cross) < 1e-6) continue
    const [dx, dy] = [a.x - now.x, a.y - now.y]
    const away = (dx * ey - dy * ex) / cross
    const along = (dx * look.y - dy * look.x) / cross
    if (away > 0.3 && along >= 0 && along <= 1) far = Math.min(far, away)
  }
  // Nothing in front of it, as on the outside of the house.
  if (far === Infinity) return now
  return hung(state, { ...now, x: now.x + look.x * (far - 0.15), y: now.y + look.y * (far - 0.15) })
}
