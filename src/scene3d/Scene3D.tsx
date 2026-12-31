import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas } from '@react-three/fiber'
import { useTheme } from '@mui/material/styles'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Button from '@mui/material/Button'
import Paper from '@mui/material/Paper'
import Typography from '@mui/material/Typography'
import { PieceCard } from '../ui/PieceCard'
import { Placer } from './Placer'
import type { FixtureKind } from '../drawing/types'
import { isHinged } from '../drawing/state'
import { useTranslation } from 'react-i18next'
import { InteractionContext, type Action, type Held, type Interaction } from './interact'
import { WallsView, type WallHit } from './Walls'
import { WallEdges } from './Edges'
import { startSlide } from './slide'
import { wallNormal, wallRun } from '../drawing/wallEdit'
import { extend, useFrame, useThree, type ThreeElement } from '@react-three/fiber'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { DrawFixture } from '../drawing/types'
import { fixtureSpec, isOnRoof } from '../drawing/fixtures'
import { hung } from '../drawing/hanging'
import type { SurfacePattern } from '../drawing/materials'
import {
  LEVEL_HEIGHT,
  WALL_HEIGHT,
  SLAB_THICKNESS,
  buildBuilding3D,
  drivewayBoxes,
  steppedRoof,
  entryPathBoxes,
  type Building3D,
  type FloorPlan,
} from '../drawing/building3d'
import {
  EAVES_OVERHANG,
  buildRoof,
  riseFor,
  ridgeRunsAlongX,
  type RoofBounds,
  type EavesDepth,
  type RoofPitch,
  type RoofShape,
} from '../drawing/roof'
import {
  ROOF_FINISH,
  TRIM_SURFACE,
  WALL_FINISH,
  type FrameMaterial,
  type RoofMaterial,
  type WallMaterial,
} from '../drawing/materials'
import {
  PatternedBox,
  usePlaneGeometry,
  useRoofGeometry,
  scaleUv,
  type CutTag,
  useShared,
  useSolid,
} from './Surfaces'
import { useMoveKeys } from '../ui/useMoveKeys'
import { hidingWalls, pieceHides, poseFor, spotsIn, type InsideView, type Pose } from './inside'
import { tilesAcross } from './textures'
import { ContactShade, GrassTufts } from './Foliage'
import { isBathroom, pointInPolygon } from '../drawing/rooms'
import { EXTERIOR_WALL_THICKNESS } from '../drawing/wallOutline'
import { OpeningsView, type Rake } from './Openings'
import { FurnitureView, type Resting } from './Furniture'
import { useGroundMaterial } from './Garden'
import { SteppedRoof } from './FlatRoof'
import { LoftBeams, LoftFlues, LoftGables, LoftRails } from './Loft'
import { floorHoles, holeOutline } from '../drawing/stairs'
import type { ShellLook } from './Balcony'
import { useFixtureDrag } from './useFixtureDrag'
import type { Point } from '../drawing/types'
import { TREAD, cornersOf, entryFlights, isPlatform, outlineOr, stepsUp } from '../drawing/raised'
import { NightSky, Planting, SUN_DIRECTION, SkyDome, SkyEnvironment } from './Scenery'
import {
  EntrySteps,
  Fence,
  GarageRamps,
  Piers,
  RAISE_HEIGHTS,
  PlantingBeds,
  RaisedSkirt,
  WallLights,
  type RaiseHeight,
} from './SitePieces'

export { warmDefaultPatterns } from './textures'

extend({ OrbitControls })

declare module '@react-three/fiber' {
  interface ThreeElements {
    orbitControls: ThreeElement<typeof OrbitControls>
  }
}

export interface Building3DOptions {
  roof: RoofShape
  pitch: RoofPitch
  /** 1 or 2 — a second storey repeats the same plan above the first. */
  wall: WallMaterial
  wallColor: string
  frame: FrameMaterial
  roofMaterial: RoofMaterial
  roofColor: string
  /** Lift the roof off, to look inside at the rooms. */
  showRoof: boolean
  furniture: boolean
  /** Trees and shrubs round the plot. */
  scenery: boolean
  /** How far the roof runs past the walls; `flush` is the Nordic archetype. */
  eaves: EavesDepth
  /** One colour for every room side, unless a wall was painted its own. */
  insideColor: string
  /** Lifts the floor clear of the ground, on piers, with steps to each door. */
  raise: RaiseHeight
  /** Sheer curtains inside the glazing. */
  curtains: boolean
  /** Sconces either side of each exterior door. */
  wallLights: boolean
  /** A dark slatted fence round the plot. */
  fence: boolean
  /** A gable in a different finish from the walls — a timber gable end. */
  gableWall?: WallMaterial
  gableColor?: string
  /** After dark: moonlight, stars, and the lamps on in the house. */
  night: boolean
  /** With `night`: just after sunset instead, the lamps on and the sky still light. */
  dusk?: boolean
  /** Chippings round the house, or grass up to its walls. */
  yard?: 'gravel' | 'lawn'
}

/**
 * Tells the page the house is actually on screen.
 *
 * The second frame, not the first: materials compile and textures upload
 * during the first one, so a loading cover removed on frame 1 uncovers a
 * canvas that is still blank.
 */
function FirstFrame({ onReady }: { onReady?: () => void }) {
  const seen = useRef(0)
  const told = useRef(false)

  useFrame(() => {
    if (told.current) return
    seen.current += 1
    if (seen.current < 2) return
    told.current = true
    onReady?.()
  })

  return null
}

/**
 * Where to stand.
 *
 * With the roof off the camera has to be much higher, and that is not a
 * matter of taste: at the ~29 degrees that reads best for the outside of the
 * house, a 2.7 m wall hides nearly 5 m of floor behind it — more than the
 * depth of most of these plans, so the furniture inside is drawn and then
 * completely hidden by the near wall. Steeper than 60 degrees leaves under a
 * metre of floor in shadow of each wall, which is what makes a cutaway
 * readable.
 */
function cameraFor(span: number, eaves: number, cutaway: boolean): [number, number, number] {
  // An upright phone sees half as much across, so stand further back.
  const back = window.innerWidth < window.innerHeight ? 1.6 : 1
  return cutaway
    ? [span * 0.6 * back, eaves + span * 1.9 * back, span * 0.8 * back]
    : // Just under the eaves, near where a photographer would stand: from
      // higher up a house is mostly roof and reads as a model on a table. It
      // also keeps the sky in the frame, which goes once the camera looks
      // down by more than half its 45-degree view.
      [span * 1.15 * back, eaves * 0.7 + span * 0.18 * back, span * 1.55 * back]
}

/** Whether an inside wall hides the piece from someone looking down at it from `angle`. */
function wallHides(fixture: DrawFixture, floor: FloorPlan, angle: number, pitch: number): boolean {
  // From low on its front, so what clears the wall is most of the piece.
  const reach = (WALL_HEIGHT - 0.3) / Math.tan(pitch)
  const from = {
    x: fixture.x - Math.sin(fixture.rotation) * (fixture.depth / 2),
    y: fixture.y + Math.cos(fixture.rotation) * (fixture.depth / 2),
  }
  const ray = { x: -Math.sin(angle) * reach, y: Math.cos(angle) * reach }
  return floor.state.walls.some((wall) => {
    // The outside ones are taken away as the camera turns.
    if (floor.exteriorWallIds.has(wall.id)) return false
    const a = floor.state.nodes[wall.a]
    const b = floor.state.nodes[wall.b]
    if (!a || !b) return false
    const run = { x: b.x - a.x, y: b.y - a.y }
    const cross = ray.x * run.y - ray.y * run.x
    if (Math.abs(cross) < 1e-6) return false
    const gap = { x: a.x - from.x, y: a.y - from.y }
    const along = (gap.x * run.y - gap.y * run.x) / cross
    const across = (gap.x * ray.y - gap.y * ray.x) / cross
    return along > 0 && along < 1 && across >= 0 && across <= 1
  })
}

/** Close in on one piece, from in front of it, or from the side if a wall is in the way. */
function cameraOn(fixture: DrawFixture, floor: FloorPlan, indoors: boolean, room?: number): [number, number, number] {
  const back = window.innerWidth < window.innerHeight ? 1.4 : 1
  const size = Math.max(fixture.width, fixture.depth)
  // `room` is how much of the canvas's height the piece may fill: at 45
  // degrees the view is 0.83 of the distance tall.
  const distance = room ? Math.max(3.2, (size * 1.5) / (0.83 * room)) : (4 + size * 1.3) * back
  // Indoors it has to look down over the walls; see `cameraFor`.
  const pitch = THREE.MathUtils.degToRad(indoors ? 54 : 32)
  const flat = distance * Math.cos(pitch)
  // A piece's back is at its -depth, so this is out from its front.
  const turns = [0, 30, -30, 45, -45, 60, -60].map((degrees) => fixture.rotation + THREE.MathUtils.degToRad(degrees))
  const clear = indoors ? turns.find((turn) => !wallHides(fixture, floor, turn, pitch)) : undefined
  const angle = clear ?? fixture.rotation
  return [-Math.sin(angle) * flat, distance * Math.sin(pitch), Math.cos(angle) * flat]
}

