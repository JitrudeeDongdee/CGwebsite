import type { DrawingState } from './types'
import { createInitialState } from './state'
import { findRooms } from './rooms'
import { isStair } from './stairs'

/**
 * A house is a STACK of plans, one per storey, not one plan repeated.
 *
 * Until now a second storey in the 3D view was literally the ground floor
 * drawn again a level up, because there was only ever one `DrawingState` to
 * work from — and the panel said so rather than pretending otherwise. A real
 * upper floor almost never matches the one below it (the stair lands
 * somewhere, the bathroom stacks, the rest does not), so each storey now
 * carries its own plan.
 *
 * `DrawingState` itself is UNCHANGED, deliberately. It is the shape every
 * consumer in `scene/`, `sheet/`, `scene3d/` and the lead snapshot reads, so
 * the stack sits above it: one floor is still exactly a `DrawingState`, and
 * anything that works on a single floor needs no change at all.
 */

/** Ground floor first. There is always at least one. */
export type Floors = DrawingState[]

/**
 * Two is what the 3D view offers and what customers ask for; the model is an
 * array, so raising this is the only change a third storey needs.
 */
export const MAX_FLOORS = 2

export function createInitialFloors(): Floors {
  return [createInitialState()]
}

/** Clamps a remembered index to what actually exists. */
export function floorIndex(floors: Floors, wanted: number): number {
  if (!Number.isFinite(wanted)) return 0
  return Math.min(Math.max(0, Math.trunc(wanted)), floors.length - 1)
}

/** Applies an edit to one floor, leaving the others untouched. */
export function mapFloor(floors: Floors, at: number, edit: (floor: DrawingState) => DrawingState): Floors {
  const index = floorIndex(floors, at)
  return floors.map((floor, i) => (i === index ? edit(floor) : floor))
}

/** What a new storey starts from: just the outer walls, or everything below. */
export type FloorStart = 'shell' | 'copy'

/** Interior corners leave a joint in the outer wall; two halves in line become one again. */
function joinStraightWalls(state: DrawingState): DrawingState {
  const nodes = { ...state.nodes }
  let walls = state.walls
  for (const node of Object.values(state.nodes)) {
    const [first, second, ...more] = walls.filter((w) => w.a === node.id || w.b === node.id)
    if (!first || !second || more.length > 0) continue
    if (first.thickness !== second.thickness) continue
    if (JSON.stringify(first.finish) !== JSON.stringify(second.finish)) continue
    const from = nodes[first.a === node.id ? first.b : first.a]
    const to = nodes[second.a === node.id ? second.b : second.a]
    if (!from || !to || from.id === to.id) continue
    const ax = node.x - from.x
    const ay = node.y - from.y
    const bx = to.x - node.x
    const by = to.y - node.y
    const straight =
      Math.abs(ax * by - ay * bx) < 1e-6 * Math.hypot(ax, ay) * Math.hypot(bx, by) &&
      ax * bx + ay * by > 0
    if (!straight) continue
    walls = walls
      .filter((w) => w !== second)
      .map((w) => (w === first ? { ...first, a: from.id, b: to.id } : w))
    delete nodes[node.id]
  }
  return { ...state, nodes, walls }
}

/** The outer walls alone: no rooms, openings, furniture or names. */
export function outerShell(state: DrawingState): DrawingState {
  const { exteriorWallIds } = findRooms(state)
  const walls = state.walls.filter((wall) => exteriorWallIds.has(wall.id))
  // Nothing closed yet, so there is no outside to keep.
  if (walls.length === 0) return state
  const used = new Set(walls.flatMap((wall) => [wall.a, wall.b]))
  const shell = joinStraightWalls({
    nodes: Object.fromEntries(Object.entries(state.nodes).filter(([id]) => used.has(id))),
    walls,
    openings: [],
    fixtures: [],
    roomLabels: [],
  })
  return {
    ...shell,
    // The structural columns at the corners that are left.
    fixtures: state.fixtures.filter((f) => f.nodeId && shell.nodes[f.nodeId]),
  }
}

/**
 * Adds a storey above `copyFrom`, from its outer walls or as a full copy,
 * rather than as an empty sheet.
 *
 * Almost every two-storey house starts from the footprint below — the outer
 * walls line up because they carry the load — so a blank floor is a redraw. A
 * full copy looks identical to the floor below, though, so the shell is what
 * the menu offers first. Either way it is deep: the two floors
 * must not share node or wall objects, or dragging a corner upstairs would
 * move the one below it.
 */
export function addFloor(floors: Floors, copyFrom: number, start: FloorStart): Floors {
  if (floors.length >= MAX_FLOORS) return floors
  const source = floors[floorIndex(floors, copyFrom)]
  const base = start === 'shell' ? outerShell(source) : source
  // The stairs below come up through this floor; a second set would lead nowhere.
  const fixtures = base.fixtures.filter((f) => !isStair(f.kind))
  return [...floors, structuredClone({ ...base, fixtures })]
}

/** Removes a storey. The ground floor cannot be removed — a house has one. */
export function removeFloor(floors: Floors, at: number): Floors {
  if (floors.length <= 1) return floors
  const index = floorIndex(floors, at)
  if (index === 0) return floors
  return floors.filter((_, i) => i !== index)
}
