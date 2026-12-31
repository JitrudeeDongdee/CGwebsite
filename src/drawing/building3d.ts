import type { Flight } from './raised'
import type { DoorLeaf, DrawingState, OpeningKind, Point, WallFinish } from './types'
import { hipParts } from './hipRoof'
import { notchOf, outlineOf, type Notch } from './crossRoof'
import { distance, distanceToSegment } from './geometry'
import { pointInPolygon } from './rooms'
import { resolveOpening } from './openings'
import { KNEE_HEIGHT, gableRise, ridgeRunsAlongX, type RoofPitch, type RoofShape } from './roof'
import { TRIM_SURFACE } from './materials'
import { EXTERIOR_WALL_THICKNESS, INTERIOR_WALL_THICKNESS } from './wallOutline'

/** Storey and opening heights in metres, typical for a house built here. */
export const WALL_HEIGHT = 2.7
/** Floor structure between two storeys — and the band that shows outside. */
export const SLAB_THICKNESS = 0.25
/** Floor to floor. */
/** How far the raised half of a stepped flat roof stands above the wall top. */
export const PARAPET_HEIGHT = 0.6
export const LEVEL_HEIGHT = WALL_HEIGHT + SLAB_THICKNESS
export const DOOR_HEIGHT = 2.0
/** Top of the band along the foot of a two-colour wall. */
export const DADO_HEIGHT = 1.4
export const WINDOW_SILL = 0.9
export const WINDOW_HEIGHT = 1.2
/** Plinth at the foot of the exterior walls: the edge of the floor slab. */
export const PLINTH_HEIGHT = 0.3
/** How much thicker it is than the wall on it. */
export const PLINTH_PROUD = 0.1

/** A box of wall, positioned in world space. */
export interface WallBox {
  id: string
  /** The wall it is part of, and the storey: only on pieces of a wall. */
  wallId?: string
  level?: number
  /** Centre of the box. `y` is height above the ground. */
  x: number
  y: number
  z: number
  length: number
  height: number
  thickness: number
  /** Rotation about the vertical axis. */
  angle: number
  /**
   * Unit vector pointing OUT of the building, in plan. What a cutaway needs
   * to know: a wall whose outward face is turned towards the camera is the
   * one standing between the camera and the room.
   */
  outward?: { x: number; z: number }
  /** Interior walls stay up in a cutaway; only the shell is taken away. */
  exterior?: boolean
  /** This wall's own finish, if it was painted; otherwise the house default. */
  finish?: WallFinish
}

/**
 * A hole in a wall, with everything needed to build a real window or door
 * into it — frame, glazing, leaf. The scene composes those; the geometry
 * here only says where the hole is and how deep the wall around it is.
 */
export interface OpeningUnit {
  id: string
  /** The opening and wall in the plan, and the storey. */
  openingId: string
  wallId: string
  level: number
  /** Wall to wall, so there is nowhere to move it. */
  fullWall?: boolean
  kind: OpeningKind
  /** Centre of the hole. */
  x: number
  y: number
  z: number
  angle: number
  width: number
  height: number
  wallThickness: number
  /** A door built as two glazed panes on a track rather than a solid leaf. */
  sliding?: boolean
  garage?: boolean
  /** Runs on up into the gable, past `height`. */
  raked?: boolean
  /** In the end wall of a loft, which is gable from just above the floor. */
  loft?: boolean
  timber?: boolean
  double?: boolean
  glazed?: boolean
  frosted?: boolean
  leaf?: DoorLeaf
  outward?: { x: number; z: number }
  exterior?: boolean
}

export interface Bounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export interface Building3D {
  /** Solid masonry: full-height stretches, plus sills and headers. */
  walls: WallBox[]
  /** Window and door units filling the holes. */
  openings: OpeningUnit[]
  /** Plinth and the floor band between storeys — painted trim, not masonry. */
  trim: WallBox[]
  /** Free-standing columns the customer placed, e.g. carport posts. */
  columns: WallBox[]
  /** Footprint of every storey's exterior walls — the ground and the camera. */
  bounds: Bounds | null
  /** The TOP storey's footprint, which is what the roof actually sits on. */
  roofBounds: Bounds | null
  /** Each storey's own footprint; null where it has no shell. */
  footprints: (Bounds | null)[]
  /** Each storey's outer walls as a loop; null where they are not one. */
  outlines: (Point[] | null)[]
  /** The corner the top storey is missing, if it is an L. */
  notch: Notch | null
  /** What the top storey is made of, if it is not a box. */
  parts: Bounds[] | null
  /** Top of the topmost wall — where the roof sits. */
  eaves: number
  /** The top storey is inside the roof. */
  loft: boolean
}