/** Where the camera opens instead, when one piece is what was asked for. */
interface Close {
  id: string
  target: [number, number, number]
  position: [number, number, number]
}

/** A piece to go to, from the price menu. */
export interface PieceView {
  level: number
  /** Itself, not its id: one that has been left out is no longer in the house. */
  fixture: DrawFixture
  token: number
  /** Where the menus leave the house in view, in pixels of the canvas. */
  clear: () => { x: number; y: number; w: number; h: number } | null
}

/** Seconds to get into a room. */
const FLIGHT = 0.9

/** A pose, and how far off the middle of the canvas its target should come out. */
type Aim = Pose & { shift?: THREE.Vector2 }

const CENTRED = new THREE.Vector2()

/** What a drag does: turn round the house, or slide the picture. The other is on the right button. */
const TURNING = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
const SLIDING = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
const TURNING_TOUCH = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
const SLIDING_TOUCH = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }

/** Free orbit here — unlike the locked top-down plan view. */
function Orbit({
  target,
  span,
  eaves,
  cutaway,
  resetToken,
  close,
  inside,
  controls,
  zoomRef,
  slide,
}: {
  /** A drag slides the picture instead of turning round the house. */
  slide: boolean
  close: Close | null
  /** The room to stand over; null goes back to where the camera was before. */
  inside: { token: string; pose: (camera: THREE.PerspectiveCamera) => Aim } | null
  target: [number, number, number]
  span: number
  eaves: number
  cutaway: boolean
  /** Bumped to put the camera back where it opened. */
  resetToken: number
  /** Handed out so a furniture drag can switch the camera off imperatively. */
  controls?: React.RefObject<OrbitControls | null>
  zoomRef?: React.RefObject<((factor: number) => void) | null>
}) {
  const { camera, gl, size } = useThree()
  // Looking into a storey leaves out the ones above, which lowers the middle
  // of the house. That is not where to come back to, so it waits outside.
  const [aim, setAim] = useState(target)
  if (!inside && aim.some((value, i) => value !== target[i])) setAim(target)
  // Kept as its own stable ref and the outside one is MIRRORED onto it: a
  // `controls ?? own` expression is a fresh value every render, which makes
  // the effect below depend on something that always changes.
  const ref = useRef<OrbitControls>(null)

  /** On its way somewhere, rather than being there at once: it shows where the room is. */
  const flight = useRef<{ from: Pose; to: Pose; done: number; turn: [THREE.Vector2, THREE.Vector2] } | null>(null)
  /** Where the target is drawn, in pixels from the middle. */
  const shift = useRef(new THREE.Vector2())
  const drawn = useRef('')
  /** Where it was before going inside. */
  const outside = useRef<Pose | null>(null)

  useFrame((_, delta) => {
    const controls = ref.current
    if (!controls) return
    const flying = flight.current
    if (flying) {
      flying.done = Math.min(1, flying.done + Math.min(delta, 0.25) / FLIGHT)
      const eased = THREE.MathUtils.smootherstep(flying.done, 0, 1)
      camera.position.lerpVectors(flying.from.position, flying.to.position, eased)
      controls.target.lerpVectors(flying.from.target, flying.to.target, eased)
      shift.current.lerpVectors(...flying.turn, eased)
      if (flying.done === 1) flight.current = null
    }
    // The menus cover part of the canvas, so its middle is not the middle of
    // what can be seen. The picture is slid over rather than the target
    // moved: the camera still turns round the piece.
    const { x, y } = shift.current
    const now = `${x},${y},${size.width},${size.height}`
    if (now !== drawn.current) {
      drawn.current = now
      const lens = camera as THREE.PerspectiveCamera
      if (x === 0 && y === 0) lens.clearViewOffset()
      else lens.setViewOffset(size.width, size.height, -x, -y, size.width, size.height)
    }
    // Damping would carry on a turn that the flight has replaced.
    controls.enableDamping = !flying
    controls.update()
    // Slid down past the ground, there would be nothing left to see.
    if (controls.target.y < 0) {
      camera.position.y -= controls.target.y
      controls.target.y = 0
    }
  })

  const went = useRef<string | null>(null)
  useEffect(() => {
    const controls = ref.current
    const token = inside?.token ?? null
    if (!controls || went.current === token) return
    went.current = token
    const here: Pose = { position: camera.position.clone(), target: controls.target.clone() }
    let to: Aim | null
    if (inside) {
      // On the way back out already: that is still where outside is.
      outside.current ??= flight.current?.to ?? here
      to = inside.pose(camera as THREE.PerspectiveCamera)
    } else {
      to = outside.current
      outside.current = null
    }
    if (!to) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    flight.current = { from: here, to, done: still ? 1 : 0, turn: [shift.current.clone(), to.shift ?? CENTRED] }
  }, [inside, camera])

  // Taking the roof off or putting it back leaves the camera where it is.

  // The toolbar's zoom: nearer or further along the line of sight.
  useEffect(() => {
    if (!zoomRef) return
    zoomRef.current = (factor) => {
      const target = ref.current?.target
      if (!target) return
      flight.current = null
      const offset = camera.position.clone().sub(target)
      const distance = Math.min(span * 8, Math.max(span * 0.3, offset.length() * factor))
      camera.position.copy(target).add(offset.setLength(distance))
    }
    return () => {
      zoomRef.current = null
    }
  }, [zoomRef, camera, span])

  // Over the ground, the way the camera faces. Faster from further off.
  useMoveKeys((x, y, seconds) => {
    const target = ref.current?.target
    if (!target) return
    flight.current = null
    const ahead = target.clone().sub(camera.position)
    const far = ahead.length() * 0.6 * seconds
    ahead.setY(0).normalize()
    const by = new THREE.Vector3(-ahead.z * x + ahead.x * y, 0, ahead.x * x + ahead.z * y).multiplyScalar(far)
    if (target.clone().add(by).length() > span * 2) return
    target.add(by)
    camera.position.add(by)
  })

  // The target too, not just the position: panning moves both.
  const lastReset = useRef(resetToken)
  useEffect(() => {
    if (lastReset.current === resetToken) return
    lastReset.current = resetToken
    const controls = ref.current
    if (!controls) return
    flight.current = null
    shift.current.set(0, 0)
    // An orbit still coasting would carry on from the new position. Updating
    // once with damping off spends what is left of it first.
    controls.enableDamping = false
    controls.update()
    camera.position.set(...cameraFor(span, eaves, cutaway))
    controls.target.set(0, eaves * 0.75, 0)
    controls.update()
    controls.enableDamping = true
  }, [resetToken, camera, cutaway, span, eaves])

  // Once per piece: later changes to the house must not pull the view back.
  const closed = useRef<string | null>(null)
  useEffect(() => {
    if (!close || closed.current === close.id || !ref.current) return
    closed.current = close.id
    camera.position.set(...close.position)
    ref.current.target.set(...close.target)
    ref.current.update()
  }, [close, camera])

  return (
    <orbitControls
      ref={(instance: OrbitControls | null) => {
        ref.current = instance
        if (controls) controls.current = instance
      }}
      args={[camera, gl.domElement]}
      target={aim}
      maxPolarAngle={Math.PI / 2.05}
      // Not so far that the house is lost.
      maxTargetRadius={span * 2}
      mouseButtons={slide ? SLIDING : TURNING}
      touches={slide ? SLIDING_TOUCH : TURNING_TOUCH}
      enableDamping
    />
  )
}

/**
 * Turns every triangle to face the way `outward` scores positive.
 *
 * Drawn double-sided either winding looks right, but the shadow bias pushes
 * along the normal: a sheet facing down is pushed under itself and lies in
 * its own shadow.
 */
function faceOut<P extends string, U extends string>(
  positionsKey: P,
  uvsKey: U,
  positions: number[],
  uvs: number[],
  outward: (normal: THREE.Vector3, at: THREE.Vector3) => number,
): Record<P | U, number[]> {
  const p = positions.slice()
  const t = uvs.slice()
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const triangle = new THREE.Triangle(a, b, c)
  const normal = new THREE.Vector3()
  const middle = new THREE.Vector3()
  for (let i = 0; i + 8 < p.length; i += 9) {
    a.fromArray(p, i)
    b.fromArray(p, i + 3)
    c.fromArray(p, i + 6)
    if (outward(triangle.getNormal(normal), triangle.getMidpoint(middle)) >= 0) continue
    c.toArray(p, i + 3)
    b.toArray(p, i + 6)
    const at = (i / 9) * 6
    ;[t[at + 2], t[at + 3], t[at + 4], t[at + 5]] = [t[at + 4], t[at + 5], t[at + 2], t[at + 3]]
  }
  return { [positionsKey]: p, [uvsKey]: t } as Record<P | U, number[]>
}

