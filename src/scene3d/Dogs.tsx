import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import type { FixtureKind } from '../drawing/types'

/**
 * Dogs, sitting or at play, looking towards +z. A dog has no flat side, so the body is
 * a handful of rounded shapes melted into each other (a distance field) and
 * skinned once; the ears and tail are skinned along a line. Drawn at the size
 * below and scaled to the fixture.
 */
const LENGTH = 0.72

type V = [number, number, number]
type Look = 'brown' | 'black' | 'spotted'

export const DOGS: Partial<Record<FixtureKind, Look>> = { dogBrown: 'brown', dogBlack: 'black', dogSpotted: 'spotted', dogRunning: 'brown', dogPlaying: 'spotted' }

/** Distance to a ball stretched each way. */
const ball = (at: V, r: V) => (x: number, y: number, z: number) => {
  const [a, b, c] = [x - at[0], y - at[1], z - at[2]]
  const near = Math.hypot(a / r[0], b / r[1], c / r[2])
  return near < 1e-4 ? -Math.min(...r) : (near * (near - 1)) / Math.hypot(a / r[0] ** 2, b / r[1] ** 2, c / r[2] ** 2)
}

/** Distance to a limb, thicker at one end than at the other. */
const limb = (from: V, to: V, r1: number, r2: number) => {
  const run: V = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
  const long = run[0] ** 2 + run[1] ** 2 + run[2] ** 2
  return (x: number, y: number, z: number) => {
    const [a, b, c] = [x - from[0], y - from[1], z - from[2]]
    const t = Math.max(0, Math.min(1, (a * run[0] + b * run[1] + c * run[2]) / long))
    return Math.hypot(a - run[0] * t, b - run[1] * t, c - run[2] * t) - (r1 + (r2 - r1) * t)
  }
}

type Part = [shape: (x: number, y: number, z: number) => number, melt: number]

/** Everything is the same on both sides, so only the right-hand one is written. */
const field = (parts: Part[], ground = true) => (x: number, y: number, z: number) => {
  const side = Math.abs(x)
  let d = Infinity
  for (const [shape, melt] of parts) {
    const e = shape(side, y, z)
    const h = Math.max(melt - Math.abs(d - e), 0) / melt
    d = d === Infinity ? e : Math.min(d, e) - (h * h * melt) / 4
  }
  // Flat where it meets the ground.
  return ground ? Math.max(d, -y) : d
}

const body = (stout: number) =>
  field([
    [ball([0, 0.135, -0.14], [0.106 * stout, 0.126, 0.114]), 0.05],
    [limb([0, 0.17, -0.11], [0, 0.33, 0.045], 0.1 * stout, 0.088 * stout), 0.07],
    [ball([0, 0.3, 0.085], [0.074 * stout, 0.1, 0.07]), 0.05],
    [limb([0, 0.35, 0.055], [0, 0.48, 0.1], 0.074 * stout, 0.056), 0.06],
    [ball([0.062, 0.275, 0.065], [0.045, 0.085, 0.055]), 0.04],
    [limb([0.062, 0.24, 0.085], [0.058, 0.13, 0.105], 0.036, 0.026), 0.03],
    [limb([0.058, 0.13, 0.105], [0.057, 0.035, 0.112], 0.025, 0.022), 0.015],
    [ball([0.058, 0.02, 0.135], [0.03, 0.024, 0.045]), 0.018],
    // Hind leg folded, its thigh out at the side and the foot forward.
    [ball([0.098 * stout, 0.13, -0.075], [0.05, 0.1, 0.112]), 0.03],
    [limb([0.115 * stout, 0.045, -0.13], [0.122 * stout, 0.03, 0.02], 0.03, 0.024), 0.022],
    [ball([0.124 * stout, 0.02, 0.045], [0.03, 0.023, 0.046]), 0.018],
  ])

