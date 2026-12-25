import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Trees, shrubs and grass built from small cards carrying a drawn leaf
 * cluster. A solid ball reads as a toy however it is lit: what says "tree" is
 * the ragged outline and the light coming through it.
 */

function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.Texture {
  const el = document.createElement('canvas')
  el.width = size
  el.height = size
  const ctx = el.getContext('2d')
  if (!ctx) throw new Error('2d canvas unavailable')
  draw(ctx)
  const texture = new THREE.CanvasTexture(el)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** A spray of leaves on twigs, light and dark, on a clear ground. */
function drawLeaves(ctx: CanvasRenderingContext2D) {
  const rand = rng(7001)
  ctx.translate(128, 128)
  for (let i = 0; i < 95; i++) {
    const turn = rand() * Math.PI * 2
    const out = Math.sqrt(rand()) * 98
    const light = 0.62 + rand() * 0.38
    ctx.save()
    ctx.translate(Math.cos(turn) * out, Math.sin(turn) * out)
    ctx.rotate(turn + (rand() - 0.5) * 1.8)
    ctx.fillStyle = `rgb(${Math.round(225 * light)},${Math.round(255 * light)},${Math.round(190 * light)})`
    const long = 13 + rand() * 11
    ctx.beginPath()
    ctx.moveTo(-long, 0)
    ctx.quadraticCurveTo(0, -long * 0.55, long, 0)
    ctx.quadraticCurveTo(0, long * 0.55, -long, 0)
    ctx.fill()
    ctx.restore()
  }
}

/** Blades standing up from the bottom edge, darker at the root. */
function drawBlades(ctx: CanvasRenderingContext2D) {
  const rand = rng(7103)
  for (let i = 0; i < 34; i++) {
    const x = 6 + rand() * 116
    const tall = 55 + rand() * 68
    const lean = (rand() - 0.5) * 46
    const shade = ctx.createLinearGradient(0, 128, 0, 128 - tall)
    const light = 0.75 + rand() * 0.25
    shade.addColorStop(0, `rgb(${175 * light},${190 * light},${140 * light})`)
    shade.addColorStop(1, `rgb(${245 * light},${255 * light},${195 * light})`)
    ctx.fillStyle = shade
    ctx.beginPath()
    ctx.moveTo(x - 2.6, 128)
    ctx.quadraticCurveTo(x - 1, 128 - tall * 0.5, x + lean, 128 - tall)
    ctx.quadraticCurveTo(x + 3, 128 - tall * 0.5, x + 2.6, 128)
    ctx.fill()
  }
}

/**
 * Lit by the shape of the whole crown, not card by card: the normals point
 * out of the crown, so the shader must not flip them on a card seen from
 * behind, which it does for any double-sided material.
 */
function cardMaterial(map: THREE.Texture, alphaTest: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    map,
    alphaTest,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.85,
    envMapIntensity: 0.8,
  })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
    )
  }
  return material
}

interface Lobe {
  at: [number, number, number]
  r: number
}