/** One storey: its own plan, and which of its walls are the shell. */
export interface FloorPlan {
  state: DrawingState
  exteriorWallIds: ReadonlySet<string>
  /**
   * The enclosed rooms of this storey. Carried rather than recomputed in the
   * scene: the hook already has them, and the soffit needs to know which
   * part of the footprint is NOT a room.
   */
  rooms?: { polygon: { x: number; y: number }[] }[]
}

/** The middle a storey's walls are said to face away from. */
export function middleOfPlan({ nodes }: DrawingState): { x: number; z: number } {
  const all = Object.values(nodes)
  if (all.length === 0) return { x: 0, z: 0 }
  return {
    x: all.reduce((sum, n) => sum + n.x, 0) / all.length,
    z: all.reduce((sum, n) => sum + n.y, 0) / all.length,
  }
}

/** The side of a wall that counts as its outside, also for one between rooms. */
export function outwardOf(
  centre: { x: number; z: number },
  a: Point,
  b: Point,
  /** The storey's outer walls. In the bend of an L or a U, away from the middle is indoors. */
  outline?: Point[] | null,
): { x: number; z: number } {
  const length = distance(a, b) || 1
  const dirX = (b.x - a.x) / length
  const dirZ = (b.y - a.y) / length
  const away = ((a.x + b.x) / 2 - centre.x) * dirZ - ((a.y + b.y) / 2 - centre.z) * dirX
  let sign = away >= 0 ? 1 : -1
  if (outline) {
    const inside = (side: number) =>
      pointInPolygon({ x: (a.x + b.x) / 2 + dirZ * side * 0.15, y: (a.y + b.y) / 2 - dirX * side * 0.15 }, outline)
    if (inside(sign) && !inside(-sign)) sign = -sign
  }
  return { x: dirZ * sign, z: -dirX * sign }
}

interface Span {
  from: number
  to: number
  bottom: number
  top: number
}

/** Metres of room under the slope at a point of a storey that is inside the roof. */
export function loftHeadroom(floor: FloorPlan, pitch: RoofPitch): (p: { x: number; y: number }) => number {
  const shell = shellOf(floor.state, floor.exteriorWallIds)
  return ({ x, y }) => (shell ? KNEE_HEIGHT + gableRise(shell, pitch, x, y) : WALL_HEIGHT)
}

/**
 * Turns the 2D plan into the boxes a 3D view needs.
 *
 * Openings are cut by *splitting* each wall along its length rather than by
 * boolean subtraction: the stretches between openings run full height, and
 * each opening contributes a header above it (and a sill below, for a
 * window). That gives real holes with no CSG dependency, and every piece
 * stays an axis-aligned box.
 *
 * A second storey repeats the same walls and openings one floor up. There is
 * only one plan to work from, so an upper floor can only be the same plan —
 * the UI says so rather than pretending otherwise.
 */
