import type { DrawingState, DrawOpening, DrawWall, WallFinish } from './types'
import { outlineOf } from './crossRoof'
import { distance } from './geometry'
import { resolveOpening } from './openings'
import { repainted, syncStructuralColumns } from './state'
import { middleOfPlan, outwardOf } from './building3d'

/** Changing what is already built, as the 3D view does it. */

/** A wall never gets shorter than this by moving the one beside it. */
const SHORTEST = 0.3

function heading(state: DrawingState, wall: DrawWall) {
  const a = state.nodes[wall.a]
  const b = state.nodes[wall.b]
  if (!a || !b) return null
  const length = distance(a, b)
  if (length === 0) return null
  return { a, b, length, x: (b.x - a.x) / length, y: (b.y - a.y) / length }
}

/**
 * Every wall carrying on in a straight line from this one. A wall is cut
 * wherever another meets it, but to whoever is looking it is one wall, and
 * moving a single piece of it would leave its neighbours slanting.
 */
export function wallRun(
  state: DrawingState,
  wallId: string,
  among: (wall: DrawWall) => boolean = () => true,
): string[] {
  const first = state.walls.find((wall) => wall.id === wallId)
  const line = first && heading(state, first)
  if (!first || !line) return []

  const run = new Set([wallId])
  const ends = [first.a, first.b]
  while (ends.length > 0) {
    const end = ends.pop()
    for (const wall of state.walls) {
      if (run.has(wall.id) || (wall.a !== end && wall.b !== end) || !among(wall)) continue
      const next = heading(state, wall)
      if (!next || Math.abs(next.x * line.y - next.y * line.x) > 1e-3) continue
      run.add(wall.id)
      ends.push(wall.a === end ? wall.b : wall.a)
    }
  }
  return [...run]
}

/** The way a wall moves: square to itself. */
export function wallNormal(state: DrawingState, wallId: string): { x: number; y: number } | null {
  const wall = state.walls.find((one) => one.id === wallId)
  const line = wall && heading(state, wall)
  return line ? { x: -line.y, y: line.x } : null
}

function span(opening: DrawOpening, length: number) {
  const { offset, width } = resolveOpening(opening, length)
  return { from: offset - width / 2, to: offset + width / 2 }
}

/**
 * Moves a straight run of walls sideways by `metres`. The walls that meet it
 * stretch or shrink, and their doors and windows stay where they are. Null
 * when one of them would have no room left for itself or its openings.
 */
export function slideWall(state: DrawingState, wallId: string, metres: number): DrawingState | null {
  const normal = wallNormal(state, wallId)
  if (!normal) return null

  const run = new Set(wallRun(state, wallId))
  const moved = new Set(state.walls.flatMap((wall) => (run.has(wall.id) ? [wall.a, wall.b] : [])))
  const nodes = { ...state.nodes }
  for (const id of moved) {
    const node = nodes[id]
    if (node) nodes[id] = { ...node, x: node.x + normal.x * metres, y: node.y + normal.y * metres }
  }

  const next = { ...state, nodes }
  const shift = new Map<string, number>()
  for (const wall of state.walls) {
    if (run.has(wall.id) || (!moved.has(wall.a) && !moved.has(wall.b))) continue
    const before = heading(state, wall)
    if (!before) continue
    const after = heading(next, wall)
    if (!after || after.length < SHORTEST || before.x * after.x + before.y * after.y <= 0) return null
    // Openings are measured from the `a` end, which may be the end that moved.
    const by = moved.has(wall.a) && !moved.has(wall.b) ? after.length - before.length : 0
    if (by) shift.set(wall.id, by)
    for (const opening of state.openings) {
      if (opening.wallId !== wall.id || opening.fullWall) continue
      const { from, to } = span({ ...opening, offset: opening.offset + by }, after.length)
      if (from < -1e-6 || to > after.length + 1e-6) return null
    }
  }

  return syncStructuralColumns({
    ...next,
    openings: state.openings.map((opening) => {
      const by = shift.get(opening.wallId)
      return by ? { ...opening, offset: opening.offset + by } : opening
    }),
  })
}

/**
 * The nearest place to `offset` where an opening fits on the wall without
 * running into another. Null when there is none.
 */