/** Cards scattered through a few overlapping balls. */
function crownGeometry(seed: number, lobes: Lobe[], cards: number, size: number): THREE.BufferGeometry {
  const rand = rng(seed)
  const position: number[] = []
  const normal: number[] = []
  const uv: number[] = []
  const color: number[] = []
  const index: number[] = []

  const low = Math.min(...lobes.map((l) => l.at[1] - l.r))
  const high = Math.max(...lobes.map((l) => l.at[1] + l.r))
  const weight = lobes.reduce((sum, l) => sum + l.r ** 2, 0)

  const centre = new THREE.Vector3()
  const out = new THREE.Vector3()
  const right = new THREE.Vector3()
  const up = new THREE.Vector3()
  const corner = new THREE.Vector3()

  for (let i = 0; i < cards; i++) {
    let pick = rand() * weight
    const lobe = lobes.find((l) => (pick -= l.r ** 2) <= 0) ?? lobes[0]
    out.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()
    const depth = 0.5 + Math.sqrt(rand()) * 0.5
    centre.set(...lobe.at).addScaledVector(out, lobe.r * depth)

    right.set(rand() - 0.5, (rand() - 0.5) * 0.7, rand() - 0.5).normalize()
    up.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(right).normalize()
    const half = (size * (0.7 + rand() * 0.6)) / 2

    // Deep inside and low down get less of the sky.
    const height = (centre.y - low) / (high - low)
    const tone = (0.3 + 0.7 * ((depth - 0.5) / 0.5)) * (0.55 + 0.45 * height) * (0.85 + rand() * 0.3)

    const first = position.length / 3
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      corner.copy(centre).addScaledVector(right, a * half).addScaledVector(up, b * half)
      position.push(corner.x, corner.y, corner.z)
      normal.push(out.x, out.y * 0.8 + 0.35, out.z)
      uv.push((a + 1) / 2, (b + 1) / 2)
      color.push(tone, tone, tone)
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  geometry.setIndex(index)
  geometry.normalizeNormals()
  return geometry
}

/** One tapering limb between two points. */
function limb(from: [number, number, number], to: [number, number, number], r0: number, r1: number) {
  const a = new THREE.Vector3(...from)
  const b = new THREE.Vector3(...to)
  const geometry = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), 8)
  const turn = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    b.clone().sub(a).normalize(),
  )
  geometry.applyQuaternion(turn)
  geometry.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return geometry
}

/** About 4.5 m tall at scale 1. */
const TREE_LOBES: Lobe[][] = [
  [
    { at: [0, 3.3, 0], r: 1.15 },
    { at: [0.85, 2.75, 0.25], r: 0.8 },
    { at: [-0.75, 2.85, -0.35], r: 0.85 },
    { at: [0.1, 2.7, 0.85], r: 0.7 },
    { at: [-0.15, 2.65, -0.9], r: 0.7 },
    { at: [0.45, 2, -0.45], r: 0.6 },
    { at: [-0.4, 1.95, 0.5], r: 0.62 },
  ],
  [
    { at: [0.1, 3.5, 0.1], r: 1 },
    { at: [-0.5, 2.8, 0.45], r: 0.9 },
    { at: [0.65, 2.7, -0.3], r: 0.85 },
    { at: [0.2, 4.1, -0.1], r: 0.6 },
    { at: [0.05, 2, 0.35], r: 0.65 },
  ],
  // Broad and low.
  [
    { at: [0, 2.9, 0], r: 0.95 },
    { at: [1.15, 2.45, 0.1], r: 0.8 },
    { at: [-1.1, 2.55, 0.3], r: 0.85 },
    { at: [0.3, 2.4, -1], r: 0.75 },
    { at: [-0.25, 2.3, 1.05], r: 0.75 },
  ],
  // Tall and narrow.
  [
    { at: [0, 4.4, 0], r: 0.6 },
    { at: [0.15, 3.6, 0.1], r: 0.8 },
    { at: [-0.15, 2.7, -0.1], r: 0.9 },
    { at: [0.1, 1.9, 0.05], r: 0.75 },
  ],
]

/** Leaf cards over the faces of a block 0.5 wide, 1 tall and 0.6 deep. */
function hedgeGeometry(): THREE.BufferGeometry {
  const rand = rng(8701)
  const position: number[] = []
  const normal: number[] = []
  const uv: number[] = []
  const color: number[] = []
  const index: number[] = []
  const [hw, hd] = [0.25, 0.3]
  const faces: { out: [number, number, number]; share: number }[] = [
    { out: [0, 0, 1], share: 0.36 },
    { out: [0, 0, -1], share: 0.36 },
    { out: [0, 1, 0], share: 0.28 },
  ]
  const at = new THREE.Vector3()
  const right = new THREE.Vector3()
  const up = new THREE.Vector3()
  const corner = new THREE.Vector3()
  for (const { out, share } of faces) {
    for (let i = 0; i < 190 * share; i++) {
      const [a, b] = [rand() * 2 - 1, rand()]
      const deep = rand() * 0.07
      if (out[1]) at.set(a * hw, 1 - deep, (b * 2 - 1) * hd)
      else at.set(a * hw, b * 0.98, out[2] * (hd - deep))
      right.set(rand() - 0.5, rand() - 0.5, rand() - 0.5)
      up.set(...out).addScaledVector(right, 0.9).normalize()
      right.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(up).normalize()
      up.cross(right).normalize()
      const half = 0.075 + rand() * 0.05
      const tone = (0.62 + 0.38 * at.y) * (1 - deep * 6) * (0.75 + rand() * 0.35)
      const first = position.length / 3
      for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        corner.copy(at).addScaledVector(right, s * half).addScaledVector(up, t * half)
        position.push(corner.x, corner.y, corner.z)
        normal.push(out[0] + (rand() - 0.5) * 0.7, out[1] + 0.35, out[2] + (rand() - 0.5) * 0.7)
        uv.push((s + 1) / 2, (t + 1) / 2)
        color.push(tone, tone, tone)
      }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3)
    }
  }
  return built(position, normal, color, index, uv)
}