/** The roof's triangles, resting on the walls. */
function roofMesh(
  bounds: NonNullable<Building3D['bounds']>,
  shape: RoofShape,
  pitch: RoofPitch,
  eaves: number,
  overhang: number,
  extra?: Pick<NonNullable<Parameters<typeof buildRoof>[2]>, 'notch' | 'parts' | 'holes' | 'fascia'>,
) {
  // Rest it on the OUTER face of the walls. From their centreline, the
  // outer half of each wall came up through the slope as a pale stripe.
  const half = EXTERIOR_WALL_THICKNESS / 2
  const grown = (one: RoofBounds) => ({
    minX: one.minX - half,
    maxX: one.maxX + half,
    minZ: one.minZ - half,
    maxZ: one.maxZ + half,
  })
  // A flat one goes a hair above the wall tops, or it would share them.
  return buildRoof(grown(bounds), shape, {
    eaves: shape === 'flat' ? eaves + 0.01 : eaves,
    pitch,
    overhang: Math.max(0.02, overhang - half),
    ...extra,
    parts: extra?.parts?.map(grown),
    notch: extra?.notch && {
      ...extra.notch,
      x: extra.notch.x + (extra.notch.side.x === 'max' ? half : -half),
      z: extra.notch.z + (extra.notch.side.z === 'max' ? half : -half),
    },
  })
}

/** The roof's height and slope over a point, or null past its edge. */
function roofOver(positions: number[], x: number, z: number): Resting | null {
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const down = new THREE.Ray(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0))
  const hit = new THREE.Vector3()
  let best: Resting | null = null
  for (let i = 0; i + 8 < positions.length; i += 9) {
    a.fromArray(positions, i)
    b.fromArray(positions, i + 3)
    c.fromArray(positions, i + 6)
    if (!down.intersectTriangle(a, b, c, false, hit) || (best && best.y >= hit.y)) continue
    const up = new THREE.Triangle(a, b, c).getNormal(new THREE.Vector3())
    best = { y: hit.y, up: up.y < 0 ? up.negate() : up }
  }
  return best
}

function Roof({
  bounds,
  shape,
  pitch,
  eaves,
  material,
  color,
  wall,
  wallColor,
  overhang,
  eavesColor,
  notch,
  parts,
  holes,
  loft,
}: {
  /** Its end walls are drawn with the house, and its edges match the roofing. */
  loft: boolean
  /** Timber under the eaves and along them, for a roof with no gables to put it on. */
  eavesColor?: string
  notch: Building3D['notch']
  parts: Building3D['parts']
  /** Windows cut out of the gables. */
  holes: [number, number, number][][]
  bounds: NonNullable<Building3D['bounds']>
  shape: RoofShape
  pitch: RoofPitch
  eaves: number
  material: RoofMaterial
  color: string
  wall: WallMaterial
  wallColor: string
  overhang: number
}) {
  const mesh = useMemo(
    () => {
      const made = roofMesh(bounds, shape, pitch, eaves, overhang, { notch, parts, holes, fascia: loft ? 0.3 : undefined })
      const x = (bounds.minX + bounds.maxX) / 2
      const z = (bounds.minZ + bounds.maxZ) / 2
      return {
        ...made,
        ...faceOut('positions', 'uvs', made.positions, made.uvs, (n) => n.y),
        ...faceOut('fascia', 'fasciaUvs', made.fascia, made.fasciaUvs, (n, at) => n.x * (at.x - x) + n.z * (at.z - z)),
        ...faceOut('gables', 'gableUvs', made.gables, made.gableUvs, (n, at) => n.x * (at.x - x) + n.z * (at.z - z)),
      }
    },
    [bounds, shape, pitch, eaves, overhang, notch, parts, holes, loft],
  )

  // The metal turned down over the top of the boards, all round a lean-to or a metal gable over planks.
  const capped = overhang > 0.05 && (shape === 'shed' || (shape === 'gable' && material === 'metal' && wall === 'plank'))
  const cap = useMemo(() => {
    if (!capped) return null
    const { fascia, fasciaUvs } = roofMesh(bounds, shape, pitch, eaves + 0.005, overhang + 0.015, { fascia: 0.12 })
    return { fascia, fasciaUvs }
  }, [capped, bounds, shape, pitch, eaves, overhang])

  const roofPattern = ROOF_FINISH[material].pattern
  const wallPattern = WALL_FINISH[wall].pattern

  const surface = useRoofGeometry(mesh.positions, mesh.uvs, roofPattern)
  // The fascia takes the painted trim, which carries no pattern, so its UVs
  // are scaled against 'paint' only to keep one code path.
  const fascia = useRoofGeometry(mesh.fascia, mesh.fasciaUvs, 'paint')
  const capping = useRoofGeometry(cap?.fascia ?? [], cap?.fasciaUvs ?? [], 'paint')
  const capColour = useSolid({ color, roughness: 0.45, metalness: 0.3 }, { side: THREE.DoubleSide })
  const gables = useRoofGeometry(mesh.gables, mesh.gableUvs, wallPattern)

  const roofing = useShared(roofPattern, color, THREE.DoubleSide)
  const gableSkin = useShared(wallPattern, wallColor, THREE.DoubleSide)
  const trim = useSolid(loft || eavesColor ? { ...TRIM_SURFACE, color: loft ? color : eavesColor! } : TRIM_SURFACE, { side: THREE.DoubleSide })
  const pale = useSolid(TRIM_SURFACE, { side: THREE.DoubleSide })
  const boards = useShared(loft ? 'woodUpright' : 'woodLap', loft ? '#C9A276' : (eavesColor ?? '#C9A276'), THREE.DoubleSide)

  return (
    <>
      <mesh geometry={surface} material={roofing} castShadow receiveShadow />
      {/* Lined underneath: from below, bare tiles made the eaves a black hole. */}
      {shape !== 'flat' && <mesh geometry={surface} material={loft || eavesColor ? boards : pale} position={[0, -0.03, 0]} />}
      <mesh geometry={fascia} material={trim} castShadow receiveShadow />
      {capped && <mesh geometry={capping} material={capColour} castShadow />}
      {!loft && mesh.gables.length > 0 && <mesh geometry={gables} material={gableSkin} castShadow />}
    </>
  )
}

/**
 * A storey's floor as a shape with the voids cut out of it.
 *
 * A plain `planeGeometry` cannot have a hole, so the slab is a `THREE.Shape`
 * of the footprint with one `Path` per void. Built in the XY plane and then
 * laid flat by the mesh's rotation, the way `planeGeometry` already is.
 */
function useFloorGeometry(
  width: number,
  depth: number,
  centreX: number,
  centreZ: number,
  voids: DrawFixture[],
  outline?: Point[],
) {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape()
    if (outline) {
      shape.setFromPoints(outline.map((p) => new THREE.Vector2(p.x - centreX, centreZ - p.y)))
    } else {
      shape.moveTo(-width / 2, -depth / 2)
      shape.lineTo(width / 2, -depth / 2)
      shape.lineTo(width / 2, depth / 2)
      shape.lineTo(-width / 2, depth / 2)
    }
    shape.closePath()

    // The shape is laid flat with -y towards the viewer, so plan y is negated.
    // Held just inside the slab: a hole running over its edge cannot be cut.
    const hold = (value: number, half: number) => Math.min(half - 0.01, Math.max(0.01 - half, value))
    for (const cut of voids) {
      const path = new THREE.Path()
      holeOutline(cut).forEach((p, i) => {
        const x = hold(p.x - centreX, width / 2)
        const y = -hold(p.y - centreZ, depth / 2)
        if (i === 0) path.moveTo(x, y)
        else path.lineTo(x, y)
      })
      path.closePath()
      shape.holes.push(path)
    }

    // A shape's UVs are its own metres.
    const geom = new THREE.ShapeGeometry(shape)
    scaleUv(geom, ...tilesAcross('floorWood', 1, 1))
    return geom
  }, [width, depth, centreX, centreZ, voids, outline])

  useEffect(() => () => geometry.dispose(), [geometry])
  return geometry
}

/**
 * The timber lining under the roof over the porch.
 *
 * It is drawn over exactly the part of the footprint that is roofed but is
 * NOT a room — which, for a plan with `openEnd`, is precisely the covered
 * bay. No new data was needed to find it: a porch is already defined as the
 * bay left out of the room list, and the rooms are cut out of the sheet as
 * holes, the same way a floor void is cut out of the slab.
 *
 * That warm lit reveal is most of what the reference render's entrance is,
 * and it only shows where you can actually see up into the roof.
 */
function PorchSoffit({
  bounds,
  rooms,
  y,
  pattern,
  color,
}: {
  bounds: Building3D['bounds']
  rooms: { polygon: { x: number; y: number }[] }[]
  y: number
  pattern: SurfacePattern
  color: string
}) {
  const material = useShared(pattern, color, THREE.DoubleSide)

  const geometry = useMemo(() => {
    if (!bounds) return null
    const width = bounds.maxX - bounds.minX
    const depth = bounds.maxZ - bounds.minZ
    const centreX = (bounds.minX + bounds.maxX) / 2
    const centreZ = (bounds.minZ + bounds.maxZ) / 2

    const shape = new THREE.Shape()
    shape.moveTo(-width / 2, -depth / 2)
    shape.lineTo(width / 2, -depth / 2)
    shape.lineTo(width / 2, depth / 2)
    shape.lineTo(-width / 2, depth / 2)
    shape.closePath()

    let cut = 0
    for (const room of rooms) {
      if (room.polygon.length < 3) continue
      const path = new THREE.Path()
      room.polygon.forEach((point, i) => {
        const x = point.x - centreX
        const z = centreZ - point.y // laid flat, the shape's y runs the other way
        if (i === 0) path.moveTo(x, z)
        else path.lineTo(x, z)
      })
      path.closePath()
      shape.holes.push(path)
      cut++
    }
    // Every bit of the footprint is a room: there is no porch, so there is
    // nothing to line. Drawing it anyway would put a timber sheet across
    // every ceiling and block the cutaway.
    if (cut > 0 && shape.holes.length === rooms.length && rooms.length > 0) {
      const area = width * depth
      const roomArea = rooms.reduce((sum, room) => sum + Math.abs(shoelace(room.polygon)), 0)
      if (area - roomArea < 0.25) return null
    }
    return new THREE.ShapeGeometry(shape)
  }, [bounds, rooms])

  useEffect(() => () => geometry?.dispose(), [geometry])
  if (!geometry || !bounds) return null

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[
        (bounds.minX + bounds.maxX) / 2,
        y,
        (bounds.minZ + bounds.maxZ) / 2,
      ]}
      geometry={geometry}
      material={material}
      receiveShadow
    />
  )
}

