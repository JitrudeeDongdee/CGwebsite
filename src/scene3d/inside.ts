import * as THREE from 'three'
import { LEVEL_HEIGHT, WALL_HEIGHT, type FloorPlan } from '../drawing/building3d'
import { pointInPolygon } from '../drawing/rooms'
import type { DrawFixture, Point } from '../drawing/types'

/** The room being looked into. */
export interface InsideView {
  level: number
  polygon: Point[]
  /** Changes when the camera should go there, not when the room is edited. */
  token: number
}

export interface Pose {
  position: THREE.Vector3
  target: THREE.Vector3
}

/** Steep enough to see the floor over what stands on it, short of a floor plan. */
const PITCH = THREE.MathUtils.degToRad(50)

/** Where to stand to see the whole room, from the side its furniture faces. */
export function poseFor(
  { level, polygon }: InsideView,
  floor: FloorPlan,
  centre: [number, number, number],
  raise: number,
  camera: THREE.PerspectiveCamera,
): Pose {
  const y = raise + level * LEVEL_HEIGHT
  const xs = polygon.map((p) => p.x)
  const zs = polygon.map((p) => p.y)
  const target = new THREE.Vector3(
    (Math.min(...xs) + Math.max(...xs)) / 2 - centre[0],
    y + 0.5,
    (Math.min(...zs) + Math.max(...zs)) / 2 - centre[2],
  )
  const corners = polygon.flatMap((p) =>
    [0, 1.6].map((up) => new THREE.Vector3(p.x - centre[0], y + up, p.y - centre[2])),
  )
  const pieces = floor.state.fixtures.filter((f) => f.kind !== 'column' && pointInPolygon(f, polygon))
  const weight = pieces.reduce((sum, f) => sum + f.width, 0) || 1

  const eye = new THREE.PerspectiveCamera(camera.fov, camera.aspect, camera.near, camera.far)
  const at = new THREE.Vector3()
  const stand = (angle: number): { pose: Pose; distance: number } => {
    for (let distance = 3; ; distance += 0.25) {
      const flat = distance * Math.cos(PITCH)
      eye.position.set(
        target.x + Math.sin(angle) * flat,
        target.y + distance * Math.sin(PITCH),
        target.z + Math.cos(angle) * flat,
      )
      eye.lookAt(target)
      eye.updateMatrixWorld()
      const fits = corners.every((corner) => {
        at.copy(corner).project(eye)
        return at.z < 1 && Math.abs(at.x) < 0.8 && Math.abs(at.y) < 0.72
      })
      if (fits || distance > 60) return { distance, pose: { position: eye.position.clone(), target } }
    }
  }

  const views = [35, -35, 55, -55, 125, -125, 145, -145].map((degrees) => {
    const angle = THREE.MathUtils.degToRad(degrees)
    // A piece's front is at its +depth: seen from there it shows its face.
    const faces =
      pieces.reduce(
        (sum, f) => sum + f.width * (-Math.sin(f.rotation) * Math.sin(angle) + Math.cos(f.rotation) * Math.cos(angle)),
        0,
      ) / weight
    return { faces, ...stand(angle) }
  })
  const nearest = Math.min(...views.map((v) => v.distance))
  return views.reduce((best, v) =>
    v.faces - v.distance / nearest > best.faces - best.distance / nearest ? v : best,
  ).pose
}

/** Spots all over a room's floor, for telling what hides it. */
export function spotsIn(polygon: Point[]): Point[] {
  const xs = polygon.map((p) => p.x)
  const ys = polygon.map((p) => p.y)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const step = Math.max(0.3, Math.max(x1 - x0, y1 - y0) / 10)
  const spots: Point[] = []
  for (let x = x0 + step / 2; x < x1; x += step) {
    for (let y = y0 + step / 2; y < y1; y += step) {
      if (pointInPolygon({ x, y }, polygon)) spots.push({ x, y })
    }
  }
  return spots
}

/** Something may hide this much of the floor before it is taken away. */
const TOLERATED = 0.06

/** Where the camera is over the room: in plan metres, and `up` above its floor. */
export interface Eye extends Point {
  up: number
}

/** Whether something upright from `a` to `b`, `height` above the room's floor, hides that floor. */
function hides(a: Point, b: Point, height: number, spots: Point[], eye: Eye): boolean {
  const run = { x: b.x - a.x, y: b.y - a.y }
  let hidden = 0
  for (const spot of spots) {
    const ray = { x: eye.x - spot.x, y: eye.y - spot.y }
    const cross = ray.x * run.y - ray.y * run.x
    if (Math.abs(cross) < 1e-9) continue
    const gap = { x: a.x - spot.x, y: a.y - spot.y }
    const along = (gap.x * run.y - gap.y * run.x) / cross
    const across = (gap.x * ray.y - gap.y * ray.x) / cross
    if (along > 0 && along < 1 && across >= 0 && across <= 1 && along * eye.up < height) hidden += 1
  }
  return hidden > spots.length * TOLERATED
}

/** The walls of the room's own storey that hide its floor. */
export function hidingWalls(floor: FloorPlan, spots: Point[], eye: Eye): Set<string> {
  const { nodes, walls, openings } = floor.state
  // A glass screen inside the house is seen through, and says where the wet zone ends.
  const screens = new Set(openings.filter((o) => o.kind === 'window' && o.tall && o.fullWall).map((o) => o.wallId))
  return new Set(
    walls
      .filter(({ id }) => floor.exteriorWallIds.has(id) || !screens.has(id))
      .filter(({ a, b }) => nodes[a] && nodes[b] && hides(nodes[a], nodes[b], WALL_HEIGHT, spots, eye))
      .map((wall) => wall.id),
  )
}

/** Whether a piece standing in another room, or outside, hides this one's floor. */
export function pieceHides(piece: DrawFixture, top: number, spots: Point[], eye: Eye): boolean {
  if (top <= 0) return false
  const [c, s] = [Math.cos(piece.rotation), Math.sin(piece.rotation)]
  const corner = (u: number, v: number): Point => ({
    x: piece.x + (c * u * piece.width - s * v * piece.depth) / 2,
    y: piece.y + (s * u * piece.width + c * v * piece.depth) / 2,
  })
  // Its two diagonals stand in for the whole of it.
  return (
    hides(corner(-1, -1), corner(1, 1), top, spots, eye) || hides(corner(-1, 1), corner(1, -1), top, spots, eye)
  )
}