function built(position: number[], normal: number[], color: number[], index: number[], uv: number[]) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  geometry.setIndex(index)
  geometry.normalizeNormals()
  return geometry
}

/** Arching blades from one root, some ending in a pale plume. About 0.9 m across. */
function clumpGeometry(): THREE.BufferGeometry {
  const rand = rng(8803)
  const position: number[] = []
  const normal: number[] = []
  const uv: number[] = []
  const color: number[] = []
  const index: number[] = []
  const STEPS = 5
  for (let i = 0; i < 150; i++) {
    const plume = i % 9 === 0
    const turn = rand() * Math.PI * 2
    const [cx, cz] = [Math.cos(turn), Math.sin(turn)]
    const tall = plume ? 0.85 + rand() * 0.2 : 0.4 + rand() * 0.35
    const reach = plume ? 0.12 + rand() * 0.16 : 0.18 + rand() * 0.3
    const root = rand() * 0.09
    const wide = plume ? 0.005 : 0.007 + rand() * 0.005
    const light = 0.65 + rand() * 0.35
    const first = position.length / 3
    for (let s = 0; s <= STEPS; s++) {
      const t = s / STEPS
      const out = root + reach * t ** 1.8
      const y = tall * (plume ? t : Math.sin(t * 1.9) / Math.sin(Math.PI / 2))
      const half = plume ? (t > 0.7 ? 0.022 * (1.05 - t) / 0.3 + 0.004 : wide) : wide * (1 - t * 0.92)
      const shade = light * (0.4 + 0.6 * t)
      const tint = plume && t > 0.65 ? [1.15, 0.92, 0.95] : [shade, shade, shade * 0.95]
      for (const side of [-1, 1]) {
        position.push(cx * out - cz * half * side, y, cz * out + cx * half * side)
        normal.push(cx * 0.5, 0.85, cz * 0.5)
        uv.push(0.5, 0.5)
        color.push(...tint)
      }
      if (s < STEPS) {
        const n = first + s * 2
        index.push(n, n + 1, n + 3, n, n + 3, n + 2)
      }
    }
  }
  return built(position, normal, color, index, uv)
}

/** Strips and blades with their own colours: what palms and flowers are cut from. */
function cutter() {
  const position: number[] = []
  const normal: number[] = []
  const color: number[] = []
  const uv: number[] = []
  const index: number[] = []
  const point = (at: THREE.Vector3, facing: THREE.Vector3, tone: THREE.Color, shade: number) => {
    position.push(at.x, at.y, at.z)
    normal.push(facing.x, facing.y, facing.z)
    color.push(tone.r * shade, tone.g * shade, tone.b * shade)
    uv.push(0.5, 0.5)
    return position.length / 3 - 1
  }
  return {
    point,
    face: (...corners: number[]) => index.push(...corners),
    done: () => built(position, normal, color, index, uv),
  }
}