export function buildBuilding3D(
  floors: FloorPlan[],
  roof?: { shape: RoofShape; pitch: RoofPitch },
): Building3D {
  const storeys = Math.max(1, floors.length)
  const walls: WallBox[] = []
  const openings: OpeningUnit[] = []
  const trim: WallBox[] = []
  const columns: WallBox[] = []
  const loft = roof?.shape === 'loft' && storeys > 1
  const eaves = (storeys - 1) * LEVEL_HEIGHT + (loft ? KNEE_HEIGHT : WALL_HEIGHT)
  const footprints: (Bounds | null)[] = []
  const outlines = floors.map(({ state, exteriorWallIds }) => outlineOf(state, exteriorWallIds))

  for (let level = 0; level < storeys; level++) {
    const { state, exteriorWallIds } = floors[level]
    const base = level * LEVEL_HEIGHT
    const storeyTop = base + WALL_HEIGHT
    const inRoof = loft && level === storeys - 1 ? shellOf(state, exteriorWallIds) : null
    /** Room under the slope at a point, above this storey's floor. */
    const headroom = (x: number, z: number) => KNEE_HEIGHT + gableRise(inRoof!, roof!.pitch, x, z)

    // Which way is "out" is decided against the middle of THIS storey: an
    // upper floor can be set back or shaped differently, so the ground
    // floor's centre would face some of its walls the wrong way.
    const nodeList = Object.values(state.nodes)
    const centre = middleOfPlan(state)

    for (const wall of state.walls) {
      const a = state.nodes[wall.a]
      const b = state.nodes[wall.b]
      if (!a || !b) continue

      const length = distance(a, b)
      if (length === 0) continue

      const angle = Math.atan2(b.y - a.y, b.x - a.x)
      const exterior = exteriorWallIds.has(wall.id)
      const thickness =
        wall.thickness ?? (exterior ? EXTERIOR_WALL_THICKNESS : INTERIOR_WALL_THICKNESS)

      const dirX = (b.x - a.x) / length
      const dirZ = (b.y - a.y) / length
      const midX = (a.x + b.x) / 2
      const midZ = (a.y + b.y) / 2

      // Perpendicular to the wall, flipped to point away from the centre.
      const outward = outwardOf(centre, a, b, outlines[level])

      // In a loft the outer walls stop at the foot of the roof, and the roof
      // brings its own gables; a wall between rooms goes up to the slope.
      const top = !inRoof
        ? storeyTop
        : exterior
          ? base + KNEE_HEIGHT
          : base + Math.min(WALL_HEIGHT, headroom(a.x, a.y), headroom(b.x, b.y))
      const isGableEnd = inRoof !== null && exterior && Math.abs(ridgeRunsAlongX(inRoof) ? dirZ : dirX) > 0.99

      /** Places a span of this wall as a box in world space. */
      const boxFor = (id: string, span: Span): WallBox | null => {
        const spanLength = span.to - span.from
        const spanHeight = span.top - span.bottom
        if (spanLength <= 1e-6 || spanHeight <= 1e-6) return null

        const centreAlong = (span.from + span.to) / 2
        return {
          id,
          wallId: wall.id,
          level,
          x: a.x + dirX * centreAlong,
          y: (span.bottom + span.top) / 2,
          z: a.y + dirZ * centreAlong,
          length: spanLength,
          height: spanHeight,
          thickness,
          angle,
          outward,
          exterior,
          finish: wall.finish,
        }
      }

      const wallOpenings = state.openings
        // Nothing fits in the low wall under the foot of the roof.
        .filter((opening) => opening.wallId === wall.id && (!inRoof || !exterior || isGableEnd))
        .map((opening) => {
          // A wall-to-wall bay is resolved against THIS wall, so stretching
          // the wall widens the glass instead of leaving a blank stripe.
          const { offset, width } = resolveOpening(opening, length)
          return {
            ...opening,
            width,
            start: Math.max(0, offset - width / 2),
            end: Math.min(length, offset + width / 2),
          }
        })
        .sort((one, two) => one.start - two.start)

      const push = (id: string, span: Span) => {
        const lower = exterior ? wall.finish?.lowerColor : undefined
        const dado = lower ? Math.min(span.top, Math.max(span.bottom, base + DADO_HEIGHT)) : span.bottom
        const foot = lower ? boxFor(`${id}-foot-L${level}`, { ...span, top: dado }) : null
        if (foot) walls.push({ ...foot, finish: { ...wall.finish, color: lower } })
        const box = boxFor(`${id}-L${level}`, { ...span, bottom: dado })
        if (box) walls.push(box)
      }

      let cursor = 0

      for (const opening of wallOpenings) {
        if (opening.start > cursor) {
          push(`${wall.id}-solid-${cursor}`, {
            from: cursor,
            to: opening.start,
            bottom: base,
            top,
          })
        }

        // A full-height window is glazed from the floor to the door head,
        // which is what keeps a run of them lining up with the doors beside
        // them in an elevation.
        const wantedSill = opening.sill ?? (opening.tall ? 0 : WINDOW_SILL)
        const sill = isGableEnd && opening.raked ? Math.min(wantedSill, KNEE_HEIGHT / 2) : wantedSill
        const doorTop = Math.min(opening.height ?? DOOR_HEIGHT, WALL_HEIGHT - 0.05)
        const glazedTop = opening.raked
          ? inRoof ? KNEE_HEIGHT : WALL_HEIGHT
          : opening.tall || opening.sill !== undefined
            ? Math.max(doorTop, sill + 0.3)
            : WINDOW_SILL + WINDOW_HEIGHT
        const head = base + (opening.kind === 'door' ? doorTop : glazedTop)

        // Header over the hole.
        push(`${wall.id}-head-${opening.id}`, {
          from: opening.start,
          to: opening.end,
          bottom: head,
          top,
        })

        // Wall under a window; a door goes to the floor. On an upper storey a
        // door opens onto a balcony, so it keeps its full height.
        if (opening.kind === 'window' && sill > 0) {
          push(`${wall.id}-sill-${opening.id}`, {
            from: opening.start,
            to: opening.end,
            bottom: base,
            top: Math.min(top, base + sill),
          })
        }

        const holeSpan: Span =
          opening.kind === 'door'
            ? { from: opening.start, to: opening.end, bottom: base, top: head }
            : {
                from: opening.start,
                to: opening.end,
                bottom: base + sill,
                top: base + glazedTop,
              }

        // A punched hole carries no unit at all — that is what makes it a
        // hole rather than a window with invisible glass.
        const hole = opening.open ? null : boxFor(`${wall.id}-unit-${opening.id}-L${level}`, holeSpan)
        if (hole) {
          openings.push({
            id: hole.id,
            openingId: opening.id,
            wallId: wall.id,
            level,
            fullWall: opening.fullWall,
            kind: opening.kind,
            sliding: opening.sliding,
            garage: opening.garage,
            raked: opening.raked,
            loft: isGableEnd || undefined,
            timber: opening.timber,
            double: opening.double,
            glazed: opening.glazed,
            frosted: opening.frosted,
            leaf: opening.leaf,
            x: hole.x,
            y: hole.y,
            z: hole.z,
            angle,
            width: hole.length,
            height: hole.height,
            wallThickness: thickness,
            outward,
            exterior,
          })
        }

        cursor = Math.max(cursor, opening.end)
      }

      if (cursor < length) {
        push(`${wall.id}-solid-end`, { from: cursor, to: length, bottom: base, top })
      }

      // A wall standing out past the storey below has no band under it.
      if (exterior && level > 0) {
        const under = floors[level - 1].state
        const mid = { x: midX, y: midZ }
        const carried = under.walls.some((w) => {
          const from = under.nodes[w.a]
          const to = under.nodes[w.b]
          return from && to && distanceToSegment(mid, from, to) < 0.05
        })
        if (!carried) {
          trim.push({
            id: `${wall.id}-under-L${level}`,
            x: midX,
            y: base - SLAB_THICKNESS / 2,
            z: midZ,
            length,
            height: SLAB_THICKNESS,
            thickness: thickness + 0.08,
            angle,
            outward,
            exterior,
          })
        }
      }

      // The floor band above this wall both fills the structural gap and is
      // what makes a two-storey house read as two storeys. It is drawn from
      // the wall BELOW, so a set-back upper floor still shows its slab edge.
      if (level < storeys - 1) {
        // Under a loft the cladding runs on up past it instead.
        const clad = loft && exterior && level === storeys - 2
        ;(clad ? walls : trim).push({
          id: `${wall.id}-band-L${level}`,
          x: midX,
          y: storeyTop + SLAB_THICKNESS / 2,
          z: midZ,
          length,
          height: SLAB_THICKNESS,
          thickness: thickness + (exterior && !clad ? 0.08 : 0),
          angle,
          outward,
          exterior,
          finish: wall.finish,
        })
      }

      // Edge of the ground slab, standing slightly proud of the wall above.
      if (exterior && level === 0) {
        trim.push({
          id: `${wall.id}-plinth`,
          x: midX,
          y: PLINTH_HEIGHT / 2,
          z: midZ,
          length,
          height: PLINTH_HEIGHT,
          thickness: thickness + PLINTH_PROUD,
          angle,
          // The plinth stays: it is the floor edge, not the wall, and keeping
          // it draws the outline of the room the wall was taken from.
          exterior: false,
        })
      }
    }

    // Walls stop at the corner on their centrelines, which leaves a notch the
    // thickness of a wall out of every outside corner. A post fills it.
    for (const node of nodeList) {
      const meeting = state.walls.filter(
        (w) => exteriorWallIds.has(w.id) && (w.a === node.id || w.b === node.id),
      )
      const away = meeting.flatMap((w) => {
        const other = state.nodes[w.a === node.id ? w.b : w.a]
        const run = other ? distance(node, other) : 0
        return run > 0 ? [{ x: (node.x - other.x) / run, z: (node.y - other.y) / run }] : []
      })
      if (away.length === 0) continue
      const x = away.reduce((sum, d) => sum + d.x, 0)
      const z = away.reduce((sum, d) => sum + d.z, 0)
      const reach = Math.hypot(x, z)
      // Walls running straight through leave no notch.
      if (reach < 0.1) continue
      // Up past the floor band where that is cladding too.
      const cornerHeight = inRoof ? KNEE_HEIGHT : loft && level === storeys - 2 ? LEVEL_HEIGHT : WALL_HEIGHT
      const side = (meeting[0].thickness ?? EXTERIOR_WALL_THICKNESS) - 0.004
      const finish = meeting[0].finish
      const dado = finish?.lowerColor ? Math.min(DADO_HEIGHT, cornerHeight) : 0
      const post = (id: string, from: number, to: number, finish?: WallFinish) => to > from && walls.push({
        id: `corner-${node.id}-${id}L${level}`,
        x: node.x,
        y: base + (from + to) / 2,
        z: node.y,
        length: side,
        height: to - from,
        thickness: side,
        angle: Math.atan2(away[0].z, away[0].x),
        outward: { x: x / reach, z: z / reach },
        exterior: true,
        finish,
      })
      if (dado > 0) {
        // The plinth stops short of the corner too, and it is not painted.
        const plinth = level === 0 ? PLINTH_HEIGHT : 0
        post('plinth-', 0, plinth, { material: 'paint', color: TRIM_SURFACE.color })
        post('foot-', plinth, dado, { ...finish, color: finish?.lowerColor })
      }
      post('', dado, cornerHeight, finish)
    }

    // Columns the customer placed themselves stand free — a carport post, a
    // porch post — and stand on the storey they were drawn on. The ones
    // synced to wall junctions are buried inside the wall they belong to, so
    // drawing them would only cost z-fighting.
    for (const fixture of state.fixtures) {
      if (fixture.kind !== 'column' || fixture.nodeId) continue
      columns.push({
        id: `column-${fixture.id}-L${level}`,
        x: fixture.x,
        y: base + WALL_HEIGHT / 2,
        z: fixture.y,
        length: Math.max(0.05, fixture.width),
        height: WALL_HEIGHT,
        thickness: Math.max(0.05, fixture.depth),
        angle: fixture.rotation,
      })
    }

    // The roof spans the shell, so only exterior corners define the extent.
    const exteriorNodeIds = new Set<string>()
    for (const wall of state.walls) {
      if (!exteriorWallIds.has(wall.id)) continue
      exteriorNodeIds.add(wall.a)
      exteriorNodeIds.add(wall.b)
    }

    const corners = [...exteriorNodeIds]
      .map((id) => state.nodes[id])
      .filter((node): node is NonNullable<typeof node> => node !== undefined)

    if (corners.length > 0) {
      footprints.push({
        minX: Math.min(...corners.map((n) => n.x)),
        maxX: Math.max(...corners.map((n) => n.x)),
        minZ: Math.min(...corners.map((n) => n.y)),
        maxZ: Math.max(...corners.map((n) => n.y)),
      })
    } else {
      // A storey with no shell contributes nothing to either extent, but the
      // slot has to be kept so `roofBounds` still means "the top storey".
      footprints.push(null)
    }
  }

  const real = footprints.filter((one): one is Bounds => one !== null)
  const bounds =
    real.length > 0
      ? {
          minX: Math.min(...real.map((one) => one.minX)),
          maxX: Math.max(...real.map((one) => one.maxX)),
          minZ: Math.min(...real.map((one) => one.minZ)),
          maxZ: Math.max(...real.map((one) => one.maxZ)),
        }
      : null

  // The roof rests on the topmost storey that HAS a shell. A blank top floor
  // would otherwise take the roof off the house entirely.
  const roofBounds = [...footprints].reverse().find((one) => one !== null) ?? null

  const top = footprints.length - 1
  const notch =
    roofBounds && footprints[top] === roofBounds
      ? notchOf(floors[top].state, floors[top].exteriorWallIds, roofBounds)
      : null

  const parts =
    roofBounds && footprints[top] === roofBounds ? hipParts(outlines[top], floors[top].state.fixtures, outlines[top - 1]) : null

  return { walls, openings, trim, columns, bounds, roofBounds, footprints, outlines, notch, parts, eaves, loft }
}

