import { useMemo } from 'react'
import type * as THREE from 'three'
import {
  LEVEL_HEIGHT,
  PLINTH_HEIGHT,
  PLINTH_PROUD,
  type Building3D,
  type OpeningUnit,
  type WallBox,
} from '../drawing/building3d'
import { DOOR_SURFACE, FRAME_SURFACE, TRIM_SURFACE, type FrameMaterial } from '../drawing/materials'
import { PatternedBox, cutTag, useSolid } from './Surfaces'
import { FINISH, type Finish } from './doorFinish'
import { wallLook, type HouseLook } from './wallLook'

/** How much of a wall is left standing: over the skirting, under anything it could hide. */
const EDGE = 0.12
/** A doorway is all but flat, between two stubs of its frame. */
const SILL = 0.04
const STUB = 0.18
const STUB_WIDE = 0.06

/** A strip is not in anybody's way: presses go on to what is behind it. */
const NO_HIT = () => null

/** The storey something stands on the floor of; null if it starts higher up. */
function standsOn({ y, height }: { y: number; height: number }): number | null {
  const bottom = y - height / 2
  const level = Math.round(bottom / LEVEL_HEIGHT)
  return Math.abs(bottom - level * LEVEL_HEIGHT) < 0.01 ? level : null
}

/**
 * The foot of every wall and door, for `Cutaway` to show in place of the ones
 * it takes away. Each stands exactly where its piece of wall does, so both
 * get the same answer and one is always there.
 */
export function WallEdges({
  walls,
  openings,
  look,
  frame,
}: Pick<Building3D, 'walls' | 'openings'> & { look: HouseLook; frame: FrameMaterial }) {
  const { strips, doors, glazing } = useMemo(() => {
    const strips = walls.flatMap((box) => {
      const level = standsOn(box)
      if (level === null) return []
      // The plinth is already there, all but the corners it stops short of.
      if (box.exterior && level === 0) {
        if (box.wallId) return []
        const height = PLINTH_HEIGHT - 0.002
        return [{ ...box, y: height / 2, height, finish: { material: 'paint', color: TRIM_SURFACE.color } }]
      }
      const height = Math.min(EDGE, box.height)
      return [{ ...box, y: level * LEVEL_HEIGHT + height / 2, height }]
    })
    const standing = openings.filter((unit) => standsOn(unit) !== null)
    return {
      strips: strips as WallBox[],
      doors: standing.filter((unit) => unit.kind === 'door'),
      // Glass down to the floor: the foot of its frame. Outside it has the plinth.
      glazing: standing.filter((unit) => unit.kind === 'window' && !(unit.exterior && unit.level === 0)),
    }
  }, [walls, openings])

  const frames = useSolid(FRAME_SURFACE[frame])
  const leaf = useSolid(DOOR_SURFACE[frame])
  const timber = useSolid(DOOR_SURFACE.wood)

  return (
    <>
      {strips.map((box) => (
        <PatternedBox key={box.id} box={box} {...wallLook(box, look)} edge />
      ))}
      {glazing.map((unit) => (
        <group key={unit.id} {...placeOf(unit)}>
          <mesh material={frames} position={[0, EDGE / 2, 0]} raycast={NO_HIT} receiveShadow>
            <boxGeometry args={[unit.width, EDGE, unit.wallThickness * 0.8]} />
          </mesh>
        </group>
      ))}
      {doors.map((unit) => (
        <DoorFoot key={unit.id} unit={unit} frames={frames} leaf={unit.timber ? timber : leaf} />
      ))}
    </>
  )
}

/** The foot of a door: its sill and two stubs of the frame, in the door's own material. */
function DoorFoot({ unit, frames, leaf }: { unit: OpeningUnit; frames: THREE.Material; leaf: THREE.Material }) {
  const own = unit.leaf && FINISH[unit.leaf]
  const ownLeaf = useSolid(plain(own?.leaf ?? FINISH.white.leaf))
  const ownFrame = useSolid(plain(own?.frame ?? FINISH.white.leaf))
  const around = own?.frame ? ownFrame : frames
  // The plinth runs on under an outside door, so there it goes round that.
  const outside = unit.exterior && unit.level === 0
  const foot = outside ? PLINTH_HEIGHT : 0
  const deep = unit.wallThickness + (outside ? PLINTH_PROUD : 0) + 0.02
  return (
    <group {...placeOf(unit)}>
      <mesh material={own ? ownLeaf : leaf} position={[0, (foot + SILL) / 2, 0]} raycast={NO_HIT} receiveShadow>
        <boxGeometry args={[unit.width - STUB_WIDE * 2, foot + SILL, deep]} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          material={around}
          position={[(side * (unit.width - STUB_WIDE)) / 2, (foot + STUB) / 2, 0]}
          raycast={NO_HIT}
          castShadow
        >
          <boxGeometry args={[STUB_WIDE, foot + STUB, deep]} />
        </mesh>
      ))}
    </group>
  )
}

const plain = ({ color, roughness, metalness }: Finish) => ({ color, roughness, metalness })

function placeOf(unit: OpeningUnit) {
  return {
    position: [unit.x, unit.y - unit.height / 2, unit.z] as [number, number, number],
    rotation: [0, -unit.angle, 0] as [number, number, number],
    userData: { ...cutTag(unit), edge: true },
  }
}