/** Ringed trunk, 4 m of it, leaning a little. */
function palmTrunk(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const at = (y: number): [number, number, number] => [0.1 * (y / 4) ** 2, y, 0.04 * Math.sin(y)]
  const rings = 20
  for (let i = 0; i < rings; i++) {
    const [low, high] = [(i / rings) * 4 - 0.02, ((i + 1) / rings) * 4]
    const wide = 0.105 + 0.075 * (1 - i / rings) ** 3
    // Each ring flares over the one below it, which is the stub of an old leaf.
    parts.push(limb(at(Math.max(low, -0.05)), at(high), wide * 0.9, wide * 1.06))
  }
  return mergeGeometries(parts)!
}

/** Fan leaves on long stalks, about 2.4 m across and up to 5 m high; the oldest hang brown. */
function palmGeometry(): THREE.BufferGeometry {
  const rand = rng(8907)
  const { point, face, done } = cutter()
  const root = new THREE.Vector3(0.1, 4, -0.03)
  const up = new THREE.Vector3(0, 1, 0)
  const leaves = 52
  const blades = 18
  for (let i = 0; i < leaves; i++) {
    const age = i / (leaves - 1)
    const turn = i * 2.39996 + (rand() - 0.5) * 0.3
    const rise = 1.4 - age ** 0.85 * 2.3 + (rand() - 0.5) * 0.25
    const dead = age > 0.88
    const tone = new THREE.Color(dead ? '#8A7046' : age > 0.7 ? '#86A052' : '#78A654')
    const out = new THREE.Vector3(Math.cos(turn) * Math.cos(rise), Math.sin(rise), Math.sin(turn) * Math.cos(rise))
    const side = new THREE.Vector3(-Math.sin(turn), 0, Math.cos(turn))
    const over = side.clone().cross(out).multiplyScalar(-1).normalize()
    if (over.y < 0) over.multiplyScalar(-1)
    const stalk = dead ? 0.35 : 0.34 + rand() * 0.26
    const hub = root.clone().addScaledVector(out, stalk).addScaledVector(up, -0.05 * age)
    const facing = over.clone().addScaledVector(out, 0.35).addScaledVector(up, 0.35).normalize()
    const [a, b, c, e] = [root.clone().addScaledVector(side, -0.014), root.clone().addScaledVector(side, 0.014), hub.clone().addScaledVector(side, 0.009), hub.clone().addScaledVector(side, -0.009)]
      .map((one) => point(one, facing, tone, 0.85))
    face(a, b, c, a, c, e)
    const long = (dead ? 0.42 : 0.6) * (0.9 + rand() * 0.2)
    for (let n = 0; n < blades; n++) {
      const spread = ((n + 0.5) / blades - 0.5) * 4.1
      const wide = 4.1 / blades / 2
      const reach = long * (0.72 + 0.28 * Math.cos(spread * 0.62)) * (0.92 + rand() * 0.16)
      const along = (angle: number, r: number, drop: number) =>
        hub.clone()
          .addScaledVector(out, Math.cos(angle) * r)
          .addScaledVector(side, Math.sin(angle) * r)
          .addScaledVector(over, -0.1 * Math.abs(Math.sin(angle)) * r)
          .addScaledVector(up, -drop)
      // Pleated: the two halves of a blade catch the light differently.
      const light = 0.8 + rand() * 0.35
      const start = point(hub, facing, tone, light * 0.65)
      const left = point(along(spread - wide, reach * 0.62, 0.015), facing, tone, light * 0.78)
      const right = point(along(spread + wide, reach * 0.62, 0.015), facing, tone, light * 1.1)
      const tip = point(along(spread + (rand() - 0.5) * 0.06, reach, 0.05 + rand() * 0.09), facing, tone, light * 1.15)
      face(start, left, right, left, tip, right)
    }
  }
  return done()
}

