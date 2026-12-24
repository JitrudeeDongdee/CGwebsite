import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Canvas } from '@react-three/fiber'
import { useTheme } from '@mui/material/styles'
import { extend, useFrame, useThree, type ThreeElement } from '@react-three/fiber'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { DrawFixture } from '../drawing/types'
import type { SurfacePattern } from '../drawing/materials'
import {
  LEVEL_HEIGHT,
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
  useShared,
  useSolid,
} from './Surfaces'
import { OpeningsView } from './Openings'
import { FurnitureView } from './Furniture'
import { floorHoles, holeOutline } from '../drawing/stairs'
import type { ShellLook } from './Balcony'
import { useFixtureDrag } from './useFixtureDrag'
import type { Point } from '../drawing/types'
import { NightSky, Planting, SUN_DIRECTION, SkyDome, SkyEnvironment } from './Scenery'
import {
  EntrySteps,
  Fence,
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
  return cutaway
    ? [span * 0.6, eaves + span * 1.9, span * 0.8]
    : // About 15 degrees above the horizon for the outside view, so the
      // horizon and some sky sit in the top of the frame. Steeper than about
      // 22 degrees and the top edge of a 45-degree frame falls BELOW the
      // horizon — the sky is then rendered and never seen, which is exactly
      // what the first attempt at this did.
      [span * 1.25, eaves + span * 0.35, span * 1.6]
}