const HEAD = field([
  [ball([0, 0.525, 0.112], [0.066, 0.06, 0.072]), 0.02],
  [limb([0, 0.455, 0.09], [0, 0.5, 0.1], 0.05, 0.052), 0.04],
  [limb([0, 0.508, 0.165], [0, 0.501, 0.238], 0.038, 0.027), 0.035],
  // Lower jaw, cheeks and brow.
  [limb([0, 0.482, 0.15], [0, 0.48, 0.222], 0.026, 0.017), 0.012],
  [ball([0.036, 0.505, 0.13], [0.03, 0.034, 0.036]), 0.025],
  [ball([0.026, 0.551, 0.155], [0.02, 0.014, 0.018]), 0.02],
])

type Paint = (at: THREE.Vector3, facing: THREE.Vector3) => THREE.Color

/** Skins a field: one point in every cell it passes through, joined to its neighbours. */
function skin(d: (x: number, y: number, z: number) => number, [low, high]: [V, V], cell: number, paint: Paint): THREE.BufferGeometry {
  const n = low.map((l, i) => Math.ceil((high[i] - l) / cell) + 1) as V
  const index = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k)
  const values = new Float32Array(n[0] * n[1] * n[2])
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) values[index(i, j, k)] = d(low[0] + i * cell, low[1] + j * cell, low[2] + k * cell)

  const points: number[] = []
  const normals: number[] = []
  const colors: number[] = []
  const faces: number[] = []
  const made = new Int32Array(values.length).fill(-1)
  const at = new THREE.Vector3()
  const facing = new THREE.Vector3()
  const e = cell * 0.5
  for (let k = 0; k < n[2] - 1; k++)
    for (let j = 0; j < n[1] - 1; j++)
      for (let i = 0; i < n[0] - 1; i++) {
        let crossings = 0
        at.set(0, 0, 0)
        for (let corner = 0; corner < 8; corner++) {
          const c = [corner & 1, (corner >> 1) & 1, corner >> 2]
          const a = values[index(i + c[0], j + c[1], k + c[2])]
          for (let axis = 0; axis < 3; axis++) {
            if (c[axis]) continue
            const to = [...c]
            to[axis] = 1
            const b = values[index(i + to[0], j + to[1], k + to[2])]
            if (a < 0 === b < 0) continue
            const part = [...c]
            part[axis] = a / (a - b)
            at.x += part[0]
            at.y += part[1]
            at.z += part[2]
            crossings++
          }
        }
        if (!crossings) continue
        at.divideScalar(crossings)
        at.set(low[0] + (i + at.x) * cell, low[1] + (j + at.y) * cell, low[2] + (k + at.z) * cell)
        facing
          .set(d(at.x + e, at.y, at.z) - d(at.x - e, at.y, at.z), d(at.x, at.y + e, at.z) - d(at.x, at.y - e, at.z), d(at.x, at.y, at.z + e) - d(at.x, at.y, at.z - e))
          .normalize()
        made[index(i, j, k)] = points.length / 3
        points.push(at.x, at.y, at.z)
        normals.push(facing.x, facing.y, facing.z)
        colors.push(...paint(at, facing).toArray())
      }
  // Each grid edge the skin crosses joins the four cells round it.
  for (let k = 1; k < n[2] - 1; k++)
    for (let j = 1; j < n[1] - 1; j++)
      for (let i = 1; i < n[0] - 1; i++) {
        const here = values[index(i, j, k)] < 0
        for (let axis = 0; axis < 3; axis++) {
          const step: V = [0, 0, 0]
          step[axis] = 1
          if (here === values[index(i + step[0], j + step[1], k + step[2])] < 0) continue
          const [u, v]: [V, V] = [[0, 0, 0], [0, 0, 0]]
          u[(axis + 1) % 3] = 1
          v[(axis + 2) % 3] = 1
          const [a, b, c, f] = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([s, t]) => made[index(i - u[0] * s - v[0] * t, j - u[1] * s - v[1] * t, k - u[2] * s - v[2] * t)])
          if (here) faces.push(a, b, c, a, c, f)
          else faces.push(a, c, b, a, f, c)
        }
      }
  return finish(points, faces, colors, normals)
}