export function freeOffset(
  state: DrawingState,
  wallId: string,
  offset: number,
  opening: { width: number; fullWall?: boolean },
  /** The opening being moved, which is not in its own way. */
  self?: string,
): number | null {
  const wall = state.walls.find((one) => one.id === wallId)
  const line = wall && heading(state, wall)
  if (!line) return null
  const others = state.openings
    .filter((one) => one.wallId === wallId && one.id !== self)
    .map((one) => span(one, line.length))
  if (opening.fullWall) return others.length === 0 && line.length > opening.width ? line.length / 2 : null

  const half = opening.width / 2
  if (line.length <= opening.width) return null
  const within = (at: number) => Math.min(Math.max(at, half), line.length - half)
  const fits = (at: number) => others.every(({ from, to }) => at + half <= from + 1e-6 || at - half >= to - 1e-6)
  const places = [offset, ...others.flatMap(({ from, to }) => [from - half, to + half])].map(within).filter(fits)
  if (places.length === 0) return null
  return places.reduce((best, at) => (Math.abs(at - offset) < Math.abs(best - offset) ? at : best))
}

/** Slides a door or window along its wall. Null when there is no room. */
export function slideOpening(state: DrawingState, openingId: string, metres: number): DrawingState | null {
  const opening = state.openings.find((one) => one.id === openingId)
  if (!opening || opening.fullWall) return null
  const offset = freeOffset(state, opening.wallId, opening.offset + metres, opening, openingId)
  if (offset === null) return null
  return { ...state, openings: state.openings.map((one) => (one.id === openingId ? { ...one, offset } : one)) }
}

/** Paints several walls at once, leaving whatever the patch does not name. */
export function paintWalls(state: DrawingState, ids: readonly string[], patch: WallFinish): DrawingState {
  const wanted = new Set(ids)
  return {
    ...state,
    walls: state.walls.map((wall) =>
      wanted.has(wall.id) ? { ...wall, finish: repainted(wall.finish, patch) } : wall,
    ),
  }
}

/** Takes one side of every wall back to the house's own finish. */
export function clearFace(
  state: DrawingState,
  exterior: ReadonlySet<string>,
  face: 'outside' | 'inside',
): DrawingState {
  return {
    ...state,
    walls: state.walls.map((wall) => {
      if (!wall.finish) return wall
      const shell = exterior.has(wall.id)
      const { finish, ...bare } = wall
      if (face === 'outside') return shell && finish.insideColor ? { ...bare, finish: { insideColor: finish.insideColor } } : shell ? bare : wall
      if (!shell) return bare
      const { insideColor: _dropped, ...rest } = finish
      return Object.keys(rest).length > 0 ? { ...bare, finish: rest } : bare
    }),
  }
}

/** Each wall of a room with the side of it that is in the room. */
function roomSides(state: DrawingState, corners: readonly string[], exterior: ReadonlySet<string>) {
  const centre = middleOfPlan(state)
  const outline = outlineOf(state, exterior)
  return corners.flatMap((from, i) => {
    const to = corners[(i + 1) % corners.length]
    const wall = state.walls.find((w) => (w.a === from && w.b === to) || (w.a === to && w.b === from))
    const a = state.nodes[from]
    const b = state.nodes[to]
    if (!wall || !a || !b) return []
    // Rooms are traced with their floor on the left.
    const out = outwardOf(centre, a, b, outline)
    const face: 'outside' | 'inside' = -(b.y - a.y) * out.x + (b.x - a.x) * out.z > 0 ? 'outside' : 'inside'
    return [{ id: wall.id, face }]
  })
}

/** Paints the walls of one room, on that room's side only. */
export function paintRoom(
  state: DrawingState,
  corners: readonly string[],
  exterior: ReadonlySet<string>,
  color: string,
  /** What an unpainted wall between rooms shows. */
  plain: string,
): DrawingState {
  const walls = new Map(state.walls.map((wall) => [wall.id, wall]))
  for (const { id, face } of roomSides(state, corners, exterior)) {
    const wall = walls.get(id)
    if (!wall) continue
    const now = wall.finish
    const patch: WallFinish = exterior.has(id)
      ? { insideColor: color }
      : face === 'outside'
        ? { color, material: 'paint' }
        : // The next room's side keeps the colour it shows now.
          { insideColor: color, color: now?.color ?? now?.insideColor ?? plain, material: now?.material ?? 'paint' }
    walls.set(id, { ...wall, finish: { ...now, ...patch } })
  }
  return { ...state, walls: state.walls.map((wall) => walls.get(wall.id) ?? wall) }
}

/** The one colour a room's walls show, or null when they differ. */
export function roomColour(
  state: DrawingState,
  corners: readonly string[],
  exterior: ReadonlySet<string>,
  plain: string,
): string | null {
  const shown = roomSides(state, corners, exterior).map(({ id, face }) => {
    const finish = state.walls.find((wall) => wall.id === id)?.finish
    const inner = finish?.insideColor ?? plain
    return (!exterior.has(id) && face === 'outside' ? (finish?.color ?? inner) : inner).toLowerCase()
  })
  return shown.length > 0 && shown.every((one) => one === shown[0]) ? shown[0] : null
}