/** Twice the signed area of a polygon — the shoelace sum. */
function shoelace(polygon: { x: number; y: number }[]): number {
  let total = 0
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    total += a.x * b.y - b.x * a.y
  }
  return total / 2
}

/** One storey's slab, with its voids cut out. */
function FloorSlab({
  width,
  depth,
  centreX,
  centreZ,
  y,
  material,
  voids,
  underside,
  outline,
}: {
  /** For a storey that is not a rectangle. */
  outline?: Point[]
  width: number
  depth: number
  centreX: number
  centreZ: number
  y: number
  material: THREE.Material
  voids: DrawFixture[]
  /** The ceiling of the storey below. Left out for the ground slab. */
  underside?: THREE.Material
}) {
  const geometry = useFloorGeometry(width, depth, centreX, centreZ, voids, outline)
  const body = useMemo(
    () =>
      new THREE.ExtrudeGeometry(geometry.parameters.shapes, {
        depth: SLAB_THICKNESS,
        bevelEnabled: false,
      }),
    [geometry],
  )
  useEffect(() => () => body.dispose(), [body])
  return (
    <>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[centreX, y, centreZ]}
        geometry={geometry}
        material={material}
        receiveShadow
      />
      {underside && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[centreX, y - 0.01 - SLAB_THICKNESS, centreZ]}
          geometry={body}
          material={underside}
          receiveShadow
        />
      )}
    </>
  )
}

/** Generous, because the render's chippings run well past the building. */
const APRON = 2.6

function yardOf(bounds: NonNullable<Building3D['bounds']>) {
  return {
    minX: bounds.minX - APRON,
    maxX: bounds.maxX + APRON,
    minZ: bounds.minZ - APRON,
    maxZ: bounds.maxZ + APRON,
  }
}

/**
 * Tiled floors: rooms named as bathrooms, and the garage. By name and not by
 * what stands in them, or setting a toilet down would relay the whole floor.
 */
function HardFloors({
  floor,
  level,
  y,
  openings,
}: {
  floor: FloorPlan | undefined
  level: number
  y: number
  openings: Building3D['openings']
}) {
  const tile = useShared('paving', '#DAD7D0')
  const geometry = useMemo(() => {
    const wet = (floor?.state.roomLabels ?? []).filter(({ name }) => isBathroom(name))
    const garages = level > 0 ? [] : openings
      .filter((unit) => unit.garage && unit.outward && unit.y < LEVEL_HEIGHT)
      .map((unit) => ({ x: unit.x - unit.outward!.x * 0.6, y: unit.z - unit.outward!.z * 0.6 }))
    const marks = [...wet.map(({ x, y: z }) => ({ x, y: z })), ...garages]
    const shapes = (floor?.rooms ?? [])
      .filter(({ polygon }) => marks.some((mark) => pointInPolygon(mark, polygon)))
      .map(({ polygon }) => new THREE.Shape(polygon.map((p) => new THREE.Vector2(p.x, -p.y))))
    if (shapes.length === 0) return null
    const geom = new THREE.ShapeGeometry(shapes)
    scaleUv(geom, ...tilesAcross('paving', 1, 1))
    return geom
  }, [floor, level, openings])

  useEffect(() => () => geometry?.dispose(), [geometry])
  if (!geometry) return null
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} geometry={geometry} material={tile} receiveShadow />
  )
}

/** Ground, paving apron and the floor of each storey. */
function Ground({
  bounds,
  footprints,
  span,
  storeys,
  floors,
  raise,
  openings,
  lawn,
  outlines,
}: {
  outlines: Building3D['outlines']
  bounds: Building3D['bounds']
  lawn: boolean
  openings: Building3D['openings']
  footprints: Building3D['footprints']
  span: number
  storeys: number
  /** Each storey's plan, for the voids cut out of its floor. */
  floors: FloorPlan[]
  /** How far the house stands off the ground; its floors go up with it. */
  raise: number
}) {
  const ground = span * 30
  const grass = useGroundMaterial('grass', '#87A055')
  // The yard in the reference render is pale chippings, not a paved slab —
  // the brick path is the only laid surface on it.
  const paving = useGroundMaterial('gravel', '#E6E2DA')
  const floor = useShared('floorWood', '#C9A67C')
  const ceiling = useShared('paint', '#F4F1EA')
  const terrace = useShared('paving', '#D5D2CB')
  // Only the field is tiled to its size; the apron and the floor slab show
  // one tile across the whole slab, as they always have.
  const field = usePlaneGeometry(ground, ground, 'grass')
  const yardW = (bounds ? bounds.maxX - bounds.minX : 0) + APRON * 2
  const yardD = (bounds ? bounds.maxZ - bounds.minZ : 0) + APRON * 2
  const yard = usePlaneGeometry(yardW, yardD, 'gravel')

  // The ground slab is the ground floor's own. An upper one also covers what
  // is below it, so a set-back storey does not leave rooms open to the sky.
  const slab = (level: number) => {
    const parts = [footprints[level], level > 0 ? footprints[level - 1] : null].filter(
      (part) => part !== null && part !== undefined,
    )
    if (parts.length === 0) return bounds!
    return {
      minX: Math.min(...parts.map((one) => one.minX)),
      maxX: Math.max(...parts.map((one) => one.maxX)),
      minZ: Math.min(...parts.map((one) => one.minZ)),
      maxZ: Math.max(...parts.map((one) => one.maxZ)),
    }
  }
  /**
   * A house that is not a box gets its floors cut to its own outline. Where
   * the storey below reaches further, its top is a terrace.
   */
  const shaped = storeys > 0 && outlines.length === storeys && outlines.every((one) => one !== null) &&
    outlines.some((one, i) => {
      const box = footprints[i]
      return box && one && (box.maxX - box.minX) * (box.maxZ - box.minZ) - Math.abs(shoelace(one)) > 0.05
    })
  const cuts = shaped
    ? outlines.flatMap((outline, level) => [
        { level, outline: outline!, box: footprints[level]!, top: 0.02, material: floor },
        ...(level > 0
          ? [{ level, outline: outlines[level - 1]!, box: footprints[level - 1]!, top: 0.008, material: terrace }]
          : []),
      ])
    : null
  const centreX = bounds ? (bounds.minX + bounds.maxX) / 2 : 0
  const centreZ = bounds ? (bounds.minZ + bounds.maxZ) / 2 : 0

  return (
    <>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[centreX, -0.02, centreZ]}
        // After the pools, which mark out where it is not to be drawn.
        material={grass}
        geometry={field}
        receiveShadow
      />

      {bounds && (
        <>
          {/* Gravelled yard, wider than the house, so it stands in a plot
              rather than on a slab the exact size of itself. */}
          {!lawn && (
            <mesh
              rotation={[-Math.PI / 2, 0, 0]}
              position={[centreX, 0.005, centreZ]}
              material={paving}
              geometry={yard}
              receiveShadow
            />
          )}

          <ContactShade
            area={footprints[0] ?? bounds}
            y={0.012}
          />

          {floors.map((floorPlan, level) => (
            <HardFloors
              key={level}
              floor={floorPlan}
              level={level}
              y={raise + level * LEVEL_HEIGHT + 0.025}
              openings={openings}
            />
          ))}

          {cuts?.map(({ level, outline, box, top, material }) => (
            <FloorSlab
              key={`${level}-${top}`}
              width={box.maxX - box.minX}
              depth={box.maxZ - box.minZ}
              centreX={(box.minX + box.maxX) / 2}
              centreZ={(box.minZ + box.maxZ) / 2}
              outline={outline}
              underside={level > 0 ? ceiling : undefined}
              y={raise + level * LEVEL_HEIGHT + top}
              material={material}
              voids={floorHoles(floors[level]?.state, floors[level - 1]?.state)}
            />
          ))}
          {!cuts && Array.from({ length: storeys }, (_, level) => ({ level, area: slab(level) })).map(
            ({ level, area }) => (
            <FloorSlab
              key={level}
              width={area.maxX - area.minX}
              depth={area.maxZ - area.minZ}
              centreX={(area.minX + area.maxX) / 2}
              centreZ={(area.minZ + area.maxZ) / 2}
              underside={level > 0 ? ceiling : undefined}
              y={raise + level * LEVEL_HEIGHT + 0.02}
              material={floor}
              voids={
                floorHoles(floors[level]?.state, floors[level - 1]?.state)
              }
            />
            ),
          )}
        </>
      )}
    </>
  )
}