function finish(points: number[], faces: number[], colors: number[], normals?: number[]): THREE.BufferGeometry {
  const made = new THREE.BufferGeometry()
  made.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  made.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  made.setIndex(faces)
  if (normals) made.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  else made.computeVertexNormals()
  return made
}

/** A tail or an ear: ovals along a line, `wide` in the direction `across` and `thick` the other way. */
function along(line: V[], breadth: V, wide: (t: number) => number, thick: (t: number) => number, paint: Paint): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(line.map((one) => new THREE.Vector3(...one)))
  const [steps, round] = [18, 14]
  const points: number[] = []
  const colors: number[] = []
  const faces: number[] = []
  const out = new THREE.Vector3()
  for (let s = 0; s <= steps; s++) {
    const t = s / steps
    const middle = curve.getPointAt(t)
    const run = curve.getTangentAt(t)
    const across = new THREE.Vector3(...breadth)
    across.addScaledVector(run, -across.dot(run)).normalize()
    const ahead = new THREE.Vector3().crossVectors(across, run).normalize()
    for (let i = 0; i < round; i++) {
      const a = (i / round) * Math.PI * 2
      out.copy(across).multiplyScalar(Math.cos(a) * wide(t)).addScaledVector(ahead, Math.sin(a) * thick(t))
      const at = out.clone().add(middle)
      points.push(at.x, at.y, at.z)
      colors.push(...paint(at, out.normalize()).toArray())
      if (s === steps) continue
      const next = (i + 1) % round
      faces.push(s * round + i, (s + 1) * round + i, s * round + next, (s + 1) * round + i, (s + 1) * round + next, s * round + next)
    }
  }
  return finish(points, faces, colors)
}

const TONES = Object.fromEntries(
  Object.entries({ brown: '#A27547', cream: '#DDBD90', mask: '#4A3328', black: '#24201E', tan: '#9C6A3C', white: '#EDE7DB', patch: '#80583A', pink: '#C79A88' }).map(([name, hex]) => [name, new THREE.Color(hex)]),
) as Record<'brown' | 'cream' | 'mask' | 'black' | 'tan' | 'white' | 'patch' | 'pink', THREE.Color>

const mix = new THREE.Color()
const soft = THREE.MathUtils.smoothstep
/** Uneven edges, the same every time. */
const ragged = ({ x, y, z }: THREE.Vector3) => Math.sin(x * 61 + y * 37) * Math.sin(y * 53 - z * 41) * Math.sin(z * 67 + x * 29)
const inside = (at: THREE.Vector3, [x, y, z]: V, r: number) => 1 - soft(Math.hypot(at.x - x, at.y - y, at.z - z) + ragged(at) * 0.02, r - 0.008, r + 0.008)

/** Lighter or darker by a hair, so a coat is not a coat of paint. */
const fur = (color: THREE.Color, at: THREE.Vector3) => color.multiplyScalar(0.99 + 0.05 * ragged(at))

