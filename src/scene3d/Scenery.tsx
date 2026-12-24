import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import type { Building3D } from '../drawing/building3d'
import { Shrubs, Trees } from './Foliage'
import { duskSky, nightDomeMap, nightEquirect, skyDomeMap, skyEquirect, starPositions, useSkyPhoto } from './textures'

/**
 * The direction the sun comes from. One constant, because the sky, the light
 * that casts the shadows and the fill all have to agree — a shadow falling
 * away from the sun you can see is the kind of thing nobody can name but
 * everybody notices.
 */
export const SUN_DIRECTION = new THREE.Vector3(0.62, 0.66, 0.6).normalize()

/**
 * Where the moon hangs: across the plot from the opening camera and low, so
 * it sits in the strip of sky that view actually shows.
 */
const MOON_POSITION = new THREE.Vector3(-0.42, 0.1, -0.9).normalize().multiplyScalar(370)

/** Radius of the sky dome, comfortably inside the camera's far plane. */
const DOME_RADIUS = 400

/**
 * The sky you see, as a gradient dome.
 *
 * ⚠️ This replaces drei's `<Sky>` (the Preetham atmospheric shader), which
 * rendered the whole viewport WHITE here — the house included — and was
 * caught only by looking at the screen. Its output is scene-referred
 * radiance meant to be paired with a low tone-mapping exposure; at the
 * renderer's default it blows out, and it is not worth bending the exposure
 * of an entire architectural view around one backdrop. A gradient also costs
 * nothing and stays in step with the environment map by construction.
 */
export function SkyDome({ night = false, dusk = false }: { night?: boolean; dusk?: boolean }) {
  const photo = useSkyPhoto(!night)
  const map = useMemo(() => (dusk ? duskSky().dome : night ? nightDomeMap() : photo ? photo.dome : skyDomeMap()), [night, dusk, photo])

  return (
    <mesh renderOrder={-1}>
      <sphereGeometry args={[DOME_RADIUS, 48, 32]} />
      {/* ⚠️ `BackSide` and nothing else. Mirroring the sphere with a
          scale of -1 as well — the usual trick for an equirectangular
          backdrop — flips the winding back and culls the dome away
          entirely: the sky renders nothing at all and looks simply absent.
          `toneMapped: false` keeps the backdrop the colour it was drawn,
          and no depth write so it never occludes the house. */}
      <meshBasicMaterial map={map} side={THREE.BackSide} toneMapped={false} depthWrite={false} fog={false} />
    </mesh>
  )
}

/**
 * Lights the scene from the sky as well as from the sun, and gives glazing
 * and metal roofing something to reflect.
 *
 * The cube map is built here from a gradient rather than loaded from a CDN
 * (which is what drei's `preset` environments do): the designer must keep
 * working offline and must not depend on someone else's asset host.
 */
export function SkyEnvironment({ night = false, dusk = false }: { night?: boolean; dusk?: boolean }) {
  const gl = useThree((three) => three.gl)
  const scene = useThree((three) => three.scene)
  const photo = useSkyPhoto(!night)

  useEffect(() => {
    const generator = new THREE.PMREMGenerator(gl)
    const target = generator.fromEquirectangular(dusk ? duskSky().light : night ? nightEquirect() : (photo?.light ?? skyEquirect()))
    scene.environment = target.texture
    // Reflections only — the sky mesh is what you actually see behind the
    // house, and a background set here would sit in front of it.
    scene.environmentIntensity = dusk ? 0.8 : night ? 0.5 : 0.75
    generator.dispose()

    return () => {
      scene.environment = null
      target.dispose()
    }
  }, [gl, scene, night, dusk, photo])

  return null
}

/**
 * Stars and moon. The stars are points, not part of the sky texture: painted
 * on the dome each texel is several screen pixels wide and they read as smudges.
 */
export function NightSky() {
  const stars = useMemo(() => starPositions(DOME_RADIUS * 0.97, 1400), [])

  return (
    <>
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[stars, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color="#EAF0FF"
        size={2}
        sizeAttenuation={false}
        transparent
        opacity={0.85}
        toneMapped={false}
        depthWrite={false}
        fog={false}
      />
    </points>
    <mesh position={MOON_POSITION}>
      <sphereGeometry args={[7, 24, 16]} />
      <meshBasicMaterial color="#F4F1E2" toneMapped={false} fog={false} />
    </mesh>
    </>
  )
}

interface Spot {
  x: number
  z: number
  scale: number
  shrub: boolean
}

/**
 * Where the planting goes, in multiples of the house's half-extent plus a
 * margin. Fixed rather than random so the garden does not rearrange itself
 * every time the plan changes — and kept off the near corner (+x, +z), which
 * is where the camera starts: a tree across the front elevation hides the
 * thing the customer came to look at.
 */
const LAYOUT: Spot[] = [
  { x: -1.35, z: -1.3, scale: 1.3, shrub: false },
  { x: -1.3, z: 0.1, scale: 1.05, shrub: false },
  { x: 0.2, z: -1.5, scale: 1.2, shrub: false },
  { x: 1.3, z: -1.25, scale: 1, shrub: false },
  { x: -1.45, z: 1.1, scale: 0.85, shrub: false },
  { x: -0.6, z: 1.35, scale: 1.2, shrub: true },
  { x: -0.85, z: 1.28, scale: 0.9, shrub: true },
  { x: 1.4, z: 0.35, scale: 1.2, shrub: true },
  { x: 1.38, z: 0.1, scale: 0.95, shrub: true },
]

const TINTS = ['#6F9442', '#5F8439', '#7D9C4C', '#668B45']

/** Far off, so the lawn ends in trees and not in a ruled line. */
const FAR_TREES = 210

/** Trees and shrubs round the plot, for scale and for somewhere to sit. */
export function Planting({
  bounds,
  span,
  near = true,
}: {
  bounds: Building3D['bounds']
  span: number
  /** Off when the plan has a garden of its own. */
  near?: boolean
}) {
  const planted = useMemo(() => {
    if (!bounds) return null
    const centreX = (bounds.minX + bounds.maxX) / 2
    const centreZ = (bounds.minZ + bounds.maxZ) / 2
    // Clear of the paved apron, and further out on a bigger house so the
    // planting never lands against a wall.
    const reachX = (bounds.maxX - bounds.minX) / 2 + 2.6 + span * 0.08
    const reachZ = (bounds.maxZ - bounds.minZ) / 2 + 2.6 + span * 0.08

    const near = LAYOUT.map((spot, i) => ({
      x: centreX + spot.x * reachX,
      z: centreZ + spot.z * reachZ,
      scale: spot.scale,
      turn: i * 2.4,
      tint: TINTS[i % TINTS.length],
      shrub: spot.shrub,
    }))
    const far = Array.from({ length: FAR_TREES }, (_, i) => {
      // Spread by the golden angle: even round the ring, never in rows.
      const turn = i * 2.39996
      const away = span * 5.5 + 16 + ((i * 7) % 19) * 2.6
      return {
        x: centreX + Math.cos(turn) * away,
        z: centreZ + Math.sin(turn) * away,
        scale: 1.35 + ((i * 5) % 11) * 0.13,
        turn: i * 1.7,
        tint: TINTS[i % TINTS.length],
      }
    })
    return { trees: near.filter((p) => !p.shrub), shrubs: near.filter((p) => p.shrub), far }
  }, [bounds, span])

  if (!planted) return null
  return (
    <>
      {near && <Trees plants={planted.trees} />}
      {near && <Shrubs plants={planted.shrubs} />}
      <Trees plants={planted.far} shadows={false} />
    </>
  )
}
