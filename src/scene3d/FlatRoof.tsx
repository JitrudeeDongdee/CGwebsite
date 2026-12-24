import { useMemo } from 'react'
import type { Bounds, WallBox } from '../drawing/building3d'
import type { SurfacePattern } from '../drawing/materials'
import { EXTERIOR_WALL_THICKNESS } from '../drawing/wallOutline'
import { Downlights, type Downlight } from './Downlights'
import { PatternedBox, useShared, useSolid } from './Surfaces'

const COPING_HIGH = 0.05
const PARAPET = 0.22
const COPING_WIDE = PARAPET + 0.05

/** Pale metal capping all round the top of the parapet. */
function Coping({ box }: { box: WallBox }) {
  const metal = useSolid({ color: '#D9DADA', roughness: 0.45, metalness: 0.2 })
  const w = box.length + 0.05
  const d = box.thickness + 0.05
  const y = box.y + box.height / 2 + COPING_HIGH / 2 - 0.02
  return (
    <group position={[box.x, y, box.z]}>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[0, 0, side * (d / 2 - COPING_WIDE / 2)]} material={metal} castShadow>
            <boxGeometry args={[w, COPING_HIGH, COPING_WIDE]} />
          </mesh>
          <mesh position={[side * (w / 2 - COPING_WIDE / 2), 0, 0]} material={metal} castShadow>
            <boxGeometry args={[COPING_WIDE, COPING_HIGH, d - COPING_WIDE * 2]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** A parapet with the deck lying down inside it. */
function Well({
  box,
  deck,
  wall,
  top,
}: {
  box: WallBox
  deck: number
  wall: { pattern: SurfacePattern; color: string }
  top: { pattern: SurfacePattern; color: string }
}) {
  const { length, thickness, height } = box
  const inner = thickness - PARAPET * 2
  const bottom = box.y - height / 2
  const sides: WallBox[] = [-1, 1].flatMap((side) => [
    { ...box, id: `${box.id}-z${side}`, z: box.z + side * (thickness / 2 - PARAPET / 2), thickness: PARAPET },
    { ...box, id: `${box.id}-x${side}`, x: box.x + side * (length / 2 - PARAPET / 2), length: PARAPET, thickness: inner },
  ])
  return (
    <>
      {sides.map((side) => (
        <PatternedBox key={side.id} box={side} pattern={wall.pattern} color={wall.color} />
      ))}
      <PatternedBox
        box={{ ...box, length: length - PARAPET * 2, thickness: inner, height: deck - bottom, y: (deck + bottom) / 2 }}
        pattern={wall.pattern}
        color={wall.color}
        top={top}
      />
    </>
  )
}

/** Timber lining and lamps under the part of a canopy that is past the walls. */
function Eaves({ box, house, color, lit }: { box: WallBox; house: Bounds; color: string; lit: boolean }) {
  const lining = useShared('woodLap', color)
  const y = box.y - box.height / 2 - 0.012

  const { strips, lamps } = useMemo(() => {
    const half = EXTERIOR_WALL_THICKNESS / 2
    const out = { minX: box.x - box.length / 2, maxX: box.x + box.length / 2, minZ: box.z - box.thickness / 2, maxZ: box.z + box.thickness / 2 }
    const wall = {
      minX: Math.max(out.minX, house.minX - half),
      maxX: Math.min(out.maxX, house.maxX + half),
      minZ: Math.max(out.minZ, house.minZ - half),
      maxZ: Math.min(out.maxZ, house.maxZ + half),
    }
    const strips = [
      { x0: out.minX, x1: out.maxX, z0: out.minZ, z1: wall.minZ, face: { z: wall.minZ - 0.03, turn: Math.PI } },
      { x0: out.minX, x1: out.maxX, z0: wall.maxZ, z1: out.maxZ, face: { z: wall.maxZ + 0.03, turn: 0 } },
      { x0: out.minX, x1: wall.minX, z0: wall.minZ, z1: wall.maxZ, face: { x: wall.minX - 0.03, turn: -Math.PI / 2 } },
      { x0: wall.maxX, x1: out.maxX, z0: wall.minZ, z1: wall.maxZ, face: { x: wall.maxX + 0.03, turn: Math.PI / 2 } },
    ].filter((s) => s.x1 - s.x0 > 0.15 && s.z1 - s.z0 > 0.15)
    const lamps = strips.flatMap(({ x0, x1, z0, z1, face }) => {
      const along = x1 - x0 > z1 - z0
      const run = along ? Math.min(x1, wall.maxX) - Math.max(x0, wall.minX) : z1 - z0
      const from = along ? Math.max(x0, wall.minX) : z0
      const count = Math.max(1, Math.round(run / 1.5))
      return Array.from({ length: count }, (_, i): Downlight => {
        const at = from + (run * (i + 0.5)) / count
        const x = along ? at : (x0 + x1) / 2
        const z = along ? (z0 + z1) / 2 : at
        return { x, y: y - 0.015, z, wall: { x: face.x ?? x, z: face.z ?? z, turn: face.turn } }
      })
    })
    return { strips, lamps }
  }, [box, house, y])

  return (
    <>
      {strips.map((s, i) => (
        <mesh key={i} position={[(s.x0 + s.x1) / 2, y, (s.z0 + s.z1) / 2]} material={lining} receiveShadow>
          <boxGeometry args={[s.x1 - s.x0, 0.02, s.z1 - s.z0]} />
        </mesh>
      ))}
      <Downlights lamps={lamps} lit={lit} />
    </>
  )
}

/** The two-level flat roof of a house with a framed balcony. */
export function SteppedRoof({
  raised,
  canopies,
  deck,
  house,
  wall,
  top,
  soffit,
  lit,
}: {
  raised: WallBox[]
  canopies: WallBox[]
  /** Height the roof's surface lies at. */
  deck: number
  house: Bounds
  wall: { pattern: SurfacePattern; color: string }
  top: { pattern: SurfacePattern; color: string }
  soffit: string
  lit: boolean
}) {
  return (
    <>
      {[...raised, ...canopies].map((box) => (
        <group key={box.id}>
          <Well box={box} deck={deck} wall={wall} top={top} />
          <Coping box={box} />
        </group>
      ))}
      {canopies.map((box) => (
        <Eaves key={box.id} box={box} house={house} color={soffit} lit={lit} />
      ))}
    </>
  )
}