const COATS: Record<Look, Paint> = {
  brown: (at, facing) => {
    mix.copy(TONES.brown)
    // Pale chest, belly and feet; a dark muzzle.
    mix.lerp(TONES.cream, soft(facing.z, 0.35, 0.95) * soft(at.z, 0.02, 0.09) * (1 - soft(at.y, 0.4, 0.47)) * 0.85)
    mix.lerp(TONES.cream, (1 - soft(at.y, 0.03, 0.09)) * 0.7)
    mix.lerp(TONES.mask, soft(at.z, 0.17, 0.215) * soft(at.y, 0.42, 0.46) * 0.9)
    return fur(mix, at)
  },
  black: (at, facing) => {
    mix.copy(TONES.black)
    const head = soft(at.y, 0.44, 0.47)
    mix.lerp(TONES.tan, (1 - soft(at.y + ragged(at) * 0.02, 0.085, 0.12)) * soft(at.z, -0.16, -0.08))
    mix.lerp(TONES.tan, soft(facing.z, 0.3, 0.7) * inside({ ...at, x: Math.abs(at.x) } as THREE.Vector3, [0.036, 0.325, 0.14], 0.03))
    // Cheeks and the two dots over the eyes.
    mix.lerp(TONES.tan, head * soft(at.z, 0.15, 0.175) * (1 - soft(at.y, 0.497, 0.51)))
    mix.lerp(TONES.tan, inside({ ...at, x: Math.abs(at.x) } as THREE.Vector3, [0.027, 0.566, 0.166], 0.014))
    return fur(mix, at)
  },
  spotted: (at) => {
    mix.copy(TONES.white)
    const patch = Math.max(
      inside(at, [-0.1, 0.17, -0.12], 0.1),
      inside(at, [0.09, 0.3, -0.05], 0.075),
      inside(at, [0.02, 0.19, -0.27], 0.06),
      inside(at, [0.055, 0.56, 0.11], 0.062),
      inside(at, [-0.07, 0.575, 0.075], 0.05),
    )
    return fur(mix.lerp(TONES.patch, patch), at)
  },
}

/** Ears stand on the head, on the right-hand side; `side` mirrors them. */
function ear(look: Look, side: 1 | -1): THREE.BufferGeometry {
  const folded = look === 'spotted'
  const line: V[] = folded
    ? [[0.034, 0.56, 0.088], [0.05, 0.593, 0.09], [0.071, 0.594, 0.098], [0.083, 0.566, 0.11], [0.086, 0.53, 0.122], [0.082, 0.502, 0.13]]
    : [[0.036, 0.556, 0.09], [0.047, 0.595, 0.092], [0.055, 0.63, 0.088], [0.059, look === 'black' ? 0.676 : 0.66, 0.08]]
  const coat = COATS[look]
  const wide = folded ? 0.029 : 0.032
  return along(
    line.map(([x, y, z]) => [x * side, y, z]),
    folded ? [-0.45 * side, 0, 1] : [0.9 * side, 0, -0.42],
    (t) => wide * Math.max(0.02, folded ? Math.sin(Math.PI * (0.2 + t * 0.8)) ** 0.6 : (1 - t) ** 0.62),
    (t) => 0.007 * Math.max(0.05, 1 - t),
    (at, facing) => {
      const color = folded ? fur(mix.copy(TONES.patch), at) : coat(at, facing)
      return !folded && facing.z > 0.5 ? color.lerp(TONES.pink, 0.55) : color
    },
  )
}

const TAILS: Record<Look, V[]> = {
  // Curled up over the back, laid round on the ground, and a short one.
  brown: [[0, 0.1, -0.22], [0, 0.115, -0.285], [0, 0.185, -0.322], [0, 0.25, -0.3], [0, 0.272, -0.255]],
  black: [[0, 0.06, -0.21], [0.025, 0.03, -0.29], [0.095, 0.022, -0.318], [0.16, 0.022, -0.28], [0.185, 0.02, -0.215]],
  spotted: [[0, 0.09, -0.22], [0, 0.115, -0.28], [0, 0.165, -0.315], [0, 0.205, -0.318]],
}

interface Built {
  body: THREE.BufferGeometry
  head: THREE.BufferGeometry
  ears: THREE.BufferGeometry[]
  tail: THREE.BufferGeometry
}

const built = new Map<Look, Built>()

