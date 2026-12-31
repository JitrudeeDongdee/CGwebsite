import * as THREE from 'three'
import { useEffect, useMemo } from 'react'
import { LEVEL_HEIGHT, entryDoors, type Bounds, type OpeningUnit } from '../drawing/building3d'
import { TREAD, pierSpots, stepsUp, toEdge, type Flight } from '../drawing/raised'
import type { Point } from '../drawing/types'
import { TRIM_SURFACE } from '../drawing/materials'
import { Shrubs } from './Foliage'
import { cutTag, useShared, useSolid } from './Surfaces'

/**
 * The things around and under the house that are not the house.
 *
 * All of it is in the reference render the owner asked to match: the cabin
 * stands clear of the ground on piers, every door has a short flight of
 * steps, sconces flank the entrance, and the plot is closed with a dark
 * slatted fence. None of it changes the plan — it is site work, switched on
 * in the 3D panel.
 */

/** How far the floor is lifted, in metres. */
export const RAISE_HEIGHTS = { none: 0, low: 0.45, high: 0.9 } as const
export type RaiseHeight = keyof typeof RAISE_HEIGHTS

const PIER = 0.22
/** Metres out per metre up to a raised garage. */
const RAMP_RUN = 4.5

/** Under the house, and under a porch or veranda built onto it. */
export function Piers({ outlines, raise }: { outlines: Point[][]; raise: number }) {
  const material = useSolid({ color: '#2E3134', roughness: 0.8, metalness: 0.1 })
  const spots = useMemo(() => (raise > 0 ? outlines.flatMap((outline) => pierSpots(outline)) : []), [outlines, raise])
  return (
    <>
      {spots.map(({ x, y }, i) => (
        <mesh key={i} position={[x, (raise - 0.05) / 2, y]} material={material} castShadow receiveShadow>
          <boxGeometry args={[PIER, raise - 0.05, PIER]} />
        </mesh>
      ))}
    </>
  )
}

/** The steps down from a raised house, each solid to the ground. */
export function EntrySteps({ flights, raise }: { flights: Flight[]; raise: number }) {
  const concrete = useShared('concrete', '#C9C6BF')
  const timber = useShared('woodLap', '#A9744A')
  const count = stepsUp(raise)
  const rise = raise / count
  return (
    <>
      {flights.map(({ id, x, z, out, angle, width, timber: wooden }) =>
        Array.from({ length: count }, (_, i) => {
          const top = raise - i * rise
          const away = (i + 0.5) * TREAD
          return (
            <mesh
              key={`${id}-${i}`}
              position={[x + out.x * away, top / 2, z + out.z * away]}
              rotation={[0, -angle, 0]}
              material={wooden ? timber : concrete}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[width, top, TREAD]} />
            </mesh>
          )
        }),
      )}
    </>
  )
}

/** Up from the drive to a raised garage. */
export function GarageRamps({ units, raise, base }: { units: OpeningUnit[]; raise: number; base: Point[] | null }) {
  const material = useShared('concrete', '#C9C6BF')
  const run = raise * RAMP_RUN
  const wedge = useMemo(() => {
    const side = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(run, 0), new THREE.Vector2(0, raise)])
    // One metre wide, stretched to each door.
    return new THREE.ExtrudeGeometry(side, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5)
  }, [run, raise])
  useEffect(() => () => wedge.dispose(), [wedge])
  if (raise <= 0.05) return null
  return (
    <>
      {units
        .filter((unit) => unit.garage && unit.exterior && unit.outward && unit.y < LEVEL_HEIGHT)
        .map((door) => ({ door, out: door.outward!, away: toEdge(door.x, door.z, door.outward!, base) }))
        .map(({ door, out, away }) => (
          <mesh
            key={door.id}
            geometry={wedge}
            material={material}
            position={[door.x + out.x * away, 0.03, door.z + out.z * away]}
            rotation={[0, -Math.atan2(out.z, out.x), 0]}
            scale={[1, 1, door.width + 0.4]}
            castShadow
            receiveShadow
          />
        ))}
    </>
  )
}

