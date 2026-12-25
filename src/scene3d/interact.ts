import { createContext, useContext, useEffect, useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import type { FixtureKind } from '../drawing/types'
import type { OpeningUnit } from '../drawing/building3d'

/** One thing a press can open, shut, or switch on and off. */
export interface Action {
  id: string
  /** i18n keys under `interact`, for what the press would do next. */
  open: string
  shut: string
  /** How it stands until somebody touches it. */
  initially?: boolean
  /** Done instead of opening or shutting, for a press that edits the piece. */
  run?: () => void
}

/** A wall or opening picked up to be moved. */
export interface Held {
  kind: 'wall' | 'opening'
  id: string
  level: number
}

export interface Interaction {
  held?: Held | null
  /** Starts dragging what is held. */
  grab?: (event: ThreeEvent<PointerEvent>) => void
  /** What else a press on a door or window offers while decorating. */
  editOpening?: (unit: OpeningUnit) => Action[]
  /** Undefined until touched. */
  states: Record<string, boolean>
  /**
   * With one action it happens at once; with more, the visitor is asked. A
   * `piece` the shop could sell opens its card instead.
   */
  press: (actions: Action[], at: { x: number; y: number }, piece?: FixtureKind) => void
}

export const InteractionContext = createContext<Interaction>({ states: {}, press: () => {} })

/** A finger or mouse that moved further than this was turning the house. */
export const CLICK_SLOP = 6

/**
 * Whether something solid stands in front of what the pointer hit: a press on
 * the outside of the house must not reach the wardrobe behind the wall. Glass
 * is no obstacle, nor is a wall cut away.
 */
export function isBehind(
  scene: THREE.Scene,
  raycaster: THREE.Raycaster,
  { object: hit, distance }: Pick<THREE.Intersection, 'object' | 'distance'>,
): boolean {
  // Cut away itself: the ray still finds it, and what shows behind it is meant.
  for (let at: THREE.Object3D | null = hit; at; at = at.parent) if (!at.visible) return true
  const front = raycaster.intersectObjects(scene.children, true).find(({ object }) => {
    for (let at: THREE.Object3D | null = object; at; at = at.parent) if (!at.visible) return false
    const material = (object as THREE.Mesh).material
    return !(Array.isArray(material) ? material[0] : material)?.transparent
  })
  return front !== undefined && front.distance < distance - 0.05
}

/** Pointer handlers for something that opens. */
export function usePress(): (actions: Action[], piece?: FixtureKind) => {
  onClick: (event: ThreeEvent<MouseEvent>) => void
  onPointerOver: (event: ThreeEvent<PointerEvent>) => void
  onPointerOut: () => void
} {
  const { press } = useContext(InteractionContext)
  const { gl, scene, raycaster } = useThree()

  // Taken away with the pointer on it, it would leave the hand behind.
  useEffect(() => {
    const canvas = gl.domElement
    return () => {
      canvas.style.cursor = ''
    }
  }, [gl])

  return (actions, piece) => ({
    onClick: (event) => {
      if (event.delta > CLICK_SLOP || isBehind(scene, raycaster, event)) return
      event.stopPropagation()
      press(actions, { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY }, piece)
    },
    onPointerOver: (event) => {
      // Buttons down: the house is being turned, or a piece dragged.
      if (event.nativeEvent.buttons || isBehind(scene, raycaster, event)) return
      event.stopPropagation()
      gl.domElement.style.cursor = 'pointer'
    },
    onPointerOut: () => {
      if (gl.domElement.style.cursor === 'pointer') gl.domElement.style.cursor = ''
    },
  })
}

/** Eases a value towards `target`, handing it to `apply` on every step. */
export function useGlide(target: number, apply: (at: number) => void): void {
  const at = useRef(target)
  const latest = useRef(apply)
  useLayoutEffect(() => {
    latest.current = apply
    apply(at.current)
  })
  useFrame((_, passed) => {
    if (at.current === target) return
    const next = THREE.MathUtils.damp(at.current, target, 6, Math.min(passed, 0.05))
    at.current = Math.abs(next - target) < 0.002 ? target : next
    latest.current(at.current)
  })
}