/** Broad arching leaves and red-orange flower spikes. About 0.9 m across and 0.95 high. */
function flowerGeometry(): THREE.BufferGeometry {
  const rand = rng(8951)
  const { point, face, done } = cutter()
  const at = new THREE.Vector3()
  const facing = new THREE.Vector3()
  const strip = (turn: number, steps: number, line: (t: number) => { out: number; y: number; half: number }, tone: (t: number) => [THREE.Color, number]) => {
    const [cx, cz] = [Math.cos(turn), Math.sin(turn)]
    let last: number[] = []
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      const { out, y, half } = line(t)
      const [color, shade] = tone(t)
      facing.set(cx * 0.35, 0.9, cz * 0.35).normalize()
      // Folded along the middle, so a leaf has a light and a dark side.
      const row = [-1, 0, 1].map((side) => point(at.set(cx * out - cz * half * side, y + Math.abs(side) * half * 0.35, cz * out + cx * half * side), facing, color, shade * (side < 0 ? 0.82 : side > 0 ? 1.08 : 1.2)))
      if (last.length) for (const k of [0, 1]) face(last[k], last[k + 1], row[k + 1], last[k], row[k + 1], row[k])
      last = row
    }
  }
  const greens = ['#4F7F3A', '#5F9142', '#457537'].map((one) => new THREE.Color(one))
  for (let i = 0; i < 58; i++) {
    // Outer leaves lie low and reach out; the ones in the middle stand.
    const low = (i % 4) / 3
    const tall = 0.62 - low * 0.34 + rand() * 0.16
    const reach = 0.12 + low * 0.2 + rand() * 0.08
    const wide = 0.034 + rand() * 0.022
    const root = 0.02 + rand() * 0.05
    const green = greens[i % 3]
    const light = 0.75 + rand() * 0.4
    strip(
      rand() * Math.PI * 2,
      7,
      (t) => ({ out: root + reach * (0.55 * t + 0.45 * t ** 2), y: tall * Math.sin(t * 1.85), half: wide * Math.max(0.03, Math.sin(Math.PI * (0.04 + t * 0.96)) ** 1.1) }),
      (t) => [green, light * (0.7 + 0.6 * t)],
    )
  }
  const reds = ['#E0502B', '#EE7A2E', '#D63A2C'].map((one) => new THREE.Color(one))
  for (let i = 0; i < 13; i++) {
    const turn = i * 2.4 + rand()
    const [lean, tall] = [0.08 + rand() * 0.24, 0.68 + rand() * 0.24]
    strip(turn, 4, (t) => ({ out: lean * t, y: tall * t, half: 0.007 }), () => [greens[1], 0.9])
    // Bracts up the last third, each way in turn.
    for (let k = 0; k < 7; k++) {
      const t = 0.66 + k * 0.055
      const long = 0.1 - k * 0.007
      const base = { out: lean * t, y: tall * t }
      const away = turn + (k % 2 ? 1.2 : -1.2) + (rand() - 0.5)
      const [fx, fz] = [Math.cos(turn) * base.out, Math.sin(turn) * base.out]
      const [cx, cz] = [Math.cos(away), Math.sin(away)]
      facing.set(cx * 0.6, 0.7, cz * 0.6).normalize()
      const petal = (r: number, y: number, side: number, shade: number) =>
        point(at.set(fx + cx * r - cz * side, base.y + y, fz + cz * r + cx * side), facing, reds[(i + (k > 4 ? 1 : 0)) % 3], shade)
      const [a, b, c, e] = [petal(0, 0, 0, 0.8), petal(long * 0.5, long * 0.42, -0.021, 0.95), petal(long * 0.5, long * 0.42, 0.021, 1.15), petal(long, long * 0.95, 0, 1.25)]
      face(a, b, c, b, e, c)
    }
  }
  return done()
}

interface FoliageKit {
  palm: THREE.BufferGeometry
  palmTrunk: THREE.BufferGeometry
  flowers: THREE.BufferGeometry
  leaf: THREE.MeshStandardMaterial
  bark: THREE.MeshStandardMaterial
  blade: THREE.MeshStandardMaterial
  crowns: THREE.BufferGeometry[]
  shrub: THREE.BufferGeometry
  hedge: THREE.BufferGeometry
  clump: THREE.BufferGeometry
  reed: THREE.MeshStandardMaterial
  trunk: THREE.BufferGeometry
  tuft: THREE.BufferGeometry
}

let kit: FoliageKit | null = null