/**
 * Sconces either side of each exterior door, as in the render.
 *
 * A small emissive face rather than a real light: a point light per door
 * would cost a shadow map each and buy nothing in daylight, while the glow
 * is the part you actually see.
 */
export function WallLights({
  units,
  night = false,
}: {
  units: OpeningUnit[]
  night?: boolean
}) {
  const body = useSolid({ color: '#26282A', roughness: 0.5, metalness: 0.3 })
  const glow = useSolid(
    { color: '#FFE2B0', roughness: 1, metalness: 0 },
    { emissive: new THREE.Color('#FFC46B'), emissiveIntensity: night ? 3 : 1.4 },
  )
  const doors = entryDoors(units)

  if (doors.length === 0) return null

  return (
    <>
      {doors.flatMap((door) => {
        const out = door.outward!
        // Along the wall is the outward normal turned a quarter turn.
        const alongX = -out.z
        const alongZ = out.x
        const reach = door.width / 2 + 0.35
        const height = 2.0
        // Not on a door or window right beside this one.
        const taken = (side: number) =>
          units.some(
            (other) =>
              other !== door &&
              Math.abs(other.y - height) < other.height / 2 + 0.13 &&
              Math.hypot(door.x + alongX * reach * side - other.x, door.z + alongZ * reach * side - other.z) < other.width / 2,
          )
        return [-1, 1].filter((side) => !taken(side)).map((side) => (
          <group
            key={`sconce-${door.id}-${side}`}
            // Goes with the wall it hangs on when that is cut away.
            userData={cutTag(door)}
            position={[
              door.x + alongX * reach * side + out.x * 0.06,
              height,
              door.z + alongZ * reach * side + out.z * 0.06,
            ]}
            rotation={[0, -door.angle, 0]}
          >
            <mesh material={body} castShadow>
              <boxGeometry args={[0.07, 0.26, 0.07]} />
            </mesh>
            <mesh position={[0, 0, -0.045]} material={glow}>
              <boxGeometry args={[0.05, 0.2, 0.01]} />
            </mesh>
          </group>
        ))
      })}
      {/* By night they do have to light something: one lamp per door, not per
          sconce, no shadows, and capped — every light costs every pixel. */}
      {night &&
        doors
          .slice(0, 3)
          .map((door) => (
            <pointLight
              key={`lamp-${door.id}`}
              position={[
                door.x + door.outward!.x * 0.7,
                2.1,
                door.z + door.outward!.z * 0.7,
              ]}
              color="#FFC27A"
              intensity={7}
              distance={7}
            />
          ))}
    </>
  )
}

/**
 * The dark slatted fence that closes the plot in the render.
 *
 * Set well back from the house so it frames the view rather than crowding
 * it, and left OPEN on the camera's corner — a fence across the elevation
 * the customer came to look at is a wall in front of the house.
 */
export function Fence({ bounds, span }: { bounds: Bounds | null; span: number }) {
  const post = useSolid({ color: '#2A2C2E', roughness: 0.7, metalness: 0.1 })
  const slat = useSolid({ color: '#34373A', roughness: 0.75, metalness: 0.05 })

  const runs = useMemo(() => {
    if (!bounds) return []
    const back = Math.max(4, span * 0.75)
    const x0 = bounds.minX - back
    const x1 = bounds.maxX + back
    const z0 = bounds.minZ - back
    const z1 = bounds.maxZ + back
    // Only the two far sides: the camera starts off the +x/+z corner.
    return [
      { from: [x0, z0], to: [x1, z0] },
      { from: [x0, z0], to: [x0, z1] },
    ] as { from: [number, number]; to: [number, number] }[]
  }, [bounds, span])

  if (runs.length === 0) return null

  const H = 1.6

  return (
    <>
      {runs.map((run, r) => {
        const dx = run.to[0] - run.from[0]
        const dz = run.to[1] - run.from[1]
        const length = Math.hypot(dx, dz)
        const angle = Math.atan2(dz, dx)
        const posts = Math.max(2, Math.round(length / 2.4) + 1)
        return (
          <group key={r}>
            {Array.from({ length: posts }, (_, i) => {
              const t = i / (posts - 1)
              return (
                <mesh
                  key={i}
                  position={[run.from[0] + dx * t, H / 2, run.from[1] + dz * t]}
                  rotation={[0, -angle, 0]}
                  material={post}
                  castShadow
                >
                  <boxGeometry args={[0.1, H, 0.1]} />
                </mesh>
              )
            })}
            {/* Horizontal slats with gaps, which is what makes it a fence
                rather than a hoarding. */}
            {[0.25, 0.55, 0.85, 1.15, 1.45].map((y) => (
              <mesh
                key={y}
                position={[run.from[0] + dx / 2, y, run.from[1] + dz / 2]}
                rotation={[0, -angle, 0]}
                material={slat}
                castShadow
              >
                <boxGeometry args={[length, 0.16, 0.03]} />
              </mesh>
            ))}
          </group>
        )
      })}
    </>
  )
}

