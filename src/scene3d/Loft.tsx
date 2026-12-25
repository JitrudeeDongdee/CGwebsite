import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { LEVEL_HEIGHT, WALL_HEIGHT, type Bounds, type FloorPlan } from '../drawing/building3d'
import type { SurfacePattern } from '../drawing/materials'
import { KNEE_HEIGHT, gableRise, ridgeRunsAlongX, type RoofPitch } from '../drawing/roof'
import { floorHoles, holeOutline, isStair, stairPlan } from '../drawing/stairs'
import { EXTERIOR_WALL_THICKNESS } from '../drawing/wallOutline'
import { useRoofGeometry, useShared, useSolid } from './Surfaces'

/** What only a storey inside the roof has: its end walls, beams, rail and flue. */

type Vec3 = [number, number, number]
const OAK = '#B98B5C'
const RAIL = 0.95
/** A wood stove's own pipe stops at ceiling height. */
const FLUE_FROM = WALL_HEIGHT - 0.02

/** The walls' outer faces, which is what the roof rests on. */
function outerOf(bounds: Bounds): Bounds {
  const half = EXTERIOR_WALL_THICKNESS / 2
  return { minX: bounds.minX - half, maxX: bounds.maxX + half, minZ: bounds.minZ - half, maxZ: bounds.maxZ + half }
}

/** A square bar between two points, as geometry to merge with the rest. */
function bar(from: Vec3, to: Vec3, wide: number, tall: number): THREE.BufferGeometry {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
  const run = b.clone().sub(a)
  const turn = new THREE.Euler(-Math.asin(run.y / run.length()), Math.atan2(run.x, run.z), 0, 'YXZ')
  const made = new THREE.BoxGeometry(wide, tall, run.length())
  made.applyMatrix4(
    new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromEuler(turn), new THREE.Vector3(1, 1, 1)),
  )
  return made
}

function Joined({ parts, material }: { parts: THREE.BufferGeometry[]; material: THREE.Material }) {
  const geometry = useMemo(() => {
    const made = parts.length > 0 ? mergeGeometries(parts) : null
    for (const part of parts) part.dispose()
    return made
  }, [parts])
  useEffect(() => () => geometry?.dispose(), [geometry])
  return geometry && <mesh geometry={geometry} material={material} castShadow receiveShadow />
}

/** The end walls, one mesh each so a cutaway can take the near one. */
export function LoftGables({
  bounds,
  triangles,
  uvs,
  outside,
  inside,
}: {
  bounds: Bounds
  triangles: number[]
  uvs: number[]
  outside: { pattern: SurfacePattern; color: string }
  inside: string
}) {
  const ends = useMemo(() => {
    const axis = ridgeRunsAlongX(bounds) ? 0 : 2
    const middle = axis === 0 ? (bounds.minX + bounds.maxX) / 2 : (bounds.minZ + bounds.maxZ) / 2
    return ([-1, 1] as const).map((side) => {
      const positions: number[] = []
      const mapped: number[] = []
      for (let i = 0; i + 8 < triangles.length; i += 9) {
        if (Math.sign(triangles[i + axis] - middle) !== side) continue
        positions.push(...triangles.slice(i, i + 9))
        mapped.push(...uvs.slice((i / 9) * 6, (i / 9) * 6 + 6))
      }
      return { side, positions, uvs: mapped, outward: axis === 0 ? { x: side, z: 0 } : { x: 0, z: side } }
    })
  }, [bounds, triangles, uvs])
  return ends.map((end) => <Gable key={end.side} {...end} outside={outside} inside={inside} />)
}

function Gable({
  positions,
  uvs,
  outward,
  outside,
  inside,
}: {
  positions: number[]
  uvs: number[]
  outward: { x: number; z: number }
  outside: { pattern: SurfacePattern; color: string }
  inside: string
}) {
  const skin = useRoofGeometry(positions, uvs, outside.pattern)
  const lining = useRoofGeometry(positions, uvs, 'paint')
  const boards = useShared(outside.pattern, outside.color, THREE.DoubleSide)
  const paint = useShared('paint', inside, THREE.DoubleSide)
  const back = EXTERIOR_WALL_THICKNESS
  // The cutaway asks where a wall stands, so its origin has to be on it.
  const at = useMemo<Vec3>(() => (positions.length ? [positions[0], positions[1], positions[2]] : [0, 0, 0]), [positions])
  const home: Vec3 = [-at[0], -at[1], -at[2]]
  return (
    <group position={at} userData={{ outward }}>
      <mesh geometry={skin} material={boards} position={home} castShadow receiveShadow />
      <mesh geometry={lining} material={paint} position={[home[0] - outward.x * back, home[1], home[2] - outward.z * back]} receiveShadow />
    </group>
  )
}