/** Free orbit here — unlike the locked top-down plan view. */
function Orbit({
  target,
  span,
  eaves,
  cutaway,
  resetToken,
  controls,
  zoomRef,
}: {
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
  const { camera, gl } = useThree()
  // Kept as its own stable ref and the outside one is MIRRORED onto it: a
  // `controls ?? own` expression is a fresh value every render, which makes
  // the effect below depend on something that always changes.
  const ref = useRef<OrbitControls>(null)
  const wasCutaway = useRef(cutaway)

  useFrame(() => ref.current?.update())

  // Move only when the customer takes the roof off or puts it back — never
  // on a plan edit, which would yank the view out from under them mid-orbit.
  useEffect(() => {
    if (wasCutaway.current === cutaway) return
    wasCutaway.current = cutaway
    camera.position.set(...cameraFor(span, eaves, cutaway))
    ref.current?.update()
  }, [camera, cutaway, span, eaves])

  // The toolbar's zoom: nearer or further along the line of sight.
  useEffect(() => {
    if (!zoomRef) return
    zoomRef.current = (factor) => {
      const target = ref.current?.target
      if (!target) return
      const offset = camera.position.clone().sub(target)
      const distance = Math.min(span * 8, Math.max(span * 0.3, offset.length() * factor))
      camera.position.copy(target).add(offset.setLength(distance))
    }
    return () => {
      zoomRef.current = null
    }
  }, [zoomRef, camera, span])

  // The target too, not just the position: panning moves both.
  const lastReset = useRef(resetToken)
  useEffect(() => {
    if (lastReset.current === resetToken) return
    lastReset.current = resetToken
    const controls = ref.current
    if (!controls) return
    // An orbit still coasting would carry on from the new position. Updating
    // once with damping off spends what is left of it first.
    controls.enableDamping = false
    controls.update()
    camera.position.set(...cameraFor(span, eaves, cutaway))
    controls.target.set(0, eaves * 0.75, 0)
    controls.update()
    controls.enableDamping = true
  }, [resetToken, camera, cutaway, span, eaves])

  return (
    <orbitControls
      ref={(instance: OrbitControls | null) => {
        ref.current = instance
        if (controls) controls.current = instance
      }}
      args={[camera, gl.domElement]}
      target={target}
      maxPolarAngle={Math.PI / 2.05}
      enableDamping
    />
  )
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
}: {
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
    () => buildRoof(bounds, shape, { eaves, pitch, overhang }),
    [bounds, shape, pitch, eaves, overhang],
  )

  const roofPattern = ROOF_FINISH[material].pattern
  const wallPattern = WALL_FINISH[wall].pattern

  const surface = useRoofGeometry(mesh.positions, mesh.uvs, roofPattern)
  // The fascia takes the painted trim, which carries no pattern, so its UVs
  // are scaled against 'paint' only to keep one code path.
  const fascia = useRoofGeometry(mesh.fascia, mesh.fasciaUvs, 'paint')
  const gables = useRoofGeometry(mesh.gables, mesh.gableUvs, wallPattern)

  const roofing = useShared(roofPattern, color, THREE.DoubleSide)
  const gableSkin = useShared(wallPattern, wallColor, THREE.DoubleSide)
  const trim = useSolid(TRIM_SURFACE, { side: THREE.DoubleSide })

  return (
    <>
      <mesh geometry={surface} material={roofing} castShadow receiveShadow />
      <mesh geometry={fascia} material={trim} castShadow receiveShadow />
      {mesh.gables.length > 0 && <mesh geometry={gables} material={gableSkin} castShadow />}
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
) {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(-width / 2, -depth / 2)
    shape.lineTo(width / 2, -depth / 2)
    shape.lineTo(width / 2, depth / 2)
    shape.lineTo(-width / 2, depth / 2)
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

    return new THREE.ShapeGeometry(shape)
  }, [width, depth, centreX, centreZ, voids])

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
}: {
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
  const geometry = useFloorGeometry(width, depth, centreX, centreZ, voids)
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

/** Ground, paving apron and the floor of each storey. */
function Ground({
  bounds,
  footprints,
  span,
  storeys,
  floors,
  raise,
}: {
  bounds: Building3D['bounds']
  footprints: Building3D['footprints']
  span: number
  storeys: number
  /** Each storey's plan, for the voids cut out of its floor. */
  floors: FloorPlan[]
  /** How far the house stands off the ground; its floors go up with it. */
  raise: number
}) {
  const ground = span * 30
  const grass = useShared('grass', '#8FA86B')
  // The yard in the reference render is pale chippings, not a paved slab —
  // the brick path is the only laid surface on it.
  const paving = useShared('gravel', '#E6E2DA')
  const floor = useShared('paving', '#D8D3CA')
  const ceiling = useShared('paint', '#F4F1EA')
  // Only the field is tiled to its size; the apron and the floor slab show
  // one tile across the whole slab, as they always have.
  const field = usePlaneGeometry(ground, ground, 'grass')
  // Generous, because the render's chippings run well past the building.
  const APRON = 2.6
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
  const centreX = bounds ? (bounds.minX + bounds.maxX) / 2 : 0
  const centreZ = bounds ? (bounds.minZ + bounds.maxZ) / 2 : 0

  return (
    <>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[centreX, -0.02, centreZ]}
        material={grass}
        geometry={field}
        receiveShadow
      />

      {bounds && (
        <>
          {/* Gravelled yard, wider than the house, so it stands in a plot
              rather than on a slab the exact size of itself. */}
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[centreX, 0.005, centreZ]}
            material={paving}
            geometry={yard}
            receiveShadow
          />

          {Array.from({ length: storeys }, (_, level) => ({ level, area: slab(level) })).map(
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
 *
 * One `useFrame` over the group rather than a hook per mesh: there are about
 * ninety of them and they all answer the same question.
 */
function Cutaway({ active, children }: { active: boolean; children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null)
  const camera = useThree((three) => three.camera)
  const here = useMemo(() => new THREE.Vector3(), [])

  useFrame(() => {
    const root = group.current
    if (!root) return

    root.traverse((object) => {
      const outward = (object.userData as { outward?: { x: number; z: number } }).outward
      if (!outward) return
      if (!active) {
        object.visible = true
        return
      }

      object.getWorldPosition(here)
      const toCameraX = camera.position.x - here.x
      const toCameraZ = camera.position.z - here.z
      const distance = Math.hypot(toCameraX, toCameraZ) || 1
      const facing = (outward.x * toCameraX + outward.z * toCameraZ) / distance
      // A little past square-on, so a wall seen edge-wise is left standing.
      object.visible = facing < 0.35
    })
  })

  return <group ref={group}>{children}</group>
}


/**
 * The furniture of every storey, with the one being edited made draggable.
 *
 * It is its own component because `useFixtureDrag` needs the Canvas context —
 * the renderer, the camera and the raycaster — and `Scene3D`'s body runs
 * outside it.
 */
function Furnishings({
  floors,
  furniture,
  look,
  activeFloor,
  orbit,
  onStart,
  onMove,
  onDrop,
}: {
  floors: FloorPlan[]
  furniture: boolean
  look: ShellLook
  activeFloor: number
  orbit: React.RefObject<OrbitControls | null>
  onStart?: () => void
  onMove?: (fixtureId: string, point: Point) => void
  onDrop?: (fixtureId: string, point: Point) => void
}) {
  const live = Boolean(onMove && onDrop)
  const drag = useFixtureDrag({
    onStart: onStart ?? (() => {}),
    onMove: onMove ?? (() => {}),
    onDrop: onDrop ?? (() => {}),
    orbit,
  })

  return (
    <>
      {floors.map((floor, level) => (
        <FurnitureView
          key={level}
          state={floor.state}
          floor={level * LEVEL_HEIGHT + 0.03}
          below={floors[level - 1]?.state}
          open={level < floors.length - 1}
          furniture={furniture}
          look={look}
          drag={live && level === activeFloor ? drag : undefined}
        />
      ))}
    </>
  )
}

/** Every light costs every pixel, so a big house lights its largest rooms. */
const MAX_ROOM_LAMPS = 5

/** A warm lamp in each room, for the night view. No shadows: they are fill. */
function RoomLamps({ floors }: { floors: FloorPlan[] }) {
  const lamps = useMemo(
    () =>
      floors
        .flatMap((floor, level) =>
          (floor.rooms ?? []).map(({ polygon }) => ({
            x: polygon.reduce((sum, p) => sum + p.x, 0) / polygon.length,
            z: polygon.reduce((sum, p) => sum + p.y, 0) / polygon.length,
            y: level * LEVEL_HEIGHT + 2.2,
            area: Math.abs(shoelace(polygon)),
          })),
        )
        .sort((a, b) => b.area - a.area)
        .slice(0, MAX_ROOM_LAMPS),
    [floors],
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

export function Scene3D({
  floors,
  options,
  onReady,
  resetToken = 0,
  zoomRef,
  activeFloor = 0,
  onFixtureDragStart,
  onFixtureDrag,
  onFixtureDrop,
}: {
  /** One entry per storey, ground floor first — each with its own plan. */
  floors: FloorPlan[]
  options: Building3DOptions
  /** Called once the first real frame has been drawn. */
  onReady?: () => void
  /** Bump to send the camera back to its opening position. */
  resetToken?: number
  /** Filled in with the camera's zoom, for the toolbar. */
  zoomRef?: React.RefObject<((factor: number) => void) | null>
  /**
   * Which storey is being edited. Only its furniture can be dragged — a move
   * is applied to the active floor's plan, so dragging another storey's sofa
   * would quietly move a different one.
   */
  activeFloor?: number
  /** Omit these and the 3D view stays read-only, as it was. */
  onFixtureDragStart?: () => void
  onFixtureDrag?: (fixtureId: string, point: Point) => void
  onFixtureDrop?: (fixtureId: string, point: Point) => void
}) {
  const { scene: sceneColors } = useTheme()
  const orbitRef = useRef<OrbitControls>(null)
  const building = useMemo(() => buildBuilding3D(floors), [floors])
  const storeys = Math.max(1, floors.length)

  const centre: [number, number, number] = building.bounds
    ? [
        (building.bounds.minX + building.bounds.maxX) / 2,
        0,
        (building.bounds.minZ + building.bounds.maxZ) / 2,
      ]
    : [0, 0, 0]

  const span = building.bounds
    ? Math.max(
        building.bounds.maxX - building.bounds.minX,
        building.bounds.maxZ - building.bounds.minZ,
      )
    : 10

  const { eaves } = building
  const { night } = options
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
  /** Lit from one side so the massing reads, filled from the other. */
  const sun = span * 1.2 + 6
  const shadowExtent = span * 1.1 + 6

  return (
    <Canvas
      // PCF, not the softer variant: three 0.185 deprecated PCFSoftShadowMap
      // — which is what both `shadows` and `shadows="soft"` ask for — and
      // falls back to exactly this, with a warning on every context.
      shadows="percentage"
      gl={{ antialias: true }}
      camera={{
        // Far enough back that the whole house plus its roof fits.
        position: cameraFor(span, eaves, !options.showRoof),
        fov: 45,
        near: 0.1,
        far: 500,
      }}
      style={{ width: '100%', height: '100%' }}
    >
      <FirstFrame onReady={onReady} />

      {/* Behind the sky, so there is something sane for the first frame. */}
      <color attach="background" args={[night ? '#0B1533' : sceneColors.background]} />
      <SkyDome night={night} />
      <SkyEnvironment night={night} />
      {night && <NightSky />}

      {/* The sky carries most of the ambient, so the hemisphere only tops it
          up — left at its old strength everything washed out. With the roof
          off it does more of the work: hard sun across an open plan drops
          each room into a black triangle, and the point of that view is to
          see the rooms. */}
      <hemisphereLight
        intensity={night ? 0.55 : options.showRoof ? 0.55 : 0.8}
        color={night ? '#7F9AD6' : '#dceaf5'}
        groundColor={night ? '#2A3040' : '#8a8275'}
      />
      <directionalLight
        position={[
          SUN_DIRECTION.x * sun,
          SUN_DIRECTION.y * sun,
          SUN_DIRECTION.z * sun,
        ]}
        // By night this is the moon: same direction, so the elevation the
        // customer is looking at stays readable, but cool and faint.
        color={night ? '#A9BFF2' : '#ffffff'}
        intensity={night ? 0.55 : options.showRoof ? 2 : 1.25}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-camera-near={0.5}
        shadow-camera-far={sun * 5}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
      />
      {/* Fill from the shaded side, so a north wall is not a black slab. */}
      <directionalLight position={[-sun, sun * 0.7, -sun * 0.8]} intensity={night ? 0.12 : 0.35} />

      <Orbit
        // Aimed above the middle of the walls, which drops the house in the
        // frame and lets the sky in behind it.
        target={[0, eaves * 0.75, 0]}
        span={span}
        eaves={eaves}
        cutaway={!options.showRoof}
        resetToken={resetToken}
        controls={orbitRef}
        zoomRef={zoomRef}
      />

      {/* Centred on the origin, so the light, its shadow camera and the orbit
          target all work from one place whatever the plan's coordinates. */}
      <group position={[-centre[0], 0, -centre[2]]}>
        <Ground bounds={building.bounds} footprints={building.footprints} span={span} storeys={storeys} floors={floors} raise={raise} />

        {options.scenery && <Planting bounds={building.bounds} span={span} />}
        {options.fence && <Fence bounds={building.bounds} span={span} />}
        {options.scenery && <PlantingBeds bounds={building.bounds} />}
        {entryPathBoxes(building.openings, raise).map((box) => (
          <PatternedBox key={box.id} box={box} pattern="cobble" color="#C9A68C" cast={false} />
        ))}
        {drivewayBoxes(building.openings).map((box) => (
          <PatternedBox key={box.id} box={box} pattern="paving" color="#8E9296" cast={false} />
        ))}
        <Piers bounds={building.bounds} raise={raise} />
        <RaisedSkirt bounds={building.bounds} raise={raise} />
        <EntrySteps units={building.openings} raise={raise} />
        {options.wallLights && (
          <WallLights units={building.openings} raise={raise} night={night} />
        )}

        {/* The house itself rides on the piers. Ground, planting, fence and
            the steps up to it stay where they are, so only the building
            moves — which is what lifting a house on piers means. */}
        <group position={[0, raise, 0]}>
        {night && <RoomLamps floors={floors} />}
        {/* Lining the covered bay, under the roof, on the top storey —
            the only storey with the roof directly over it. */}
        {options.showRoof && (
          <PorchSoffit
            bounds={building.roofBounds}
            rooms={floors[floors.length - 1]?.rooms ?? []}
            y={eaves - 0.04}
            pattern={WALL_FINISH[options.gableWall ?? 'wood'].pattern}
            color={options.gableColor ?? '#B08152'}
          />
        )}
        <Cutaway active={!options.showRoof}>
          {building.walls.map((box) => {
            // A painted wall wins over the house default, field by field, so
            // brushing one elevation does not drag the rest with it.
            const material = (box.finish?.material ?? options.wall) as WallMaterial
            return (
              <PatternedBox
                key={box.id}
                box={box}
                pattern={
                  box.finish?.material ? WALL_FINISH[material].pattern : wallPattern
                }
                color={box.finish?.color ?? options.wallColor}
                insideColor={box.finish?.insideColor ?? options.insideColor}
              />
            )
          })}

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
          />
        </Cutaway>

        <Furnishings
          floors={floors}
          furniture={options.furniture}
          look={{
            color: options.wallColor,
            pattern: wallPattern,
            soffit: options.gableColor ?? '#B08152',
            roofed: options.showRoof,
            night,
          }}
          activeFloor={activeFloor}
          orbit={orbitRef}
          onStart={onFixtureDragStart}
          onMove={onFixtureDrag}
          onDrop={onFixtureDrop}
        />

        {options.showRoof &&
          stepped &&
          [...stepped.raised, ...stepped.canopies].map((box) => (
            <PatternedBox key={box.id} box={box} pattern={wallPattern} color={options.wallColor} />
          ))}
        {options.showRoof && !stepped && building.roofBounds && (
          <Roof
            bounds={building.roofBounds}
            shape={options.roof}
            pitch={options.pitch}
            eaves={eaves}
            material={options.roofMaterial}
            color={options.roofColor}
            wall={options.gableWall ?? options.wall}
            wallColor={options.gableColor ?? options.wallColor}
            overhang={EAVES_OVERHANG[options.eaves]}
          />
        )}
        </group>
      </group>
    </Canvas>
  )
}