/** Whether the top storey fits inside a roof: one open room, a plain rectangle, over another floor. */
export function takesLoft(floors: FloorPlan[]): boolean {
  const top = floors[floors.length - 1]
  if (floors.length < 2 || !top.state.walls.every((wall) => top.exteriorWallIds.has(wall.id))) return false
  const shell = shellOf(top.state, top.exteriorWallIds)
  const half = EXTERIOR_WALL_THICKNESS / 2
  return (
    shell !== null &&
    Object.values(top.state.nodes).every(
      ({ x, y }) =>
        Math.min(x - half - shell.minX, shell.maxX - half - x) < 0.01 || Math.min(y - half - shell.minZ, shell.maxZ - half - y) < 0.01,
    )
  )
}

/** The extent of a storey's outer walls, to their outer faces. */
function shellOf(state: DrawingState, exteriorWallIds: ReadonlySet<string>): Bounds | null {
  const ends = state.walls
    .filter((wall) => exteriorWallIds.has(wall.id))
    .flatMap((wall) => [state.nodes[wall.a], state.nodes[wall.b]])
    .filter((node) => node !== undefined)
  if (ends.length === 0) return null
  const half = EXTERIOR_WALL_THICKNESS / 2
  return {
    minX: Math.min(...ends.map((n) => n.x)) - half,
    maxX: Math.max(...ends.map((n) => n.x)) + half,
    minZ: Math.min(...ends.map((n) => n.y)) - half,
    maxZ: Math.max(...ends.map((n) => n.y)) + half,
  }
}

