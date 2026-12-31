import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { DrawFixture, FixtureKind, Point } from '../drawing/types'
import type { Bounds } from '../drawing/building3d'
import { LEVEL_HEIGHT } from '../drawing/building3d'
import { fixtureSpec } from '../drawing/fixtures'
import { pointInPolygon } from '../drawing/rooms'
import { snapToGrid } from '../drawing/geometry'
import { CLICK_SLOP } from './interact'
import { GhostPiece, type Resting } from './Furniture'

/** Angle down from straight above that shows a whole room over its walls. */
const LOOKING_IN = 0.65

const within = (at: Point, box: Bounds | null | undefined) =>
  !!box && at.x > box.minX && at.x < box.maxX && at.y > box.minZ && at.y < box.maxZ

/**
 * Puts a piece from the menu into the 3D house: it follows the pointer, and a
 * press that did not turn the camera sets it down.
 *
 * It lands on the top storey on show. Things of the garden go to the ground
 * whatever is on show, and panels to the roof.
 */
export function Placer({
  kind,
  centre,
  raise,
  standing,
  eaves,
  footprints,
  rest,
  controls,
  settle,
  onPlace,
}: {
  kind: FixtureKind
  /** What the scene was shifted by to stand on the origin. */
  centre: [number, number, number]
  raise: number
  /** The ground floor and the porches on it: what goes up with a raised house. */
  standing: Point[][]
  eaves: number
  footprints: (Bounds | null)[]
  rest: (fixture: DrawFixture, level: number) => Resting | null | undefined
  controls: React.RefObject<OrbitControls | null>
  /** Where it would end up if set down there. */
  settle: (fixture: DrawFixture, level: number) => DrawFixture
  onPlace: (kind: FixtureKind, at: Point, level: number) => void
}) {
  const { camera, gl } = useThree()
  const [spot, setSpot] = useState<{ at: Point; level: number } | null>(null)
  const press = useRef<{ x: number; y: number; id: number } | null>(null)
  const ray = useMemo(() => new THREE.Raycaster(), [])

  // From near the ground the floor is a sliver behind the front wall, so for a
  // piece that goes indoors the camera rises, keeping its side and distance.
  // It never comes down by itself, and any press on the view stops it.
  const { group: family } = fixtureSpec(kind)
  const rising = useRef(false)
  useEffect(() => {
    rising.current = family !== 'garden' && family !== 'outdoor' && kind !== 'solar'
  }, [family, kind])
  useFrame((_, passed) => {
    const target = controls.current?.target
    if (!rising.current || !target) return
    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target))
    if (from.phi <= LOOKING_IN + 0.01) {
      rising.current = false
      return
    }
    from.phi = Math.max(LOOKING_IN, THREE.MathUtils.damp(from.phi, LOOKING_IN - 0.05, 4, Math.min(passed, 0.05)))
    camera.position.setFromSpherical(from).add(target)
  })

  useEffect(() => {
    const canvas = gl.domElement
    const { group } = fixtureSpec(kind)
    const top = Math.max(0, footprints.length - 1)

    /** Where the pointer meets a level surface, on the plan's grid. */
    const meet = (event: PointerEvent, height: number): Point | null => {
      const box = canvas.getBoundingClientRect()
      ray.setFromCamera(
        new THREE.Vector2(
          ((event.clientX - box.left) / box.width) * 2 - 1,
          1 - ((event.clientY - box.top) / box.height) * 2,
        ),
        camera,
      )
      const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3())
      // Near the horizon a pixel is a street away.
      if (!hit || hit.distanceTo(camera.position) > 120) return null
      return snapToGrid({ x: hit.x + centre[0], y: hit.z + centre[2] })
    }

    const find = (event: PointerEvent): { at: Point; level: number } | null => {
      if (kind === 'solar') {
        const at = meet(event, raise + eaves + 0.4)
        return at && within(at, footprints[top]) ? { at, level: top } : null
      }
      const outside = group === 'garden' || group === 'outdoor'
      const level = group === 'garden' ? 0 : top
      const onFloor = meet(event, raise + level * LEVEL_HEIGHT)
      // Balconies and columns belong on the edge of a storey or beyond it.
      const stands = (at: Point) => standing.some((one) => pointInPolygon(at, one))
      if (onFloor && (group === 'structure' || (level > 0 || !outside ? within(onFloor, footprints[level]) : stands(onFloor)))) {
        return { at: onFloor, level }
      }
      if (level > 0 && !outside) return null
      const onPorch = level > 0 ? meet(event, raise) : null
      if (onPorch && !within(onPorch, footprints[0]) && stands(onPorch)) return { at: onPorch, level: 0 }
      const onGround = meet(event, 0)
      return onGround && !stands(onGround) ? { at: onGround, level: 0 } : null
    }

    const show = (event: PointerEvent) => {
      const next = find(event)
      setSpot((now) =>
        now && next && now.level === next.level && now.at.x === next.at.x && now.at.y === next.at.y ? now : next,
      )
      return next
    }
    const move = (event: PointerEvent) => {
      if (!event.buttons) show(event)
    }
    const down = (event: PointerEvent) => {
      rising.current = false
      // A second finger is a pinch.
      press.current = event.isPrimary && event.button === 0 ? { x: event.clientX, y: event.clientY, id: event.pointerId } : null
    }
    const up = (event: PointerEvent) => {
      const from = press.current
      press.current = null
      if (!from || from.id !== event.pointerId) return
      if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > CLICK_SLOP) return
      const found = show(event)
      if (found) onPlace(kind, found.at, found.level)
    }
    const leave = () => setSpot(null)

    canvas.style.cursor = 'copy'
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointerleave', leave)
    return () => {
      canvas.style.cursor = ''
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointerleave', leave)
    }
  }, [camera, centre, eaves, footprints, gl, kind, onPlace, raise, ray, standing])

  if (!spot) return null
  const { width, depth } = fixtureSpec(kind)
  const ghost = settle({ id: 'ghost', kind, ...spot.at, rotation: 0, width, depth }, spot.level)
  const place = rest(ghost, spot.level)
  return <GhostPiece fixture={ghost} y={place?.y ?? spot.level * LEVEL_HEIGHT + 0.03} up={place?.up} />
}