/** The slab a raised house stands on, showing as a band round its foot. */
export function RaisedSkirt({ outline, raise }: { outline: Point[] | null; raise: number }) {
  const material = useSolid(TRIM_SURFACE)
  const body = useMemo(() => {
    if (!outline || raise <= 0) return null
    const shape = new THREE.Shape(outline.map(({ x, y }) => new THREE.Vector2(x, y)))
    return new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false }).rotateX(Math.PI / 2)
  }, [outline, raise])
  useEffect(() => () => body?.dispose(), [body])
  if (!outline || !body) return null
  return (
    <>
      <mesh geometry={body} material={material} position={[0, raise - 0.01, 0]} castShadow receiveShadow />
      {outline.map((a, i) => {
        const b = outline[(i + 1) % outline.length]
        return (
          <mesh
            key={i}
            position={[(a.x + b.x) / 2, raise - 0.09, (a.y + b.y) / 2]}
            rotation={[0, -Math.atan2(b.y - a.y, b.x - a.x), 0]}
            material={material}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[Math.hypot(b.x - a.x, b.y - a.y) + 0.2, 0.18, 0.2]} />
          </mesh>
        )
      })}
    </>
  )
}

/**
 * Low planting beds along the long elevations, as the render has either side
 * of the entrance.
 *
 * Set against the WALL rather than scattered: a bed in the middle of a yard
 * is a flowerpot, while a bed against the house is landscaping — and it is
 * what hides the join between the gravel and the plinth. Kept off the
 * camera's own corner for the same reason the trees are.
 */
export function PlantingBeds({ bounds }: { bounds: Bounds | null }) {
  const soil = useSolid({ color: '#4A4238', roughness: 1, metalness: 0 })

  const beds = useMemo(() => {
    if (!bounds) return []
    const width = bounds.maxX - bounds.minX
    const z = bounds.minZ - 0.75                 // the far long elevation
    const run = Math.max(1.6, width * 0.34)
    return [
      { x: bounds.minX + width * 0.22, z, run },
      { x: bounds.minX + width * 0.74, z, run },
    ]
  }, [bounds])

  // At fixed places, so the planting does not move on every plan edit.
  const shrubs = useMemo(
    () =>
      beds.flatMap((bed, i) =>
        [-0.36, -0.13, 0.12, 0.36].map((t, j) => ({
          x: bed.x + bed.run * t,
          z: bed.z + (j % 2 === 0 ? -0.12 : 0.14),
          scale: 0.7 + ((i + j * 3) % 4) * 0.08,
          turn: i * 1.3 + j * 2.1,
          tint: ['#7A9A4A', '#6A8C42', '#8BA659'][(i + j) % 3],
        })),
      ),
    [beds],
  )

  if (beds.length === 0) return null

  return (
    <>
      <Shrubs plants={shrubs} />
      {beds.map((bed, i) => (
        <group key={i} position={[bed.x, 0, bed.z]}>
          <mesh position={[0, 0.06, 0]} material={soil} receiveShadow>
            <boxGeometry args={[bed.run, 0.12, 1.0]} />
          </mesh>
        </group>
      ))}
    </>
  )
}