/**
 * A brick path from each exterior door out across the yard, as the render
 * has to its steps.
 *
 * A pure function returning BOXES rather than a component: the caller draws
 * them with the same tiled-surface renderer everything else uses, so the
 * herringbone keeps its real size instead of being stretched to fit, and
 * this file needs no knowledge of the texture cache.
 *
 * Built from the DOORS, like the steps are, so a path always starts where
 * you actually walk in and points the way the door faces. It begins past the
 * flight rather than under it: a path running beneath a stair reads as a
 * mistake.
 */
export function entryPathBoxes(units: OpeningUnit[], raise: number, taken: Bounds[] = [], flights: Flight[] = []): WallBox[] {
  const exterior = entryDoors(units)
  // ONE path, to the widest exterior door — the main entrance. Every door
  // gets steps, because you have to get down from each of them, but a brick
  // path radiating from all four doors of a 12 m cabin is clutter, and the
  // reference render lays exactly one across its gravel.
  const main = exterior.reduce<OpeningUnit | null>(
    (best, door) => (best === null || door.width > best.width ? door : best),
    null,
  )
  const doors = main ? [main] : []
  // Clear of the flight, which is one tread per ~170 mm of rise.
  const steps = Math.max(1, Math.round(raise / 0.17)) * 0.3
  const RUN = 3.2

  return doors.flatMap((door) => {
    const flight = flights.find((one) => one.doors.includes(door.id))
    const { x, z } = flight ?? door
    const out = flight?.out ?? door.outward!
    // The garden already has something laid there.
    const [px, pz] = [x + out.x * (steps + 0.6), z + out.z * (steps + 0.6)]
    if (taken.some((r) => px > r.minX && px < r.maxX && pz > r.minZ && pz < r.maxZ)) return []
    const away = steps + 0.1 + RUN / 2
    return [{
      id: `path-${door.id}`,
      x: x + out.x * away,
      y: 0.012,
      z: z + out.z * away,
      // A whole glazed wall still wants a path, not a forecourt.
      length: door.width > 4 ? 1.8 : Math.max(1.1, door.width + 0.6),
      height: 0.024,
      thickness: RUN,
      angle: flight?.angle ?? door.angle,
    }]
  })
}