/**
 * Takes away the walls standing between the camera and the rooms.
 *
 * With the roof off you are looking into a box, and from any angle two of
 * its sides are in the way. Each shell piece carries the direction it faces;
 * if that is turned towards the camera, it goes. Interior walls and the floor
 * plinth stay, so the plan still reads — it is a cutaway, not a demolition.
 * Looking into a room, `WallEdges` leaves the foot of what goes.
 *
 * One `useFrame` over the group rather than a hook per mesh: there are about
 * ninety of them and they all answer the same question.
 */
function Cutaway({
  active,
  inside,
  floors,
  centre,
  raise,
  children,
}: {
  active: boolean
  /** Looking into one room: walls between rooms go too, if they hide its floor. */
  inside: InsideView | null
  floors: FloorPlan[]
  centre: [number, number, number]
  raise: number
  children: React.ReactNode
}) {
  const group = useRef<THREE.Group>(null)
  const camera = useThree((three) => three.camera)
  const here = useMemo(() => new THREE.Vector3(), [])
  const polygon = inside?.polygon
  /** How tall each piece stands, measured once. */
  const heights = useMemo(() => new WeakMap<THREE.Object3D, number>(), [])
  const spots = useMemo(() => (polygon ? spotsIn(polygon) : []), [polygon])

  useFrame(() => {
    const root = group.current
    if (!root) return

    const base = raise + (inside?.level ?? 0) * LEVEL_HEIGHT
    const room = inside && floors[inside.level]
    const eye = {
      x: camera.position.x + centre[0],
      y: camera.position.z + centre[2],
      up: camera.position.y - base,
    }
    const hiding = active && room ? hidingWalls(room, spots, eye) : null

    root.traverse((object) => {
      const { outward, wallId, level, piece, edge } = object.userData as CutTag
      if (piece) {
        const elsewhere =
          hiding !== null && polygon !== undefined && !(level === inside?.level && pointInPolygon(piece, polygon))
        if (!elsewhere) {
          object.visible = true
          return
        }
        let height = heights.get(object)
        if (height === undefined) {
          const box = new THREE.Box3().setFromObject(object)
          height = box.max.y - box.min.y
          heights.set(object, height)
        }
        object.getWorldPosition(here)
        object.visible = !pieceHides(piece, here.y + height - base, spots, eye)
        return
      }
      if (!outward && !wallId) return
      object.visible = edge ? hiding !== null && isCut(object, outward, wallId, level) : !isCut(object, outward, wallId, level)
    })

    /** Whether a piece of wall, or what is set in it, is in the way. */
    function isCut(object: THREE.Object3D, outward: CutTag['outward'], wallId?: string, level?: number): boolean {
      if (!active) return false
      if (hiding && wallId && level === inside?.level && hiding.has(wallId)) return true
      if (!outward) return false

      object.getWorldPosition(here)
      // The storey under the room is whole: nobody is looking into it. A door's
      // edge stands right on the room's floor, so there is a little give.
      if (hiding && here.y < base - 0.01) return false
      const toCameraX = camera.position.x - here.x
      const toCameraZ = camera.position.z - here.z
      const distance = Math.hypot(toCameraX, toCameraZ) || 1
      const facing = (outward.x * toCameraX + outward.z * toCameraZ) / distance
      // A little past square-on, so a wall seen edge-wise is left standing.
      return facing >= 0.35
    }
  })

  return <group ref={group}>{children}</group>
}


/**
 * The furniture of every storey, draggable while decorating.
 *
 * It is its own component because `useFixtureDrag` needs the Canvas context —
 * the renderer, the camera and the raycaster — and `Scene3D`'s body runs
 * outside it.
 */
function Furnishings({
  floors,
  furniture,
  look,
  rest,
  shown,
  orbit,
  onStart,
  onMove,
  onDrop,
  onTurn,
  onRemove,
}: {
  shown: ShownPiece | null
  onTurn?: (fixtureId: string) => void
  onRemove?: (fixtureId: string) => void
  floors: FloorPlan[]
  furniture: boolean
  look: ShellLook
  rest: (fixture: DrawFixture, level: number) => Resting | null | undefined
  orbit: React.RefObject<OrbitControls | null>
  onStart?: (level: number) => void
  onMove?: (fixtureId: string, point: Point) => void
  onDrop?: (fixtureId: string, point: Point) => void
}) {
  const live = Boolean(onMove && onDrop)
  /** The storey the piece in hand stands on. */
  const level = useRef(0)
  const drag = useFixtureDrag({
    onStart: () => onStart?.(level.current),
    onMove: onMove ?? (() => {}),
    onDrop: onDrop ?? (() => {}),
    orbit,
  })

  return (
    <>
      {floors.map((floor, index) => (
        <FurnitureView
          key={index}
          state={floor.state}
          floor={index * LEVEL_HEIGHT + 0.03}
          level={index}
          below={floors[index - 1]?.state}
          open={index < floors.length - 1}
          furniture={furniture}
          look={look}
          rest={(fixture) => rest(fixture, index)}
          shown={shown?.level === index ? shown.id : undefined}
          drag={
            live
              ? {
                  ...drag,
                  turn: onTurn,
                  remove: onRemove,
                  grab: (...held) => {
                    level.current = index
                    drag.grab(...held)
                  },
                }
              : undefined
          }
        />
      ))}
    </>
  )
}

/** Every light costs every pixel, so a big house lights its largest rooms. */
const MAX_ROOM_LAMPS = 5

/** A warm lamp in each room, for the night view. No shadows: they are fill. */
function RoomLamps({ floors, inside }: { floors: FloorPlan[]; inside: InsideView | null }) {
  const lamps = useMemo(
    () =>
      floors
        .flatMap((floor, level) =>
          (floor.rooms ?? []).map(({ polygon }) => ({
            x: polygon.reduce((sum, p) => sum + p.x, 0) / polygon.length,
            z: polygon.reduce((sum, p) => sum + p.y, 0) / polygon.length,
            y: level * LEVEL_HEIGHT + 2.2,
            area: Math.abs(shoelace(polygon)),
            // The room being looked into is lit however small it is.
            first: level === inside?.level && polygon === inside.polygon ? 1 : 0,
          })),
        )
        .sort((a, b) => b.first - a.first || b.area - a.area)
        .slice(0, MAX_ROOM_LAMPS),
    [floors, inside?.level, inside?.polygon],
  )

  return (
    <>
      {lamps.map((lamp, i) => (
        <pointLight
          key={i}
          position={[lamp.x, lamp.y, lamp.z]}
          color="#FFC98A"
          intensity={6 + Math.min(lamp.area, 30) * 0.4}
          distance={9}
        />
      ))}
    </>
  )
}

/** One piece to open on, by storey: the same id can be on both. */
export interface ShownPiece {
  level: number
  id: string
}

/** The part of the options that is paint. */
export type WallLook = Pick<Building3DOptions, 'wall' | 'wallColor' | 'insideColor'>

export interface WallEditing {
  /** Something is in hand for the walls, so a press uses it. */
  armed: 'paint' | 'opening' | null
  onPaint: (hit: WallHit, wallIds: string[]) => void
  onOpening: (hit: WallHit) => void
  /** A press on a hinged door while another one is in hand. */
  onDoor?: (openingId: string, level: number) => void
  onSlideStart: (level: number) => void
  onSlide: (kind: Held['kind'], id: string, metres: number) => void
  onSlideEnd: () => void
  onRemove: (kind: Held['kind'], id: string, level: number) => void
  /** Opens the colours, to paint walls one at a time. */
  onPickColour: () => void
}

