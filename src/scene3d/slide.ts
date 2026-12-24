import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'

/** Below this many pixels a metre, a wall seen head-on would fly off at a touch. */
const SLOWEST = 28

/**
 * Drags something along one line of the plan. The pointer is read on SCREEN,
 * against the way that line runs there: meeting a plane instead goes wild
 * when the camera looks along it, which it does at the height a house is
 * looked at from.
 */
export function startSlide({
  event,
  axis,
  orbit,
  step,
  onMove,
  onEnd,
}: {
  event: ThreeEvent<PointerEvent>
  axis: { x: number; z: number }
  orbit: { enabled: boolean } | null
  /** Metres between the places it can stop at. */
  step: number
  /** Metres from where it was picked up. */
  onMove: (metres: number) => void
  onEnd: () => void
}): void {
  event.stopPropagation()
  // In this same handler, before the camera's own listener sees a move.
  if (orbit) orbit.enabled = false

  const canvas = event.nativeEvent.target as HTMLElement
  const { width, height } = canvas.getBoundingClientRect()
  const onScreen = (at: THREE.Vector3) => {
    const p = at.project(event.camera)
    return { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height }
  }
  const from = onScreen(event.point.clone())
  const to = onScreen(event.point.clone().add(new THREE.Vector3(axis.x, 0, axis.z)))
  const metre = Math.hypot(to.x - from.x, to.y - from.y)
  const way = metre > 1e-3 ? { x: (to.x - from.x) / metre, y: (to.y - from.y) / metre } : { x: 0, y: -1 }
  const { clientX, clientY, pointerId } = event.nativeEvent
  let last = 0
  canvas.style.cursor = 'grabbing'

  const move = (next: PointerEvent) => {
    if (next.pointerId !== pointerId) return
    const pixels = (next.clientX - clientX) * way.x + (next.clientY - clientY) * way.y
    const metres = Math.round(pixels / Math.max(metre, SLOWEST) / step) * step
    if (metres === last) return
    last = metres
    onMove(metres)
  }
  const end = (next: PointerEvent) => {
    if (next.pointerId !== pointerId) return
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', end)
    window.removeEventListener('pointercancel', end)
    if (orbit) orbit.enabled = true
    canvas.style.cursor = ''
    onEnd()
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', end)
  window.addEventListener('pointercancel', end)
}