/** Built once and kept, like the surface materials. */
function foliageKit(): FoliageKit {
  if (kit) return kit

  const blades = [0, 1, 2].map((i) => {
    const card = new THREE.PlaneGeometry(0.34, 0.16)
    card.translate(0, 0.075, 0)
    card.rotateY((i * Math.PI) / 3)
    return card
  })
  const tuft = mergeGeometries(blades)!
  // Upright, so a tuft takes the same light as the lawn it stands in.
  const up = tuft.getAttribute('normal')
  for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0)
  tuft.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(new Float32Array(up.count * 3).fill(1), 3),
  )

  kit = {
    leaf: cardMaterial(canvasTexture(256, drawLeaves), 0.45),
    blade: cardMaterial(canvasTexture(128, drawBlades), 0.4),
    bark: new THREE.MeshStandardMaterial({ color: '#6A5747', roughness: 0.95 }),
    crowns: TREE_LOBES.map((lobes, i) => crownGeometry(8101 + i * 97, lobes, 560, 0.62)),
    shrub: crownGeometry(
      8501,
      [
        { at: [0, 0.42, 0], r: 0.45 },
        { at: [0.38, 0.32, 0.12], r: 0.34 },
        { at: [-0.34, 0.33, -0.1], r: 0.36 },
      ],
      170,
      0.32,
    ),
    hedge: hedgeGeometry(),
    clump: clumpGeometry(),
    palm: palmGeometry(),
    palmTrunk: palmTrunk(),
    flowers: flowerGeometry(),
    reed: new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }),
    trunk: mergeGeometries([
      limb([0, -0.05, 0], [0.05, 1.5, 0.03], 0.15, 0.11),
      limb([0.05, 1.45, 0.03], [0.02, 3.2, 0], 0.11, 0.05),
      limb([0.05, 1.6, 0.03], [0.75, 2.7, 0.2], 0.07, 0.03),
      limb([0.04, 1.75, 0.02], [-0.65, 2.8, -0.3], 0.07, 0.03),
    ])!,
    tuft,
  }
  return kit
}

export interface Plant {
  x: number
  z: number
  scale: number
  turn: number
  tint: string
  /** On top of `scale`, along x, y and z. */
  stretch?: [number, number, number]
}