export function Scene3D({
  shown = null,
  piece = null,
  inside = null,
  floors,
  options,
  onReady,
  resetToken = 0,
  slide = false,
  zoomRef,
  onFixtureDragStart,
  onFixtureDrag,
  onFixtureDrop,
  onFixtureTurn,
  onFixtureRemove,
  placing,
  onPlace,
  houseToken = 0,
  edit,
}: {
  /** The camera opens on this piece, and it is marked. */
  shown?: ShownPiece | null
  /** The camera goes to this piece, and it is marked. */
  piece?: PieceView | null
  /** The camera goes into this room, and what hides it is taken away. */
  inside?: InsideView | null
  /** Set while decorating. Without it walls and openings are only to look at. */
  edit?: WallEditing
  /** Changes with the house on screen, which starts with everything shut. */
  houseToken?: number
  /** One entry per storey, ground floor first — each with its own plan. */
  floors: FloorPlan[]
  options: Building3DOptions
  /** Called once the first real frame has been drawn. */
  onReady?: () => void
  /** Bump to send the camera back to its opening position. */
  resetToken?: number
  /** A drag slides the picture instead of turning round the house. */
  slide?: boolean
  /** Filled in with the camera's zoom, for the toolbar. */
  zoomRef?: React.RefObject<((factor: number) => void) | null>
  /**
   * Omit these and the 3D view is only to look at. The start names the storey
   * the piece stands on: a move applies to one floor's plan, so that floor has
   * to be the active one before the first of them.
   */
  onFixtureDragStart?: (level: number) => void
  onFixtureDrag?: (fixtureId: string, point: Point) => void
  onFixtureDrop?: (fixtureId: string, point: Point) => void
  /** Offered when a piece is pressed while decorating. */
  onFixtureTurn?: (fixtureId: string) => void
  onFixtureRemove?: (fixtureId: string) => void
  /** Picked in the menu and waiting to be set down. */
  placing?: FixtureKind | null
  onPlace?: (kind: FixtureKind, at: Point, level: number) => void
}) {
  const { scene: sceneColors } = useTheme()
  const { t } = useTranslation()
  /** What has been opened or switched. Not saved: it is the visitor looking round. */
  const [states, setStates] = useState<Record<string, boolean>>({})
  const [menu, setMenu] = useState<{ actions: Action[]; at: { x: number; y: number }; piece?: FixtureKind } | null>(null)
  const [house, setHouse] = useState(houseToken)
  const [held, setHeld] = useState<Held | null>(null)
  /**
   * The middle of the house as it opened. Kept while it is changed: worked
   * out afresh, moving one wall would shift the whole house under the camera.
   */
  const [anchor, setAnchor] = useState<{ centre: [number, number, number]; span: number } | null>(null)
  if (house !== houseToken) {
    setHouse(houseToken)
    setStates({})
    setMenu(null)
    setHeld(null)
    setAnchor(null)
  }
  if (held && (!edit || edit.armed || placing)) setHeld(null)
  const toggle = useCallback(({ id, initially = false, run }: Action) => {
    if (run) run()
    else setStates((now) => ({ ...now, [id]: !(now[id] ?? initially) }))
  }, [])
  /** The press that sets a piece down is not also a press on the door behind. */
  const placedAt = useRef(0)
  const place = useCallback(
    (kind: FixtureKind, at: Point, level: number) => {
      placedAt.current = performance.now()
      onPlace?.(kind, at, level)
    },
    [onPlace],
  )
  const interaction = useMemo<Interaction>(
    () => ({
      states,
      press: (actions, at, piece) => {
        // Another door in hand takes this one's place.
        const swap = actions.find(({ id }) => id.endsWith('-swap'))
        if (swap && !placing) return swap.run?.()
        if (placing || edit?.armed || performance.now() - placedAt.current < 400) return
        if (actions.length === 1 && !piece) toggle(actions[0])
        else setMenu({ actions, at, piece })
      },
      held,
      grab: (event) => {
        if (!edit || !held) return
        const state = floors[held.level]?.state
        const wallId =
          held.kind === 'wall' ? held.id : state?.openings.find((one) => one.id === held.id)?.wallId
        const normal = state && wallId ? wallNormal(state, wallId) : null
        if (!normal) return
        // A wall moves square to itself, an opening along it.
        const axis = held.kind === 'wall' ? { x: normal.x, z: normal.y } : { x: normal.y, z: -normal.x }
        edit.onSlideStart(held.level)
        startSlide({
          event,
          axis,
          orbit: orbitRef.current,
          step: 0.1,
          onMove: (metres) => edit.onSlide(held.kind, held.id, metres),
          onEnd: edit.onSlideEnd,
        })
      },
      editOpening: edit
        ? (unit) => {
            const what = unit.kind === 'window' ? 'Window' : 'Door'
            const { onDoor } = edit
            if (onDoor && isHinged(unit)) {
              return [{ id: `${unit.id}-swap`, open: 'openDoor', shut: 'shutDoor', run: () => onDoor(unit.openingId, unit.level) }]
            }
            const move: Action[] = unit.fullWall
              ? []
              : [
                  {
                    id: `${unit.id}-move`,
                    open: `move${what}`,
                    shut: `move${what}`,
                    run: () => setHeld({ kind: 'opening', id: unit.openingId, level: unit.level }),
                  },
                ]
            return [
              ...move,
              {
                id: `${unit.id}-remove`,
                open: `remove${what}`,
                shut: `remove${what}`,
                run: () => edit.onRemove('opening', unit.openingId, unit.level),
              },
            ]
          }
        : undefined,
    }),
    [states, toggle, placing, edit, held, floors],
  )
  const orbitRef = useRef<OrbitControls>(null)
  const building = useMemo(
    () => buildBuilding3D(floors, { shape: options.roof, pitch: options.pitch }),
    [floors, options.roof, options.pitch],
  )

  const pressWall = (hit: WallHit, at: { x: number; y: number }) => {
    const state = floors[hit.level]?.state
    if (!edit || !state || placing || performance.now() - placedAt.current < 400) return
    if (edit.armed === 'opening') return edit.onOpening(hit)
    if (edit.armed === 'paint') {
      const { exteriorWallIds } = floors[hit.level]
      // From outside a straight wall is one wall, however many rooms meet it.
      const ids =
        hit.exterior && hit.face === 'outside'
          ? wallRun(state, hit.wallId, (wall) => exteriorWallIds.has(wall.id))
          : [hit.wallId]
      return edit.onPaint(hit, ids)
    }
    const act = (open: string, run: () => void): Action => ({ id: open, open, shut: open, run })
    setMenu({
      at,
      actions: [
        act('paintWall', edit.onPickColour),
        act('moveWall', () => setHeld({ kind: 'wall', id: hit.wallId, level: hit.level })),
        act('removeWall', () => edit.onRemove('wall', hit.wallId, hit.level)),
      ],
    })
  }
  const storeys = Math.max(1, floors.length)

  const middle = useMemo<[number, number, number]>(
    () =>
      building.bounds
        ? [
            (building.bounds.minX + building.bounds.maxX) / 2,
            0,
            (building.bounds.minZ + building.bounds.maxZ) / 2,
          ]
        : [0, 0, 0],
    [building],
  )

  const reach = building.bounds
    ? Math.max(
        building.bounds.maxX - building.bounds.minX,
        building.bounds.maxZ - building.bounds.minZ,
      )
    : 10
  if (!anchor && building.bounds) setAnchor({ centre: middle, span: reach })
  const centre = anchor?.centre ?? middle
  const span = anchor?.span ?? reach

  const { eaves, loft } = building
  /** How tall the house looks: most of a loft is above its eaves. */
  const tall = loft && building.roofBounds
    ? eaves + riseFor(options.pitch, Math.min(
        building.roofBounds.maxX - building.roofBounds.minX,
        building.roofBounds.maxZ - building.roofBounds.minZ,
      ) / 4)
    : eaves
  const { night } = options
  const dusk = night && options.dusk === true
  const lawn = options.yard === 'lawn'
  const raise = RAISE_HEIGHTS[options.raise] ?? 0
  const wallPattern = WALL_FINISH[options.wall].pattern
  // A framed balcony on a flat-roofed house steps the roof behind it.
  const stepped =
    options.roof === 'flat'
      ? steppedRoof(
          floors[floors.length - 1]?.state,
          building.roofBounds,
          eaves,
          EAVES_OVERHANG[options.eaves],
        )
      : null
  const site = floors[0]?.state.fixtures
  /** Everything of the garden's that covers the ground. */
  const covered = useMemo(
    () =>
      (site ?? [])
        .filter((f) => ['pool', 'patio', 'deck', 'steppingStones', 'hedge', 'planterBed', 'veranda', 'porch'].includes(f.kind))
        .map((f) => {
          const c = Math.abs(Math.cos(f.rotation))
          const s = Math.abs(Math.sin(f.rotation))
          const halfX = (f.width * c + f.depth * s) / 2
          const halfZ = (f.width * s + f.depth * c) / 2
          return { minX: f.x - halfX, maxX: f.x + halfX, minZ: f.y - halfZ, maxZ: f.y + halfZ }
        }),
    [site],
  )
  const ownGarden = (site ?? []).some((f) => fixtureSpec(f.kind).group === 'garden')
  /** The ground floor's outline, and those of a porch or veranda built onto it. */
  const base = useMemo(() => outlineOr(building.outlines[0], building.footprints[0]), [building])
  const flights = useMemo(() => entryFlights(building.openings, site ?? [], raise, base), [building, site, raise, base])
  const platforms = useMemo(() => (site ?? []).filter(isPlatform).map(cornersOf), [site])
  const standing = useMemo(() => (base ? [base, ...platforms] : platforms), [base, platforms])
  const paths = useMemo(() => entryPathBoxes(building.openings, raise, covered, flights), [building, raise, covered, flights])
  const drives = useMemo(() => drivewayBoxes(building.openings), [building])
  const laid = useMemo(
    () => [
      ...covered,
      ...[...paths, ...drives].map((box) => {
        const c = Math.abs(Math.cos(box.angle))
        const s = Math.abs(Math.sin(box.angle))
        const halfX = (box.length * c + box.thickness * s) / 2
        const halfZ = (box.length * s + box.thickness * c) / 2
        return { minX: box.x - halfX, maxX: box.x + halfX, minZ: box.z - halfZ, maxZ: box.z + halfZ }
      }),
      ...flights.map(({ x, z, out, width }) => {
        const long = stepsUp(raise) * TREAD
        const halfX = (Math.abs(out.x) * long + Math.abs(out.z) * width) / 2
        const halfZ = (Math.abs(out.z) * long + Math.abs(out.x) * width) / 2
        const [cx, cz] = [x + (out.x * long) / 2, z + (out.z * long) / 2]
        return { minX: cx - halfX, maxX: cx + halfX, minZ: cz - halfZ, maxZ: cz + halfZ }
      }),
    ],
    [paths, drives, covered, flights, raise],
  )
  const slopes = useMemo(
    () =>
      building.roofBounds
        ? roofMesh(building.roofBounds, options.roof, options.pitch, eaves, EAVES_OVERHANG[options.eaves], { notch: building.notch, parts: building.parts }).positions
        : [],
    [building, options.roof, options.pitch, eaves, options.eaves],
  )
  /** Windows running up into a gable: their heads, and the holes for them. */
  const { rakes, holes } = useMemo(() => {
    const rakes = new Map<string, Rake>()
    const holes: [number, number, number][][] = []
    for (const unit of building.openings) {
      const base = unit.y + unit.height / 2
      const [c, s] = [Math.cos(unit.angle), Math.sin(unit.angle)]
      const half = unit.width / 2
      // An ordinary window or door in the end of a loft.
      if (unit.loft && !unit.raked) {
        const foot = Math.max(eaves - 0.01, unit.y - unit.height / 2)
        holes.push(
          [[-half, foot], [-half, base], [half, base], [half, foot]].map(([u, y]) => [unit.x + c * u, y, unit.z + s * u]),
        )
        continue
      }
      if (!unit.raked || !(options.showRoof || loft) || Math.abs(base - eaves) > 0.02) continue
      // Close enough together to catch a ridge crossing the window.
      const samples = Array.from({ length: 25 }, (_, i) => (i / 24 - 0.5) * unit.width).map(
        (u) => [u, (roofOver(slopes, unit.x + c * u, unit.z + s * u)?.y ?? 0) - eaves - (unit.loft ? 0.42 : 0.2)] as [number, number],
      )
      if (samples.every(([, y]) => y < 0.15)) continue
      const peak = samples.reduce((best, one) => (one[1] > best[1] ? one : best))
      const head = [samples[0], ...(Math.abs(peak[0]) < half - 0.01 ? [peak] : []), samples[24]]
        .map(([u, y]) => [u, Math.max(0.02, y)] as [number, number])
      rakes.set(unit.id, head)
      holes.push(
        ([[-half, -0.01], ...head, [half, -0.01]] as Rake).map(([u, y]) => [unit.x + c * u, eaves + y, unit.z + s * u]),
      )
    }
    return { rakes, holes }
  }, [building, slopes, eaves, loft, options.showRoof])
  const gables = useMemo(() => {
    if (!loft || !building.roofBounds) return null
    return roofMesh(building.roofBounds, options.roof, options.pitch, eaves, EAVES_OVERHANG[options.eaves], { holes })
  }, [building, loft, holes, options.roof, options.pitch, eaves, options.eaves])
  /**
   * Where a piece stands: panels on the roof, and an air-con unit too if the
   * roof is flat; what is on a porch on its floor; anything else beyond the
   * ground floor on the ground, however high the house was raised.
   */
  const rest = (fixture: DrawFixture, level: number): Resting | null | undefined => {
    const { x, y: z, kind } = fixture
    if (isOnRoof(kind, level === floors.length - 1, options.roof === 'flat')) {
      const box = stepped && [...stepped.raised, ...stepped.canopies].find(
        (one) => Math.abs(x - one.x) <= one.length / 2 && Math.abs(z - one.z) <= one.thickness / 2,
      )
      const top = stepped ? (box ? { y: stepped.deck } : null) : roofOver(slopes, x, z)
      // A chimney stands straight up, whatever the slope.
      if (top) return !options.showRoof ? null : kind === 'chimney' ? { y: top.y } : top
    }
    if (level > 0 || !base) return undefined
    if (pointInPolygon({ x, y: z }, base)) return undefined
    // On the paving, if it stands on some.
    const paved = covered.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ)
    const ground = ['pool', 'patio', 'deck', 'steppingStones', 'hedge', 'planterBed'].includes(kind)
    if (!ground && platforms.some((one) => pointInPolygon({ x, y: z }, one))) return { y: 0.03 }
    return { y: (paved && !ground ? 0.03 : 0) - raise }
  }
  const shownFixture = shown && floors[shown.level]?.state.fixtures.find((one) => one.id === shown.id)
  let close: Close | null = null
  if (shown && shownFixture) {
    const y = raise + (rest(shownFixture, shown.level)?.y ?? shown.level * LEVEL_HEIGHT) + 0.4
    const offset = cameraOn(shownFixture, floors[shown.level], !options.showRoof)
    const target: Close['target'] = [shownFixture.x - centre[0], y, shownFixture.y - centre[2]]
    close = {
      id: `${shown.level}-${shown.id}`,
      target,
      position: [target[0] + offset[0], target[1] + offset[1], target[2] + offset[2]],
    }
  }
  const insideFloor = inside && floors[inside.level]
  const into = piece
    ? {
        token: `piece ${piece.token}`,
        pose: (camera: THREE.PerspectiveCamera): Aim => {
          const { fixture, level } = piece
          const canvas = orbitRef.current?.domElement as HTMLCanvasElement | undefined
          const height = canvas?.clientHeight || 1
          const clear = piece.clear()
          const at = new THREE.Vector3(
            fixture.x - centre[0],
            raise + (rest(fixture, level)?.y ?? level * LEVEL_HEIGHT) + 0.4,
            fixture.y - centre[2],
          )
          const offset = cameraOn(
            fixture,
            floors[level] ?? floors[0],
            !options.showRoof,
            clear ? Math.min(clear.w, clear.h) / height : camera.aspect < 1 ? camera.aspect : 1,
          )
          return {
            target: at,
            position: at.clone().add(new THREE.Vector3(...offset)),
            shift:
              clear && canvas
                ? new THREE.Vector2(clear.x + clear.w / 2 - canvas.clientWidth / 2, clear.y + clear.h / 2 - height / 2)
                : undefined,
          }
        },
      }
    : inside && insideFloor
      ? {
          token: `room ${inside.token}`,
          pose: (camera: THREE.PerspectiveCamera) => poseFor(inside, insideFloor, centre, raise, camera),
        }
      : null
  const [below, above] = building.footprints
  const overhangs =
    below && above && above.minX <= below.minX && above.maxX >= below.maxX && above.minZ <= below.minZ && above.maxZ >= below.maxZ
  /** Lit from one side so the massing reads, filled from the other. */
  const sun = span * 1.2 + 6
  const shadowExtent = span * 1.1 + 6

  return (
    <>
    <Canvas
      // PCF, not the softer variant: three 0.185 deprecated PCFSoftShadowMap
      // — which is what both `shadows` and `shadows="soft"` ask for — and
      // falls back to exactly this, with a warning on every context.
      shadows="percentage"
      // Neutral keeps a white wall white and a picked colour itself; the
      // default (ACES) greys the one and shifts the other.
      gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping, stencil: true }}
      camera={{
        // Far enough back that the whole house plus its roof fits.
        position: cameraFor(span, tall, !options.showRoof),
        fov: 45,
        near: 0.1,
        far: 500,
      }}
      style={{ width: '100%', height: '100%' }}
    >
      <InteractionContext value={interaction}>
      <FirstFrame onReady={onReady} />

      {/* Behind the sky, so there is something sane for the first frame. */}
      <color attach="background" args={[night ? '#0B1533' : sceneColors.background]} />
      {/* The lawn fades into the horizon instead of ending on a line. */}
      <fog attach="fog" args={[dusk ? '#A98F9E' : night ? '#1B2A4E' : '#CBD6E0', span * 5 + 30, span * 15 + 60]} />
      <SkyDome night={night} dusk={dusk} />
      <SkyEnvironment night={night} dusk={dusk} />
      {night && !dusk && <NightSky />}

      {/* The sky carries most of the ambient, so the hemisphere only tops it
          up — left at its old strength everything washed out. With the roof
          off it does more of the work: hard sun across an open plan drops
          each room into a black triangle, and the point of that view is to
          see the rooms. */}
      <hemisphereLight
        intensity={dusk ? 0.95 : night ? 0.55 : options.showRoof ? 0.6 : 0.9}
        color={dusk ? '#B9BFE0' : night ? '#7F9AD6' : '#dceaf5'}
        groundColor={night ? '#2A3040' : '#B5A890'}
      />
      <directionalLight
        position={[
          SUN_DIRECTION.x * sun,
          SUN_DIRECTION.y * sun,
          SUN_DIRECTION.z * sun,
        ]}
        // By night this is the moon: same direction, so the elevation the
        // customer is looking at stays readable, but cool and faint.
        color={dusk ? '#FFD3C0' : night ? '#A9BFF2' : '#FFF8EE'}
        intensity={dusk ? 0.45 : night ? 0.55 : options.showRoof ? 3.1 : 1.6}
        castShadow
        shadow-mapSize={window.innerWidth < 720 ? [2048, 2048] : [4096, 4096]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-near={0.5}
        shadow-camera-far={sun * 5}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
      />
      {/* Fill from the shaded side, so a north wall is not a black slab. */}
      <directionalLight position={[-sun, sun * 0.7, -sun * 0.8]} intensity={night ? 0.12 : 0.55} />

      <Orbit
        // Aimed above the middle of the walls, which drops the house in the
        // frame and lets the sky in behind it.
        target={[0, tall * 0.75, 0]}
        span={span}
        eaves={tall}
        cutaway={!options.showRoof}
        resetToken={resetToken}
        close={close}
        inside={into}
        controls={orbitRef}
        zoomRef={zoomRef}
        slide={slide}
      />

      {/* Centred on the origin, so the light, its shadow camera and the orbit
          target all work from one place whatever the plan's coordinates. */}
      <group position={[-centre[0], 0, -centre[2]]}>
        <Ground bounds={building.bounds} footprints={building.footprints} span={span} storeys={storeys} floors={floors} raise={raise} openings={building.openings} lawn={lawn} outlines={building.outlines} />

        {options.scenery && building.bounds && (
          <GrassTufts yard={lawn ? (building.footprints[0] ?? building.bounds) : yardOf(building.bounds)} clear={laid} reach={lawn ? 9 : 7} />
        )}
        {options.scenery && <Planting bounds={building.bounds} span={span} near={!ownGarden} />}
        {options.fence && <Fence bounds={building.bounds} span={span} />}
        {options.scenery && !ownGarden && <PlantingBeds bounds={building.bounds} />}
        {paths.map((box) => (
          <PatternedBox key={box.id} box={box} pattern={lawn ? 'paving' : 'cobble'} color={lawn ? '#CFCBC2' : '#C9A68C'} cast={false} />
        ))}
        {drives.map((box) => (
          <PatternedBox key={box.id} box={box} pattern="paving" color={lawn ? '#C4C1BA' : '#A9ABAA'} cast={false} />
        ))}
        <Piers outlines={standing} raise={raise} />
        <RaisedSkirt outline={base} raise={raise} />
        <EntrySteps flights={flights} raise={raise} />
        <GarageRamps units={building.openings} raise={raise} base={base} />

        {/* The house itself rides on the piers. Ground, planting, fence and
            the steps up to it stay where they are, so only the building
            moves — which is what lifting a house on piers means. */}
        <group position={[0, raise, 0]}>
        {night && <RoomLamps floors={floors} inside={inside} />}
        {/* Lining the covered bay, under the roof, on the top storey —
            the only storey with the roof directly over it. */}
        {options.showRoof && !(options.roof === 'crossGable' && building.notch) && !building.parts && (
          <PorchSoffit
            bounds={building.roofBounds}
            rooms={floors[floors.length - 1]?.rooms ?? []}
            y={eaves - 0.04}
            pattern={WALL_FINISH[options.gableWall ?? 'wood'].pattern}
            color={options.gableColor ?? '#B08152'}
          />
        )}
        <Cutaway active={!options.showRoof} inside={inside} floors={floors} centre={centre} raise={raise}>
          <WallsView
            boxes={building.walls}
            openings={building.openings}
            floors={floors.map((floor) => floor.state)}
            look={options}
            centre={centre}
            onPress={edit ? pressWall : undefined}
            whole={edit?.armed === 'paint'}
          />

          {inside && (
            <WallEdges walls={building.walls} openings={building.openings} look={options} frame={options.frame} />
          )}

          {building.trim.map((box) => (
            <PatternedBox key={box.id} box={box} pattern="paint" color={TRIM_SURFACE.color} />
          ))}

          {building.columns.map((box) => (
            <PatternedBox key={box.id} box={box} pattern="paint" color={TRIM_SURFACE.color} />
          ))}

          <OpeningsView
            units={building.openings}
            frame={options.frame}
            curtains={options.curtains}
            night={night}
            rakes={rakes}
          />
          {gables && building.roofBounds && (
            <LoftGables
              bounds={building.roofBounds}
              triangles={gables.gables}
              uvs={gables.gableUvs}
              outside={{
                pattern: WALL_FINISH[options.gableWall ?? options.wall].pattern,
                color: options.gableColor ?? options.wallColor,
              }}
              inside={options.insideColor}
            />
          )}
          {options.wallLights && (
            <WallLights units={building.openings} night={night} />
          )}
        <Furnishings
          floors={floors}
          furniture={options.furniture}
          look={{
            color: options.wallColor,
            pattern: wallPattern,
            soffit: options.gableColor ?? '#B08152',
            roofed: options.showRoof,
            capped: stepped?.capped,
            raised: raise > 0,
            loft,
            roofing: { pattern: ROOF_FINISH[options.roofMaterial].pattern, color: options.roofColor },
            gable:
              options.roof === 'gable' && building.roofBounds
                ? { along: ridgeRunsAlongX(building.roofBounds) ? 'x' : 'z', slope: riseFor(options.pitch, 1) }
                : undefined,
            night,
          }}
          rest={rest}
          shown={piece ? { level: piece.level, id: piece.fixture.id } : shown}
          orbit={orbitRef}
          onStart={onFixtureDragStart}
          onMove={onFixtureDrag}
          onDrop={onFixtureDrop}
          onTurn={onFixtureTurn}
          onRemove={onFixtureRemove}
        />
        </Cutaway>
        {loft && building.roofBounds && (
          <>
            <LoftRails floor={floors[floors.length - 1]} below={floors[floors.length - 2]} bounds={building.roofBounds} pitch={options.pitch} />
            {options.showRoof && (
              <>
                <LoftBeams bounds={building.roofBounds} pitch={options.pitch} eaves={eaves} />
                <LoftFlues floor={floors[floors.length - 1]} bounds={building.roofBounds} pitch={options.pitch} eaves={eaves} />
              </>
            )}
          </>
        )}
        {placing && (
          <Placer
            kind={placing}
            centre={centre}
            raise={raise}
            eaves={eaves}
            footprints={building.footprints}
            standing={standing}
            rest={rest}
            controls={orbitRef}
            settle={(fixture, level) => (floors[level] ? hung(floors[level].state, fixture) : fixture)}
            onPlace={place}
          />
        )}

        {options.showRoof && stepped && building.roofBounds && (
          <SteppedRoof
            raised={stepped.raised}
            canopies={stepped.canopies}
            deck={stepped.deck}
            house={building.roofBounds}
            wall={{ pattern: wallPattern, color: options.wallColor }}
            top={{ pattern: ROOF_FINISH[options.roofMaterial].pattern, color: options.roofColor }}
            soffit={options.gableColor ?? '#B08152'}
            lit={night}
          />
        )}
        {/* Under an upper storey that reaches past the one below. */}
        {floors.length > 1 && overhangs && !building.parts && (
          <PorchSoffit
            bounds={building.footprints[1]}
            rooms={floors[0].rooms ?? []}
            y={LEVEL_HEIGHT - SLAB_THICKNESS - 0.02}
            pattern="woodLap"
            color={options.gableColor ?? '#B08152'}
          />
        )}
        {options.showRoof && !stepped && building.roofBounds && (
          <Roof
            bounds={building.roofBounds}
            loft={loft}
            shape={options.roof}
            notch={building.notch}
            parts={building.parts}
            holes={holes}
            pitch={options.pitch}
            eaves={eaves}
            material={options.roofMaterial}
            color={options.roofColor}
            eavesColor={options.roof === 'hip' ? options.gableColor : undefined}
            wall={options.gableWall ?? options.wall}
            wallColor={options.gableColor ?? options.wallColor}
            overhang={EAVES_OVERHANG[options.eaves]}
          />
        )}
        </group>
      </group>
      </InteractionContext>
    </Canvas>
      {menu?.piece && (
        <PieceCard kind={menu.piece} at={menu.at} onClose={() => setMenu(null)}>
          {menu.actions.map((action) => (
            <Button key={action.id} size="small" onClick={() => toggle(action)}>
              {t(`interact.${(states[action.id] ?? action.initially) ? action.shut : action.open}`)}
            </Button>
          ))}
        </PieceCard>
      )}
      {held && (
        <Paper
          sx={{
            position: 'absolute',
            top: { xs: 190, md: 16 },
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 4,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            pl: 2,
            pr: 1,
            py: 0.5,
            width: 'max-content',
            maxWidth: 'calc(100% - 24px)',
          }}
        >
          <Typography variant="body2">{t(held.kind === 'wall' ? 'interact.dragWall' : 'interact.dragOpening')}</Typography>
          <Button size="small" variant="contained" onClick={() => setHeld(null)} sx={{ flexShrink: 0 }}>
            {t('dock.done')}
          </Button>
        </Paper>
      )}
      <Menu
        open={menu !== null && !menu.piece}
        onClose={() => setMenu(null)}
        anchorReference="anchorPosition"
        anchorPosition={menu ? { top: menu.at.y, left: menu.at.x } : undefined}
        transitionDuration={{ exit: 0 }}
      >
        {menu?.actions.map((action) => (
          <MenuItem
            key={action.id}
            onClick={() => {
              toggle(action)
              // Turning is often wanted twice.
              if (action.open !== 'turn') setMenu(null)
            }}
          >
            {t(`interact.${(states[action.id] ?? action.initially) ? action.shut : action.open}`)}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}