/** Skinned the first time one is seen, then shared by every dog with that coat. */
function dog(look: Look): Built {
  const have = built.get(look)
  if (have) return have
  const paint = COATS[look]
  const made: Built = {
    body: skin(body(look === 'spotted' ? 1.1 : look === 'black' ? 0.96 : 1), [[-0.22, -0.024, -0.3], [0.22, 0.56, 0.21]], 0.0115, paint),
    head: skin(HEAD, [[-0.09, 0.38, 0.02], [0.09, 0.61, 0.28]], 0.0065, paint),
    ears: [ear(look, 1), ear(look, -1)],
    tail: along(TAILS[look], [0.3, look === 'black' ? 1 : 0, 0.2], (t) => 0.024 * (1 - t * 0.72) * Math.min(1, (1 - t) * 8 + 0.1), (t) => 0.024 * (1 - t * 0.72) * Math.min(1, (1 - t) * 8 + 0.1), paint),
  }
  built.set(look, made)
  return made
}

/** On its feet: the trunk, and legs in two pieces each so they can run. */
const TRUNK = field(
  [
    [ball([0, 0.36, 0.12], [0.078, 0.1, 0.11]), 0.05],
    [limb([0, 0.372, 0.1], [0, 0.388, -0.16], 0.08, 0.062), 0.05],
    [ball([0, 0.375, -0.195], [0.07, 0.078, 0.08]), 0.04],
    [limb([0, 0.405, 0.15], [0, 0.5, 0.235], 0.068, 0.053), 0.05],
    [ball([0.055, 0.325, 0.135], [0.042, 0.09, 0.06]), 0.045],
    [ball([0.055, 0.335, -0.195], [0.05, 0.095, 0.078]), 0.045],
  ],
  false,
)
/** Each is drawn hanging from its own joint. */
const LIMBS = {
  arm: { d: field([[limb([0, 0.02, 0], [0, -0.135, -0.01], 0.036, 0.024), 0.02]], false), box: [[-0.05, -0.18, -0.06], [0.05, 0.07, 0.05]] },
  forearm: { d: field([[limb([0, 0, 0], [0, -0.13, 0.008], 0.0235, 0.019), 0.02], [ball([0, -0.152, 0.024], [0.027, 0.02, 0.04]), 0.02]], false), box: [[-0.04, -0.19, -0.04], [0.04, 0.04, 0.08]] },
  thigh: { d: field([[limb([0, 0, 0], [0, -0.14, 0.045], 0.052, 0.03), 0.02]], false), box: [[-0.07, -0.19, -0.07], [0.07, 0.07, 0.09]] },
  shin: {
    d: field([[limb([0, 0, 0], [0, -0.085, -0.08], 0.029, 0.02), 0.02], [limb([0, -0.085, -0.08], [0, -0.162, -0.072], 0.0195, 0.017), 0.015], [ball([0, -0.177, -0.05], [0.026, 0.02, 0.04]), 0.02]], false),
    box: [[-0.045, -0.215, -0.12], [0.045, 0.045, 0.045]],
  },
} satisfies Record<string, { d: ReturnType<typeof field>; box: [V, V] }>
type LimbName = keyof typeof LIMBS

/** The coat again for a dog on its feet; its head keeps the one it had. */
function standing(look: Look, part: 'trunk' | LimbName, side: number): Paint {
  return (at, facing) => {
    const low = part === 'forearm' || part === 'shin'
    if (look === 'spotted') {
      mix.copy(TONES.white)
      const patch =
        part === 'trunk'
          ? Math.max(inside(at, [0.04, 0.44, -0.04], 0.085), inside(at, [-0.06, 0.4, -0.22], 0.08), inside(at, [0, 0.43, -0.25], 0.05))
          : part === 'thigh' && side < 0
            ? inside(at, [-0.02, 0, 0], 0.075)
            : 0
      return fur(mix.lerp(TONES.patch, patch), at)
    }
    mix.copy(look === 'black' ? TONES.black : TONES.brown)
    const pale = look === 'black' ? TONES.tan : TONES.cream
    if (part === 'trunk') mix.lerp(pale, Math.max(soft(-facing.y, 0.35, 0.9), soft(facing.z, 0.4, 0.95) * soft(at.z, 0.12, 0.18) * (1 - soft(at.y, 0.44, 0.5))) * 0.85)
    if (low) mix.lerp(pale, soft(-at.y, 0.03, 0.11) * 0.8)
    return fur(mix, at)
  }
}

