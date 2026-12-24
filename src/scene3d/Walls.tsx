import { useContext, useState } from 'react'
import * as THREE from 'three'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import type { OpeningUnit, WallBox } from '../drawing/building3d'
import { WALL_FINISH, type WallMaterial } from '../drawing/materials'
import type { DrawingState } from '../drawing/types'
import { wallRun } from '../drawing/wallEdit'
import { CLICK_SLOP, InteractionContext, isBehind } from './interact'
import { PatternedBox } from './Surfaces'

const MARK = new THREE.MeshBasicMaterial({
  color: '#E07A2F',
  transparent: true,
  opacity: 0.3,
  depthWrite: false,
})
const FAINT = MARK.clone()
FAINT.opacity = 0.14
const NO_HIT = () => null

/** A tint over something the pointer is on, or that is about to be moved. */
function Mark({ box, faint }: { box: Omit<WallBox, 'id'>; faint?: boolean }) {
  return (
    <mesh
      position={[box.x, box.y, box.z]}
      rotation={[0, -box.angle, 0]}
      material={faint ? FAINT : MARK}
      raycast={NO_HIT}
      // Goes with its wall when that is cut away.
      userData={box.exterior && box.outward ? { outward: box.outward } : undefined}
    >
      <boxGeometry args={[box.length + 0.01, box.height + 0.01, box.thickness + 0.03]} />
    </mesh>
  )
}

/** What the pointer hit, for whoever acts on it. */
export interface WallHit {
  wallId: string
  level: number
  exterior: boolean
  /** The side being looked at. */
  face: 'outside' | 'inside'
  /** In plan metres. */
  at: { x: number; y: number }
}

export function WallsView({
  boxes,
  openings,
  floors,
  look,
  centre,
  onPress,
  whole,
}: {
  boxes: WallBox[]
  openings: OpeningUnit[]
  floors: DrawingState[]
  look: { wall: WallMaterial; wallColor: string; insideColor: string }
  centre: [number, number, number]
  /** Omit and the walls are only to look at. */
  onPress?: (hit: WallHit, screen: { x: number; y: number }) => void
  /** Whether a press on the outside takes the whole straight wall. */
  whole: boolean
}) {
  const { scene, raycaster } = useThree()
  const { held, grab } = useContext(InteractionContext)
  const [over, setOver] = useState<{ wallId: string; level: number; face: WallHit['face'] } | null>(null)

  const hitOf = (box: WallBox, event: ThreeEvent<MouseEvent>): WallHit | null => {
    // A wall cut away is still hit by the ray, and must let it through.
    if (!event.object.visible || isBehind(scene, raycaster, event.distance)) return null
    const { x, z } = event.camera.position
    const out = box.outward ?? { x: 0, z: 1 }
    return {
      wallId: box.wallId ?? '',
      level: box.level ?? 0,
      exterior: box.exterior === true,
      face: (x - event.point.x) * out.x + (z - event.point.z) * out.z > 0 ? 'outside' : 'inside',
      at: { x: event.point.x + centre[0], y: event.point.z + centre[2] },
    }
  }

  const marked = (at: { wallId: string; level: number }, run: boolean): WallBox[] => {
    const state = floors[at.level]
    const outer = boxes.find((box) => box.wallId === at.wallId && box.level === at.level)?.exterior
    const ids = run && state ? wallRun(state, at.wallId) : [at.wallId]
    return boxes.filter(
      (box) => box.level === at.level && ids.includes(box.wallId ?? '') && (held || box.exterior === outer),
    )
  }
  const moving = held?.kind === 'wall' ? marked({ wallId: held.id, level: held.level }, true) : []
  const hovered =
    onPress && over && !held ? marked(over, whole && over.face === 'outside') : []
  const unit = held?.kind === 'opening' ? openings.find((one) => one.openingId === held.id) : undefined

  return (
    <>
      {boxes.map((box) => {
        const { finish, exterior } = box
        const inside = finish?.insideColor ?? look.insideColor
        // A painted wall wins over the house, field by field. A wall between
        // two rooms is painted on both sides: the cladding is for outdoors.
        const material = (finish?.material ?? (exterior ? look.wall : 'paint')) as WallMaterial
        const lifts = held?.kind === 'wall' && moving.includes(box)
        return (
          <PatternedBox
            key={box.id}
            box={box}
            pattern={(WALL_FINISH[material] ?? WALL_FINISH.paint).pattern}
            color={finish?.color ?? (exterior ? look.wallColor : inside)}
            insideColor={inside}
            handlers={
              onPress
                ? {
                    onClick: (event) => {
                      if (event.delta > CLICK_SLOP) return
                      const hit = hitOf(box, event)
                      if (!hit) return
                      event.stopPropagation()
                      // The tint would hide the colour just put on.
                      setOver(null)
                      onPress(hit, { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY })
                    },
                    onPointerDown: (event) => {
                      if (lifts && hitOf(box, event)) grab?.(event)
                    },
                    onPointerMove: (event) => {
                      if (event.nativeEvent.buttons) return
                      const hit = hitOf(box, event)
                      if (!hit) return
                      event.stopPropagation()
                      const { target } = event.nativeEvent
                      if (target instanceof HTMLElement) target.style.cursor = lifts ? 'grab' : 'pointer'
                      setOver((now) =>
                        now?.wallId === hit.wallId && now.level === hit.level && now.face === hit.face ? now : hit,
                      )
                    },
                    onPointerOut: (event) => {
                      setOver((now) => (now?.wallId === box.wallId ? null : now))
                      const { target, buttons } = event.nativeEvent
                      if (!buttons && target instanceof HTMLElement) target.style.cursor = ''
                    },
                  }
                : undefined
            }
          />
        )
      })}
      {hovered.map((box) => (
        <Mark key={`${box.id}-over`} box={box} faint />
      ))}
      {moving.map((box) => (
        <Mark key={`${box.id}-held`} box={box} />
      ))}
      {unit && <Mark box={{ ...unit, length: unit.width, thickness: unit.wallThickness + 0.08 }} />}
    </>
  )
}