/** Many plants of one shape in one draw call. */
function Instances({
  geometry,
  material,
  plants,
  tinted = true,
  shadows,
}: {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  plants: Plant[]
  tinted?: boolean
  shadows: boolean
}) {
  const ref = useRef<THREE.InstancedMesh>(null)

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const place = new THREE.Object3D()
    const tint = new THREE.Color()
    plants.forEach((plant, i) => {
      place.position.set(plant.x, 0, plant.z)
      place.rotation.set(0, plant.turn, 0)
      place.scale.set(...(plant.stretch ?? [1, 1, 1])).multiplyScalar(plant.scale)
      place.updateMatrix()
      mesh.setMatrixAt(i, place.matrix)
      if (tinted) mesh.setColorAt(i, tint.set(plant.tint))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [plants, tinted])

  if (plants.length === 0) return null
  return (
    <instancedMesh
      key={plants.length}
      ref={ref}
      args={[geometry, material, plants.length]}
      castShadow={shadows}
      receiveShadow={shadows}
      // Thousands of blades, and nothing here is ever pointed at.
      raycast={() => null}
    />
  )
}

export function Trees({
  plants,
  shadows = true,
  shape: from = 0,
}: {
  plants: Plant[]
  shadows?: boolean
  /** Which crown the first tree gets; the rest take turns. */
  shape?: number
}) {
  const { leaf, bark, crowns, trunk } = foliageKit()
  const groups = useMemo(
    () => crowns.map((_, shape) => plants.filter((__, i) => (i + from) % crowns.length === shape)),
    [plants, crowns, from],
  )
  return (
    <>
      <Instances geometry={trunk} material={bark} plants={plants} tinted={false} shadows={shadows} />
      {groups.map((group, shape) => (
        <Instances key={shape} geometry={crowns[shape]} material={leaf} plants={group} shadows={shadows} />
      ))}
    </>
  )
}

export function Shrubs({ plants }: { plants: Plant[] }) {
  const { leaf, shrub } = foliageKit()
  return <Instances geometry={shrub} material={leaf} plants={plants} shadows />
}

export function Hedges({ plants }: { plants: Plant[] }) {
  const { leaf, hedge } = foliageKit()
  return <Instances geometry={hedge} material={leaf} plants={plants} shadows />
}

export function GrassClumps({ plants }: { plants: Plant[] }) {
  const { reed, clump } = foliageKit()
  return <Instances geometry={clump} material={reed} plants={plants} shadows />
}

export function Palms({ plants }: { plants: Plant[] }) {
  const { reed, bark, palm, palmTrunk: trunk } = foliageKit()
  return (
    <>
      <Instances geometry={trunk} material={bark} plants={plants} tinted={false} shadows />
      <Instances geometry={palm} material={reed} plants={plants} shadows />
    </>
  )
}

export function FlowerClumps({ plants }: { plants: Plant[] }) {
  const { reed, flowers } = foliageKit()
  return <Instances geometry={flowers} material={reed} plants={plants} shadows />
}

interface Rect {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

/** Standing grass near the house, kept off everything laid on the ground. */
export function GrassTufts({ yard, clear, reach }: { yard: Rect; clear: Rect[]; reach: number }) {
  const { blade, tuft } = foliageKit()
  const key = JSON.stringify([yard, clear, reach])

  const plants = useMemo(() => {
    const [area, keep, out] = JSON.parse(key) as [Rect, Rect[], number]
    const rand = rng(9001)
    const tints = ['#BCD084', '#C8DA92', '#B0C678', '#D0D99E']
    const width = area.maxX - area.minX + out * 2
    const depth = area.maxZ - area.minZ + out * 2
    const small = window.matchMedia?.('(max-width: 719px)').matches
    const count = Math.min(small ? 5000 : 14000, Math.round(width * depth * 22))
    const list: Plant[] = []
    for (let i = 0; i < count; i++) {
      const x = area.minX - out + rand() * width
      const z = area.minZ - out + rand() * depth
      // Shorter and sparser away from the yard, so the grass has no edge.
      const away =
        Math.max(area.minX - x, x - area.maxX, area.minZ - z, z - area.maxZ, 0) / out
      if (rand() < away * away) continue
      const scale = (0.5 + rand() * 0.55) * (1 - away * 0.45)
      const turn = rand() * Math.PI
      const tint = tints[Math.floor(rand() * tints.length)]
      const taken = [area, ...keep].some(
        (r) => x > r.minX - 0.08 && x < r.maxX + 0.08 && z > r.minZ - 0.08 && z < r.maxZ + 0.08,
      )
      if (!taken) list.push({ x, z, scale, turn, tint })
    }
    return list
  }, [key])

  return <Instances geometry={tuft} material={blade} plants={plants} shadows={false} />
}

/** Soft dark ground where a building meets it and little sky gets in. */
export function ContactShade({ area, y }: { area: Rect; y: number }) {
  const SPREAD = 1.4
  const width = area.maxX - area.minX + SPREAD * 2
  const depth = area.maxZ - area.minZ + SPREAD * 2

  const material = useMemo(() => {
    const map = canvasTexture(256, (ctx) => {
      const px = 256 / width
      const pz = 256 / depth
      ctx.filter = `blur(${Math.round((SPREAD * 0.42 * (px + pz)) / 2)}px)`
      ctx.fillStyle = '#000'
      ctx.fillRect(SPREAD * 0.75 * px, SPREAD * 0.75 * pz, 256 - SPREAD * 1.5 * px, 256 - SPREAD * 1.5 * pz)
    })
    return new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.5, depthWrite: false })
  }, [width, depth])

  useEffect(
    () => () => {
      material.map?.dispose()
      material.dispose()
    },
    [material],
  )

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[(area.minX + area.maxX) / 2, y, (area.minZ + area.maxZ) / 2]}
      material={material}
      renderOrder={1}
    >
      <planeGeometry args={[width, depth]} />
    </mesh>
  )
}