/** Doors you walk in by: not a garage's, and not one onto a balcony upstairs. */
export function entryDoors(units: OpeningUnit[]): OpeningUnit[] {
  return units.filter(
    (unit) =>
      unit.kind === 'door' &&
      unit.exterior &&
      unit.outward &&
      !unit.garage &&
      unit.y < LEVEL_HEIGHT,
  )
}

/** Paving from each garage door out towards the street. */
export function drivewayBoxes(units: OpeningUnit[]): WallBox[] {
  const RUN = 6
  return units
    .filter((unit) => unit.garage && unit.exterior && unit.outward && unit.y < LEVEL_HEIGHT)
    .map((door) => ({
      id: `drive-${door.id}`,
      x: door.x + door.outward!.x * (RUN / 2 + 0.1),
      y: 0.02,
      z: door.z + door.outward!.z * (RUN / 2 + 0.1),
      length: door.width + 0.6,
      height: 0.04,
      thickness: RUN,
      angle: door.angle,
    }))
}

/**
 * The flat roof of a house with a framed balcony: the part behind the frame
 * rises to meet it, and the rest is a lower canopy running past the walls.
 *
 * Derived from the balcony, never stored, so moving it moves the step. Null
 * when the top storey has no framed balcony, or only one at an odd angle.
 */