const upright = new Map<Look, Record<string, THREE.BufferGeometry>>()

function onFeet(look: Look): Record<string, THREE.BufferGeometry> {
  const have = upright.get(look)
  if (have) return have
  const made: Record<string, THREE.BufferGeometry> = { trunk: skin(TRUNK, [[-0.13, 0.22, -0.31], [0.13, 0.58, 0.31]], 0.0105, standing(look, 'trunk', 0)) }
  for (const [name, { d, box }] of Object.entries(LIMBS)) for (const side of [-1, 1]) made[`${name}${side}`] = skin(d, box as [V, V], 0.0075, standing(look, name as LimbName, side))
  upright.set(look, made)
  return made
}

const COAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
const WET = new THREE.MeshStandardMaterial({ color: '#15110F', roughness: 0.22 })
const GLINT = new THREE.MeshBasicMaterial({ color: '#FFFFFF' })
const COLLARS: Record<Look, THREE.Material> = {
  brown: new THREE.MeshStandardMaterial({ color: '#B3312C', roughness: 0.6 }),
  black: new THREE.MeshStandardMaterial({ color: '#D9A33B', roughness: 0.6 }),
  spotted: new THREE.MeshStandardMaterial({ color: '#2F6E8E', roughness: 0.6 }),
}
/** How each holds its head when nobody is petting it: turned, and on one side. */
const POSES: Record<Look, [number, number]> = { brown: [0, 0], black: [0.32, 0], spotted: [-0.12, 0.12] }
const NECK: V = [0, 0.47, 0.095]
const TAIL: V = [0, 0.09, -0.21]
const WAG = 2.6

function Ball({ at, r, material }: { at: V; r: V; material: THREE.Material }) {
  return (
    <mesh position={at} scale={r} material={material}>
      <sphereGeometry args={[1, 16, 12]} />
    </mesh>
  )
}

/** Everything above the collar, about the neck. */
function Head({ look }: { look: Look }) {
  const { head, ears } = dog(look)
  return (
    <group position={[-NECK[0], -NECK[1], -NECK[2]]}>
      <mesh geometry={head} material={COAT} castShadow receiveShadow />
      {ears.map((one, i) => (
        <mesh key={i} geometry={one} material={COAT} castShadow />
      ))}
      <Ball at={[0, 0.515, 0.262]} r={[0.0155, 0.0115, 0.0105]} material={WET} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Ball at={[side * 0.0345, 0.5375, 0.1755]} r={[0.0115, 0.0125, 0.0095]} material={WET} />
          <Ball at={[side * 0.0335, 0.543, 0.184]} r={[0.0025, 0.0025, 0.002]} material={GLINT} />
        </group>
      ))}
    </group>
  )
}

/** Asked every time, so a visitor who changes the setting is heard at once. */
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const SPEED = 1.55
/** Metres covered by one bound. */
const BOUND = 0.62
const RUN_SIZE = 0.94
/** Where in its bound a still one is caught: legs reaching out both ways. */
const CAUGHT = 0.16
/** Front legs nearly together, then the back ones. */
const LEGS = [
  { front: true, side: 1, late: 0 },
  { front: true, side: -1, late: 0.1 },
  { front: false, side: 1, late: 0.52 },
  { front: false, side: -1, late: 0.6 },
]
const BOW = 0.6

/**
 * A dog on its feet: `running` round the edge of its own footprint, which is
 * what keeps it out of the pool, or down on its elbows asking for a game.
 * `still` holds it where it is, for a piece being arranged or not set down.
 */