/** Rafters, a ridge beam, and ties across under it. */
export function LoftBeams({ bounds, pitch, eaves }: { bounds: Bounds; pitch: RoofPitch; eaves: number }) {
  const oak = useSolid({ color: OAK, roughness: 0.75, metalness: 0 })
  const parts = useMemo(() => {
    const outer = outerOf(bounds)
    const alongX = ridgeRunsAlongX(bounds)
    const [lo, hi, start, end] = alongX
      ? [outer.minZ, outer.maxZ, bounds.minX, bounds.maxX]
      : [outer.minX, outer.maxX, bounds.minZ, bounds.maxZ]
    const middle = (lo + hi) / 2
    const at = (across: number, y: number, along: number): Vec3 => (alongX ? [along, y, across] : [across, y, along])
    const rise = (across: number) => eaves + gableRise(outer, pitch, alongX ? 0 : across, alongX ? across : 0)
    // Clear of the lining under the roof.
    const under = 0.14
    const ridge = rise(middle) - 0.3
    const out = [bar(at(middle, ridge, start + 0.1), at(middle, ridge, end - 0.1), 0.14, 0.22)]
    const bays = Math.max(2, Math.round((end - start) / 1.5))
    /** Above head height, or as near as the roof allows. */
    const tie = Math.min(eaves - KNEE_HEIGHT + 2.45, ridge - 0.5)
    for (let i = 0; i <= bays; i++) {
      const along = start + 0.22 + ((end - start - 0.44) * i) / bays
      for (const foot of [lo + 0.3, hi - 0.3]) {
        out.push(bar(at(foot, rise(foot) - under, along), at(middle, rise(middle) - under, along), 0.1, 0.14))
      }
      if (i === 0 || i === bays) continue
      const reach = ((rise(middle) - tie) / (rise(middle) - eaves)) * ((hi - lo) / 2) - 0.12
      out.push(bar(at(middle - reach, tie, along), at(middle + reach, tie, along), 0.1, 0.18))
    }
    return out
  }, [bounds, pitch, eaves])
  return <Joined parts={parts} material={oak} />
}

/** A timber rail round each hole in the loft's floor, but not along the walls or where the stairs land. */
export function LoftRails({ floor, below, bounds, pitch }: { floor: FloorPlan; below?: FloorPlan; bounds: Bounds; pitch: RoofPitch }) {
  const oak = useSolid({ color: OAK, roughness: 0.7, metalness: 0 })
  const parts = useMemo(() => {
    const outer = outerOf(bounds)
    const y = LEVEL_HEIGHT + 0.03
    const nearWall = (x: number, z: number) =>
      Math.min(x - bounds.minX, bounds.maxX - x, z - bounds.minZ, bounds.maxZ - z) < 0.3
    const fits = (x: number, z: number) => KNEE_HEIGHT + gableRise(outer, pitch, x, z) > RAIL + 0.15
    return floorHoles(floor.state, below?.state)
      .flatMap((hole) => {
        const landing = isStair(hole.kind) ? stairPlan(hole.kind, hole.width, hole.depth).arrival : -1
        const corners = holeOutline(hole)
        return corners.flatMap((a, i) => {
          if (i === landing) return []
          const b = corners[(i + 1) % corners.length]
          const point = (t: number) => ({ x: a.x + (b.x - a.x) * t, z: a.y + (b.y - a.y) * t })
          const half = point(0.5)
          if (nearWall(half.x, half.z)) return []
          // Only as far as there is height for it under the slope.
          const steps = Array.from({ length: 101 }, (_, n) => n / 100).filter((t) => fits(point(t).x, point(t).z))
          if (steps.length < 5) return []
          const [from, to] = [point(steps[0]), point(steps[steps.length - 1])]
          const long = Math.hypot(to.x - from.x, to.z - from.z)
          const count = Math.max(1, Math.round(long / 0.14))
          const out = [
            bar([from.x, y + RAIL, from.z], [to.x, y + RAIL, to.z], 0.07, 0.05),
            bar([from.x, y + 0.1, from.z], [to.x, y + 0.1, to.z], 0.05, 0.05),
          ]
          for (let n = 0; n <= count; n++) {
            const at = [from.x + ((to.x - from.x) * n) / count, from.z + ((to.z - from.z) * n) / count]
            const post = n % 10 === 0 || n === count
            const thick = post ? 0.07 : 0.03
            const made = new THREE.BoxGeometry(thick, post ? RAIL + 0.04 : RAIL - 0.1, thick)
            made.translate(at[0], y + (post ? (RAIL + 0.04) / 2 : 0.1 + (RAIL - 0.1) / 2), at[1])
            out.push(made)
          }
          return out
        })
      })
  }, [floor, below, bounds, pitch])
  return <Joined parts={parts} material={oak} />
}

/** The pipe from a stove up to its chimney, where the floor between is open. */
export function LoftFlues({ floor, bounds, pitch, eaves }: { floor: FloorPlan; bounds: Bounds; pitch: RoofPitch; eaves: number }) {
  const iron = useSolid({ color: '#26282A', roughness: 0.6, metalness: 0.5 })
  const holes = floor.state.fixtures.filter((f) => f.kind === 'floorVoid')
  return floor.state.fixtures
    .filter((f) => f.kind === 'chimney')
    .filter((f) => holes.some((h) => Math.abs(f.x - h.x) < h.width / 2 && Math.abs(f.y - h.y) < h.depth / 2))
    .map((f) => {
      const top = eaves + gableRise(outerOf(bounds), pitch, f.x, f.y)
      return (
        <mesh key={f.id} position={[f.x, (top + FLUE_FROM) / 2, f.y]} material={iron} castShadow>
          <cylinderGeometry args={[0.08, 0.08, top - FLUE_FROM, 16]} />
        </mesh>
      )
    })
}

/** A metal-clad stack with two pots. Its origin is where the roof is. */
export function Chimney({ w, d }: { w: number; d: number }) {
  const clad = useSolid({ color: '#2B2D2F', roughness: 0.5, metalness: 0.45 })
  const pot = useSolid({ color: '#4A4D50', roughness: 0.45, metalness: 0.6 })
  const [low, high] = [-0.35, 1.55]
  return (
    <>
      <mesh position={[0, (low + high) / 2, 0]} material={clad} castShadow receiveShadow>
        <boxGeometry args={[w, high - low, d]} />
      </mesh>
      <mesh position={[0, high + 0.03, 0]} material={clad} castShadow>
        <boxGeometry args={[w + 0.1, 0.06, d + 0.1]} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * w * 0.22, high + 0.18, 0]} material={pot} castShadow>
          <cylinderGeometry args={[w * 0.13, w * 0.15, 0.26, 16]} />
        </mesh>
      ))}
    </>
  )
}