export function steppedRoof(
  top: DrawingState | undefined,
  bounds: Bounds | null,
  eaves: number,
  overhang: number,
): { raised: WallBox[]; canopies: WallBox[]; capped: string[]; deck: number } | null {
  if (!top || !bounds) return null
  const frames = top.fixtures.filter((f) => f.kind === 'balconyFrame')
  const quarter = (f: { rotation: number }) => Math.round(f.rotation / (Math.PI / 2))
  const square = frames.filter((f) => Math.abs(f.rotation - (quarter(f) * Math.PI) / 2) < 0.01)
  if (square.length === 0) return null
  const alongX = quarter(square[0]) % 2 === 0

  // Out to the faces of the walls, not their centrelines.
  const half = EXTERIOR_WALL_THICKNESS / 2
  const lo = (alongX ? bounds.minX : bounds.minZ) - half
  const hi = (alongX ? bounds.maxX : bounds.maxZ) + half
  const back = (alongX ? bounds.minZ : bounds.minX) - half
  const front = (alongX ? bounds.maxZ : bounds.maxX) + half

  const box = (id: string, a: number, b: number, c: number, d: number, y0: number, y1: number) => ({
    id,
    x: alongX ? (a + b) / 2 : (c + d) / 2,
    y: (y0 + y1) / 2,
    z: alongX ? (c + d) / 2 : (a + b) / 2,
    length: alongX ? b - a : d - c,
    height: y1 - y0,
    thickness: alongX ? d - c : b - a,
    angle: 0,
  })

  const spans = square
    .filter((f) => (quarter(f) % 2 === 0) === alongX)
    .map((f) => {
      const at = alongX ? f.x : f.y
      const a = at - f.width / 2
      const b = at + f.width / 2
      // Which of the two sides the frame stands out from, and how far.
      const turn = ((quarter(f) % 4) + 4) % 4
      const ahead = turn === 0 || turn === 3
      const depth = alongX ? f.y : f.x
      const edge = depth + (ahead ? -1 : 1) * (f.depth / 2)
      const joined =
        a > lo - 0.05 && b < hi + 0.05 && Math.abs(edge - (ahead ? front : back)) < 0.15
      return {
        id: f.id,
        a: Math.max(lo, a),
        b: Math.min(hi, b),
        back: joined && !ahead ? depth - f.depth / 2 : back,
        front: joined && ahead ? depth + f.depth / 2 : front,
        joined,
      }
    })
    .filter(({ a, b }) => b - a > 0.05)
    .sort((one, two) => one.a - two.a)
  if (spans.length === 0) return null

  const raised: WallBox[] = []
  const canopies: WallBox[] = []
  /** Frames the raised roof runs out over, so they need no lid of their own. */
  const capped: string[] = []
  let cursor = lo
  const canopy = (a: number, b: number) => {
    if (b - a < 0.05) return
    canopies.push(
      box(
        `canopy-${canopies.length}`,
        a === lo ? a - overhang : a,
        b === hi ? b + overhang : b,
        back - overhang,
        front + overhang,
        eaves - 0.12,
        eaves + 0.44,
      ),
    )
  }
  for (const { id, a, b, back, front, joined } of spans) {
    canopy(cursor, a)
    const from = Math.max(a, cursor)
    if (joined && from === a) capped.push(id)
    if (b > from) raised.push(box(`raised-${raised.length}`, from, b, back, front, eaves, eaves + PARAPET_HEIGHT))
    cursor = Math.max(cursor, b)
  }
  canopy(cursor, hi)
  // Clear enough of the wall tops not to flicker against them from far off.
  return { raised, canopies, capped, deck: eaves + 0.1 }
}