export function PlayingDog({ look, w, d, running, on, still }: { look: Look; w: number; d: number; running: boolean; on: boolean; still: boolean }) {
  const parts = onFeet(look)
  const { tail } = dog(look)
  const whole = useRef<THREE.Group>(null)
  const trunk = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Group>(null)
  const tailRef = useRef<THREE.Group>(null)
  const upper = useRef<(THREE.Group | null)[]>([])
  const lower = useRef<(THREE.Group | null)[]>([])
  const now = useRef({ turn: Math.PI / 2, bound: CAUGHT, pace: on ? 0 : 1, clock: 0 })
  // Room for the dog itself, which is longer than the line it runs on.
  const [rx, rz] = [Math.max(0.05, w / 2 - 0.3), Math.max(0.05, d / 2 - 0.28)]

  const pose = () => {
    const { turn, bound, pace, clock } = now.current
    const beat = bound * Math.PI * 2
    if (running && whole.current && trunk.current) {
      whole.current.position.set(Math.cos(turn) * rx, 0, Math.sin(turn) * rz)
      whole.current.rotation.set(0, Math.atan2(Math.sin(turn) * rx, -Math.cos(turn) * rz), 0)
      trunk.current.position.y = 0.01 + pace * (0.03 + 0.026 * Math.sin(beat + 0.5))
      trunk.current.rotation.set(pace * 0.09 * Math.sin(beat - 1.1), 0, pace * 0.07)
    }
    LEGS.forEach(({ front, side, late }, i) => {
      const [a, b] = [upper.current[i], lower.current[i]]
      if (!a || !b) return
      if (running) {
        const at = beat - late * Math.PI * 2
        a.rotation.x = -pace * ((front ? 0.75 : 0.68) * Math.sin(at) + (front ? 0.05 : -0.05))
        // Folded on its way forward, straight while it pushes.
        b.rotation.x = pace * (front ? 1.15 : 0.8) * Math.max(0, Math.cos(at)) ** 1.5
      } else if (front) {
        a.rotation.x = -0.72 - BOW - side * 0.05
        b.rotation.x = -0.82 + side * 0.05
      } else {
        a.rotation.x = -BOW + 0.1
        b.rotation.x = -0.06
      }
    })
    if (headRef.current) {
      headRef.current.rotation.x = running ? pace * (0.1 - 0.07 * Math.sin(beat - 1.1)) : -BOW - 0.12
      headRef.current.rotation.z = running ? (1 - pace) * 0.2 : on ? -0.24 : 0.14
    }
    const wag = running ? (1 - pace) * Math.sin(clock * 17) * 0.45 + pace * Math.sin(beat) * 0.12 : Math.sin(clock * 15) * 0.5
    if (tailRef.current) tailRef.current.rotation.set(running ? pace * 0.35 : -BOW + 0.1, 0, wag * 0.55)
    if (!running && trunk.current) trunk.current.rotation.z = Math.sin(clock * 15 + 0.6) * 0.025
  }

  useLayoutEffect(pose)

  useFrame((_, passed) => {
    if (still || calm()) return
    const step = Math.min(passed, 0.05)
    const one = now.current
    one.clock += step
    if (running) {
      one.pace = THREE.MathUtils.damp(one.pace, on ? 0 : 1, 4, step)
      const gone = SPEED * one.pace * step
      one.turn -= gone / Math.hypot(Math.sin(one.turn) * rx, Math.cos(one.turn) * rz)
      one.bound += gone / (BOUND * RUN_SIZE)
    }
    pose()
  })

  const size = running ? RUN_SIZE : d / 0.95
  // Down in front means turned about the hips.
  const hips: V = [0, 0.33, -0.2]
  return (
    <group ref={whole} position={running ? undefined : [0, 0.018 * size, -0.02 * size]}>
      <group scale={size}>
        <group ref={trunk}>
          <group position={hips} rotation={[running ? 0 : BOW, 0, 0]}>
            <group position={[0, -hips[1], -hips[2]]}>
              <mesh geometry={parts.trunk} material={COAT} castShadow receiveShadow />
              <mesh position={[0, 0.457, 0.2]} rotation={[Math.PI / 2 + 0.72, 0, 0]} scale={[1, 1.06, 1.7]} material={COLLARS[look]} castShadow>
                <torusGeometry args={[0.064, 0.0065, 8, 32]} />
              </mesh>
              <group ref={headRef} position={[0, 0.505, 0.24]}>
                <Head look={look} />
              </group>
              <group ref={tailRef} position={[0, 0.4, -0.228]}>
                <mesh position={[-TAIL[0], -TAIL[1], -TAIL[2] - 0.02]} geometry={tail} material={COAT} castShadow />
              </group>
              {LEGS.map(({ front, side }, i) => (
                <group key={i} ref={(it) => void (upper.current[i] = it)} position={front ? [side * 0.057, 0.3, 0.135] : [side * 0.056, 0.33, -0.2]}>
                  <mesh geometry={parts[`${front ? 'arm' : 'thigh'}${side}`]} material={COAT} castShadow receiveShadow />
                  <group ref={(it) => void (lower.current[i] = it)} position={front ? [0, -0.135, -0.01] : [0, -0.14, 0.045]}>
                    <mesh geometry={parts[`${front ? 'forearm' : 'shin'}${side}`]} material={COAT} castShadow receiveShadow />
                  </group>
                </group>
              ))}
            </group>
          </group>
        </group>
      </group>
    </group>
  )
}

/** Sits, wagging now and then. A press makes it tilt its head and wag; the next press, the other way. */
export function Dog({ look, d, on, still }: { look: Look; d: number; on: boolean; still: boolean }) {
  const { body, tail } = dog(look)
  const [turned, tilted] = POSES[look]
  const headRef = useRef<THREE.Group>(null)
  const tailRef = useRef<THREE.Group>(null)
  const was = useRef(on)
  const left = useRef(0)
  /** Seconds to the next wag of its own; no two dogs together. */
  const idle = useRef(1.5 + POSES[look][0] * 5)
  const tilt = useRef(on ? 1 : 0)
  // How it starts; from there on the frames below turn it, and nothing else.
  const [start] = useState<V>([0, turned, tilted + (on ? 0.3 : 0)])

  useEffect(() => {
    if (was.current === on) return
    was.current = on
    const quiet = calm()
    left.current = quiet ? 0 : WAG
    // No movement: it is simply holding its head differently.
    if (quiet) tilt.current = on ? 1 : 0
    if (quiet && headRef.current) headRef.current.rotation.z = tilted + tilt.current * 0.3
  }, [on, tilted])

  useFrame((_, passed) => {
    if (left.current <= 0) {
      if (still || calm()) return
      idle.current -= passed
      if (idle.current > 0) return
      idle.current = 4.5
      left.current = WAG
    }
    left.current = Math.max(0, left.current - Math.min(passed, 0.05))
    const rest = left.current
    tilt.current = rest === 0 ? (on ? 1 : 0) : THREE.MathUtils.damp(tilt.current, on ? 1 : 0, 7, Math.min(passed, 0.05))
    if (headRef.current) headRef.current.rotation.z = tilted + tilt.current * 0.3
    if (tailRef.current) tailRef.current.rotation.y = Math.sin((WAG - rest) * 19) * 0.42 * Math.min(1, rest)
  })

  const size = d / LENGTH
  return (
    <group scale={size} position={[0, 0, 0.03 * size]}>
      <mesh geometry={body} material={COAT} castShadow receiveShadow />
      <mesh position={[0, 0.424, 0.084]} rotation={[Math.PI / 2 + 0.3, 0, 0]} scale={[1, 1.06, 1.7]} material={COLLARS[look]} castShadow>
        <torusGeometry args={[look === 'spotted' ? 0.074 : 0.0695, 0.0065, 8, 32]} />
      </mesh>
      <group ref={tailRef} position={TAIL}>
        <mesh position={[-TAIL[0], -TAIL[1], -TAIL[2]]} geometry={tail} material={COAT} castShadow />
      </group>
      <group ref={headRef} position={NECK} rotation={start}>
        <Head look={look} />
      </group>
    </group>
  )
}
