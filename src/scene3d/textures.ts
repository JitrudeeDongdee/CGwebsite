import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { PATTERN_SPEC, type SurfacePattern } from '../drawing/materials'
import { PHOTO_SURFACES } from './photoSurfaces'

/**
 * Draws every surface pattern in `PATTERN_SPEC` onto a canvas, and builds the
 * three.js materials that use them.
 *
 * Why drawn in code and not loaded as image files: a bitmap set big enough to
 * read close up is megabytes the designer would have to download, every file
 * carries a licence we would have to keep track of, and a tiling photo of
 * someone else's brickwork is still someone else's brickwork. A drawn pattern
 * is a few kB of code, tiles seamlessly by construction, and tints to any
 * colour because it is drawn in greys that the material's `color` multiplies.
 *
 * Most now have a CC0 photograph too (`photoSurfaces.ts`). The drawing is what
 * the view OPENS with, and what stays if the photo never arrives; the photo is
 * fetched only for the patterns the house on screen wears, and swapped in.
 */

export type { SurfacePattern }

/**
 * Pixels per texture, and the coordinate space the patterns are DRAWN in.
 *
 * ⚠️ These are deliberately different. Generating one pattern means a
 * `getImageData` → per-pixel loop → `putImageData` over the whole canvas, and
 * measured in the browser that cost **1.55 s for the five patterns a scene
 * actually uses at 512², against 363 ms at 256²** — all of it blocking the
 * main thread at the moment the customer opens the 3D view. At the sizes
 * these tile to (0.5–3 m) and the distance the house is viewed from, 256 is
 * indistinguishable.
 *
 * The drawing code keeps working in 512 units and the context is scaled, so
 * a 5 px mortar joint stays 5/512 of a tile instead of silently doubling in
 * relative width.
 */
const SIZE = 256
const UNIT = 512

/** Deterministic noise, so a reload never redraws a different wall. */
function rng(seed: number): () => number {
  let s = (seed || 1) >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

function surface(): { el: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const el = document.createElement('canvas')
  el.width = SIZE
  el.height = SIZE
  const ctx = el.getContext('2d')
  if (!ctx) throw new Error('2d canvas unavailable')
  // Draw in UNIT space whatever the pixel size.
  ctx.scale(SIZE / UNIT, SIZE / UNIT)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, UNIT, UNIT)
  return { el, ctx }
}

/** Per-pixel grain. Seamless by construction: every pixel is independent. */
function grain(ctx: CanvasRenderingContext2D, amount: number, seed: number): void {
  const image = ctx.getImageData(0, 0, SIZE, SIZE)
  const data = image.data
  const rand = rng(seed)
  for (let i = 0; i < data.length; i += 4) {
    const n = (rand() - 0.5) * amount * 255
    data[i] = Math.min(255, Math.max(0, data[i] + n))
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n))
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n))
  }
  ctx.putImageData(image, 0, 0)
}

/**
 * Soft blotches for mottling. Each is drawn nine times, offset by ±UNIT, so
 * one that overlaps an edge continues on the opposite edge and the tile has
 * no visible seam.
 */
function blotches(
  ctx: CanvasRenderingContext2D,
  count: number,
  radius: number,
  alpha: number,
  seed: number,
): void {
  const rand = rng(seed)
  for (let i = 0; i < count; i++) {
    const x = rand() * UNIT
    const y = rand() * UNIT
    const r = radius * (0.5 + rand())
    const dark = rand() > 0.5
    for (const ox of [-UNIT, 0, UNIT]) {
      for (const oy of [-UNIT, 0, UNIT]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r)
        const tone = dark ? '0,0,0' : '255,255,255'
        g.addColorStop(0, `rgba(${tone},${alpha})`)
        g.addColorStop(1, `rgba(${tone},0)`)
        ctx.fillStyle = g
        ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2)
      }
    }
  }
}

function fill(ctx: CanvasRenderingContext2D, grey: number): void {
  ctx.fillStyle = `rgb(${grey},${grey},${grey})`
  ctx.fillRect(0, 0, UNIT, UNIT)
}

function plaster(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 246)
  blotches(ctx, 24, 70, 0.05, 11)
  grain(ctx, 0.07, 7)
  return el
}

function paint(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 250)
  blotches(ctx, 10, 120, 0.025, 3)
  grain(ctx, 0.025, 19)
  return el
}

/** Eight courses of stretcher bond, offset half a brick each course. */
function brick(): HTMLCanvasElement {
  const { el, ctx } = surface()
  // Mortar first; the bricks are drawn on top of it with a joint left round.
  fill(ctx, 232)
  grain(ctx, 0.05, 23)

  const courses = 8
  const h = UNIT / courses
  const w = UNIT / 4
  const joint = 5
  const rand = rng(41)

  for (let row = 0; row < courses; row++) {
    const offset = row % 2 === 0 ? 0 : -w / 2
    for (let col = -1; col <= 4; col++) {
      const x = col * w + offset
      const y = row * h
      const tone = 150 + Math.round(rand() * 55)
      ctx.fillStyle = `rgb(${tone},${tone},${tone})`
      ctx.fillRect(x + joint, y + joint, w - joint * 2, h - joint * 2)
    }
  }
  grain(ctx, 0.06, 59)
  return el
}

/** Horizontal weatherboard: four boards with a shadow line under each lap. */
function woodLap(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 242)
  const boards = 4
  const h = UNIT / boards
  const rand = rng(97)

  for (let i = 0; i < boards; i++) {
    const y = i * h
    const tone = 225 + Math.round(rand() * 25)
    ctx.fillStyle = `rgb(${tone},${tone},${tone})`
    ctx.fillRect(0, y, UNIT, h)
    // Grain: long streaks along the board.
    for (let g = 0; g < 26; g++) {
      const gy = y + rand() * h
      ctx.strokeStyle = `rgba(0,0,0,${0.03 + rand() * 0.05})`
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, gy)
      ctx.bezierCurveTo(UNIT / 3, gy + 2, (UNIT / 3) * 2, gy - 2, UNIT, gy)
      ctx.stroke()
    }
    // The lap casts a shadow on the board below it.
    const shade = ctx.createLinearGradient(0, y, 0, y + 10)
    shade.addColorStop(0, 'rgba(0,0,0,0.45)')
    shade.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = shade
    ctx.fillRect(0, y, UNIT, 10)
  }
  grain(ctx, 0.04, 131)
  return el
}

/** Vertical fibre-cement planks with a V-groove between them. */
function fibre(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 246)
  const planks = 3
  const w = UNIT / planks
  for (let i = 0; i < planks; i++) {
    const x = i * w
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    ctx.fillRect(x, 0, 4, UNIT)
    ctx.fillStyle = 'rgba(255,255,255,0.5)'
    ctx.fillRect(x + 4, 0, 3, UNIT)
  }
  blotches(ctx, 14, 60, 0.03, 211)
  grain(ctx, 0.05, 29)
  return el
}

/** Smooth fibre-cement boards 20 cm deep, shadowed under each lap. */
function plank(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 246)
  const h = UNIT / 4
  for (let i = 0; i < 4; i++) {
    const shade = ctx.createLinearGradient(0, i * h, 0, (i + 1) * h)
    shade.addColorStop(0, 'rgba(0,0,0,0.42)')
    shade.addColorStop(0.05, 'rgba(0,0,0,0.12)')
    shade.addColorStop(0.12, 'rgba(0,0,0,0.02)')
    shade.addColorStop(1, 'rgba(255,255,255,0.12)')
    ctx.fillStyle = shade
    ctx.fillRect(0, i * h, UNIT, h)
  }
  grain(ctx, 0.03, 47)
  return el
}

/** Coursed split stone: staggered blocks with a deep joint. */
function stone(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 205)
  const courses = 6
  const h = UNIT / courses
  const rand = rng(313)

  for (let row = 0; row < courses; row++) {
    let x = -rand() * 80
    const y = row * h
    while (x < UNIT) {
      const w = 60 + rand() * 90
      const tone = 215 + Math.round(rand() * 40)
      ctx.fillStyle = `rgb(${tone},${tone},${tone})`
      ctx.beginPath()
      ctx.rect(x + 4, y + 4, w - 8, h - 8)
      ctx.fill()
      // Each block picks up its own light and shade.
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x + 4, y + 5)
      ctx.lineTo(x + w - 4, y + 5)
      ctx.stroke()
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'
      ctx.beginPath()
      ctx.moveTo(x + 4, y + h - 5)
      ctx.lineTo(x + w - 4, y + h - 5)
      ctx.stroke()
      x += w
    }
  }
  grain(ctx, 0.09, 457)
  return el
}

/** Board-formed concrete: wide panels, tie holes, faint pour lines. */
function concrete(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 240)
  blotches(ctx, 30, 90, 0.045, 613)
  const rand = rng(673)
  for (let i = 0; i < 4; i++) {
    const y = (i * UNIT) / 4
    ctx.fillStyle = 'rgba(0,0,0,0.12)'
    ctx.fillRect(0, y, UNIT, 2)
    // Form-tie holes sit on the board joints.
    for (let h = 0; h < 2; h++) {
      const x = 40 + rand() * (UNIT - 80)
      ctx.fillStyle = 'rgba(0,0,0,0.25)'
      ctx.beginPath()
      ctx.arc(x, y + 1, 4, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  grain(ctx, 0.05, 787)
  return el
}

/**
 * Pantile roofing, as laid in Thailand: a wave running down the slope with a
 * course line across it. V is always the slope direction (see `buildRoof`),
 * so the waves run the right way on every roof shape.
 */
function roofTile(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 238)
  const waves = 3
  const w = UNIT / waves
  for (let i = 0; i < waves; i++) {
    const x = i * w
    const g = ctx.createLinearGradient(x, 0, x + w, 0)
    g.addColorStop(0, 'rgba(0,0,0,0.38)')
    g.addColorStop(0.22, 'rgba(0,0,0,0.05)')
    g.addColorStop(0.5, 'rgba(255,255,255,0.45)')
    g.addColorStop(0.78, 'rgba(0,0,0,0.05)')
    g.addColorStop(1, 'rgba(0,0,0,0.38)')
    ctx.fillStyle = g
    ctx.fillRect(x, 0, w, UNIT)
  }
  // Course line: the bottom edge of the tile above, overlapping this one.
  const lap = ctx.createLinearGradient(0, 0, 0, 26)
  lap.addColorStop(0, 'rgba(0,0,0,0.5)')
  lap.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = lap
  ctx.fillRect(0, 0, UNIT, 26)
  ctx.fillStyle = 'rgba(0,0,0,0.22)'
  ctx.fillRect(0, 0, UNIT, 3)
  grain(ctx, 0.04, 911)
  return el
}

/** Trapezoidal metal sheet: ribs down the slope, no cross joint. */
function roofMetal(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 246)
  const ribs = 4
  const w = UNIT / ribs
  for (let i = 0; i < ribs; i++) {
    const x = i * w
    ctx.fillStyle = 'rgba(0,0,0,0.3)'
    ctx.fillRect(x, 0, 7, UNIT)
    ctx.fillStyle = 'rgba(255,255,255,0.65)'
    ctx.fillRect(x + 7, 0, 10, UNIT)
    ctx.fillStyle = 'rgba(0,0,0,0.08)'
    ctx.fillRect(x + w - 16, 0, 9, UNIT)
  }
  grain(ctx, 0.02, 1013)
  return el
}

/** Asphalt shingle: staggered tabs with a shadow under each course. */
function roofShingle(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 232)
  const courses = 4
  const h = UNIT / courses
  const w = UNIT / 3
  const rand = rng(1217)
  for (let row = 0; row < courses; row++) {
    const y = row * h
    const offset = row % 2 === 0 ? 0 : -w / 2
    for (let col = -1; col <= 3; col++) {
      const x = col * w + offset
      const tone = 215 + Math.round(rand() * 35)
      ctx.fillStyle = `rgb(${tone},${tone},${tone})`
      ctx.fillRect(x + 3, y + 4, w - 6, h - 6)
    }
    const shade = ctx.createLinearGradient(0, y, 0, y + 12)
    shade.addColorStop(0, 'rgba(0,0,0,0.5)')
    shade.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = shade
    ctx.fillRect(0, y, UNIT, 12)
  }
  grain(ctx, 0.08, 1319)
  return el
}

/** Flat concrete deck: panel joints and a weathered wash. */
function roofFlat(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 242)
  blotches(ctx, 20, 110, 0.04, 1409)
  ctx.fillStyle = 'rgba(0,0,0,0.16)'
  ctx.fillRect(0, 0, UNIT, 3)
  ctx.fillRect(0, 0, 3, UNIT)
  grain(ctx, 0.04, 1511)
  return el
}

/** Mown grass: fine mottle, no features big enough to read as a repeat. */
function grass(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 232)
  blotches(ctx, 40, 60, 0.07, 1601)
  const rand = rng(1709)
  for (let i = 0; i < 1800; i++) {
    const x = rand() * UNIT
    const y = rand() * UNIT
    ctx.strokeStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '0,0,0'},${0.05 + rand() * 0.12})`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + (rand() - 0.5) * 4, y - 3 - rand() * 4)
    ctx.stroke()
  }
  grain(ctx, 0.1, 1811)
  return el
}

/** Paving: one slab per tile, with a joint along two edges. */
function paving(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 244)
  blotches(ctx, 16, 80, 0.035, 1901)
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  ctx.fillRect(0, 0, UNIT, 6)
  ctx.fillRect(0, 0, 6, UNIT)
  ctx.fillStyle = 'rgba(255,255,255,0.4)'
  ctx.fillRect(0, 6, UNIT, 3)
  ctx.fillRect(6, 0, 3, UNIT)
  grain(ctx, 0.05, 2003)
  return el
}

/**
 * Loose chippings. Drawn as many small overlapping stones rather than noise:
 * noise reads as dirt at this tile size, while discrete stones with their
 * own highlight and shadow read as gravel even at a glance.
 */
function gravel(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 236)
  const rand = rng(2111)
  for (let i = 0; i < 900; i++) {
    const x = rand() * UNIT
    const y = rand() * UNIT
    const r = 3 + rand() * 7
    const tone = 196 + Math.floor(rand() * 54)
    ctx.fillStyle = `rgb(${tone},${tone},${tone - 2})`
    ctx.beginPath()
    ctx.ellipse(x, y, r, r * (0.6 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2)
    ctx.fill()
    // One lit edge and one shaded, which is what gives each stone its form.
    ctx.strokeStyle = `rgba(255,255,255,${0.12 + rand() * 0.18})`
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.arc(x, y, r, Math.PI * 1.1, Math.PI * 1.8)
    ctx.stroke()
    ctx.strokeStyle = `rgba(0,0,0,${0.08 + rand() * 0.12})`
    ctx.beginPath()
    ctx.arc(x, y, r, Math.PI * 0.1, Math.PI * 0.8)
    ctx.stroke()
  }
  grain(ctx, 0.08, 2131)
  return el
}

/**
 * Herringbone brick paving, as the path to the steps is laid in the render.
 * The pairs run at right angles to each other, which is the whole point of
 * the pattern and the thing that makes it read as laid rather than printed.
 */
function cobble(): HTMLCanvasElement {
  const { el, ctx } = surface()
  fill(ctx, 206)
  const rand = rng(2221)
  const B = UNIT / 4           // brick length
  const W = B / 2              // brick width
  ctx.lineWidth = 2
  for (let row = -1; row < 5; row++) {
    for (let col = -1; col < 5; col++) {
      const ox = col * B
      const oy = row * B
      // Two bricks per cell, at right angles — the herringbone unit.
      const pairs: [number, number, number, number][] = [
        [ox, oy, B, W],
        [ox + B - W, oy + W, W, B],
      ]
      for (const [bx, by, bw, bh] of pairs) {
        const tone = 186 + Math.floor(rand() * 44)
        ctx.fillStyle = `rgb(${tone},${tone - 4},${tone - 10})`
        ctx.fillRect(bx + 1.5, by + 1.5, bw - 3, bh - 3)
        ctx.strokeStyle = 'rgba(0,0,0,0.2)'
        ctx.strokeRect(bx + 1.5, by + 1.5, bw - 3, bh - 3)
      }
    }
  }
  grain(ctx, 0.06, 2237)
  return el
}

const DRAW: Record<SurfacePattern, () => HTMLCanvasElement> = {
  plaster,
  paint,
  brick,
  woodLap,
  fibre,
  plank,
  stone,
  concrete,
  roofTile,
  roofMetal,
  roofShingle,
  roofFlat,
  grass,
  paving,
  gravel,
  cobble,
  woodUpright: woodLap,
  floorWood: woodLap,
}

interface PatternTextures {
  map: THREE.Texture
  bump: THREE.Texture
  /** Flat until the photo arrives; only patterns that have one. */
  normal?: THREE.Texture
}

const cache = new Map<SurfacePattern, PatternTextures>()

/** One pixel pointing straight out: a surface with no relief. */
function flatNormal(): THREE.Texture {
  const el = document.createElement('canvas')
  el.width = 1
  el.height = 1
  const ctx = el.getContext('2d')!
  ctx.fillStyle = 'rgb(128,128,255)'
  ctx.fillRect(0, 0, 1, 1)
  const texture = new THREE.CanvasTexture(el)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  return texture
}

/**
 * The textures for a pattern, drawn once per session and shared.
 *
 * The same canvas backs both: as a colour map it is greys the material's
 * `color` multiplies, and as a bump map the same greys read as relief —
 * which is why one drawing is enough for both jobs.
 */
export function patternTextures(pattern: SurfacePattern): PatternTextures {
  const hit = cache.get(pattern)
  if (hit) return hit

  const el = DRAW[pattern]()

  const map = new THREE.CanvasTexture(el)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 4

  const bump = new THREE.CanvasTexture(el)
  bump.wrapS = THREE.RepeatWrapping
  bump.wrapT = THREE.RepeatWrapping

  const made: PatternTextures = { map, bump }
  if (PHOTO_SURFACES[pattern]) made.normal = flatNormal()
  if (PHOTO_SURFACES[pattern]?.turned) {
    for (const texture of [map, bump, made.normal]) if (texture) texture.rotation = Math.PI / 2
  }
  cache.set(pattern, made)
  return made
}

const photographed = new Set<SurfacePattern>()

/**
 * Swaps the drawing for the photograph once that has loaded.
 *
 * Into the SAME textures, so every material wearing the pattern changes and
 * none has to be compiled again.
 */
function loadPhoto(pattern: SurfacePattern): void {
  const photo = PHOTO_SURFACES[pattern]
  if (!photo || photographed.has(pattern)) return
  photographed.add(pattern)

  const spec = PATTERN_SPEC[pattern]
  const { map, normal } = patternTextures(pattern)
  if (!normal) return
  const base = `${import.meta.env.BASE_URL}textures/${photo.turned ?? pattern}`
  const loader = new THREE.ImageLoader()
  Promise.all([loader.loadAsync(`${base}.webp`), loader.loadAsync(`${base}-normal.webp`)])
    .then(([colour, relief]) => {
      for (const [texture, image] of [[map, colour], [normal, relief]] as const) {
        // The size on the GPU is fixed at first upload, so let that one go.
        texture.dispose()
        texture.image = image
        // The UVs count tiles of the DRAWING, which may cover a different area.
        const [u, v] = [spec.tileU / photo.size, spec.tileV / photo.size]
        texture.repeat.set(...(photo.turned ? ([v, u] as const) : ([u, v] as const)))
        texture.needsUpdate = true
      }
      map.anisotropy = 8
    })
    .catch(() => {
      // Offline or blocked: the drawing stays. Asked again next time.
      photographed.delete(pattern)
    })
}

/**
 * The sky, drawn once as a vertical gradient: zenith blue down through a pale
 * horizon to the warm ground bounce below it.
 *
 * ONE drawing serves two jobs — the dome you see behind the house, and the
 * environment map that glass and metal reflect — so the reflection in a
 * window is literally the sky above it. Without an environment a reflective
 * material reflects nothing and a window is a flat tinted panel.
 */
function skyCanvas(): HTMLCanvasElement {
  if (skyEl) return skyEl

  const el = document.createElement('canvas')
  el.width = 16
  el.height = 256
  const ctx = el.getContext('2d')
  if (!ctx) throw new Error('2d canvas unavailable')

  // ⚠️ The blue is deliberately pulled DOWN towards the horizon. A sphere's
  // V is linear in polar angle, so v = 0.5 - elevation/180: a view looking
  // 15 degrees down only ever shows the top ~7 degrees of sky, which on a
  // true gradient is its palest part — the first version was physically
  // right and looked like there was no sky at all.
  const g = ctx.createLinearGradient(0, 0, 0, 256)
  g.addColorStop(0, '#2F6FB8')
  g.addColorStop(0.3, '#4E8CC9')
  g.addColorStop(0.42, '#8FC0E6')
  g.addColorStop(0.475, '#C9E0F2')
  g.addColorStop(0.497, '#E9F1F6')
  // Below the horizon: the ground bounces warm light back up.
  g.addColorStop(0.505, '#D8CDB4')
  g.addColorStop(0.6, '#9A8E76')
  g.addColorStop(1, '#6A6252')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 16, 256)

  skyEl = el
  return el
}

interface SkyPhoto {
  dome: THREE.Texture
  light: THREE.Texture
}

let skyPhoto: Promise<SkyPhoto> | null = null

/**
 * The photographed sky (Poly Haven, CC0), or null until it has loaded. One
 * file for what you see and for what lights the house, turned so its sun
 * stands where `SUN_DIRECTION` is.
 */
export function useSkyPhoto(wanted: boolean): SkyPhoto | null {
  const [photo, setPhoto] = useState<SkyPhoto | null>(null)

  useEffect(() => {
    if (!wanted) return
    let live = true
    skyPhoto ??= new THREE.ImageLoader()
      .loadAsync(`${import.meta.env.BASE_URL}textures/sky.webp`)
      .then((image) => {
        const texture = () => {
          const made = new THREE.Texture(image)
          made.colorSpace = THREE.SRGBColorSpace
          made.generateMipmaps = false
          made.minFilter = THREE.LinearFilter
          made.needsUpdate = true
          return made
        }
        const dome = texture()
        // Seen from inside, a sphere's U runs the other way round.
        dome.wrapS = THREE.RepeatWrapping
        dome.repeat.x = -1
        const light = texture()
        light.mapping = THREE.EquirectangularReflectionMapping
        return { dome, light }
      })
    skyPhoto.then(
      (made) => live && setPhoto(made),
      () => {
        // The drawn sky stays; asked for again next time.
        skyPhoto = null
      },
    )
    return () => {
      live = false
    }
  }, [wanted])

  return photo
}

let skyEl: HTMLCanvasElement | null = null
let skyEnvTexture: THREE.Texture | null = null
let skyDomeTexture: THREE.Texture | null = null

/** Equirectangular, for `PMREMGenerator` → `scene.environment`. */
export function skyEquirect(): THREE.Texture {
  if (skyEnvTexture) return skyEnvTexture
  const texture = new THREE.CanvasTexture(skyCanvas())
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.colorSpace = THREE.SRGBColorSpace
  skyEnvTexture = texture
  return texture
}

/**
 * The same gradient as a plain map for the sky dome. A sphere's V runs 0 at
 * the top pole to 1 at the bottom, which is exactly how the gradient is
 * drawn, so it needs no other handling.
 */
export function skyDomeMap(): THREE.Texture {
  if (skyDomeTexture) return skyDomeTexture
  const texture = new THREE.CanvasTexture(skyCanvas())
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  skyDomeTexture = texture
  return texture
}

/** Night gradient, shared by the dome and the environment map as by day. */
function paintNight(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const g = ctx.createLinearGradient(0, 0, 0, height)
  g.addColorStop(0, '#050A1C')
  g.addColorStop(0.3, '#0B1533')
  g.addColorStop(0.44, '#16274F')
  g.addColorStop(0.497, '#34487A')
  g.addColorStop(0.505, '#1B2230')
  g.addColorStop(1, '#0C0F16')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)
}

function nightCanvas(): HTMLCanvasElement {
  const el = document.createElement('canvas')
  el.width = 16
  el.height = 256
  const ctx = el.getContext('2d')
  if (!ctx) throw new Error('2d canvas unavailable')
  paintNight(ctx, 16, 256)
  return el
}

let nightEnvTexture: THREE.Texture | null = null
let nightDomeTexture: THREE.Texture | null = null

export function nightEquirect(): THREE.Texture {
  if (nightEnvTexture) return nightEnvTexture
  const texture = new THREE.CanvasTexture(nightCanvas())
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.colorSpace = THREE.SRGBColorSpace
  nightEnvTexture = texture
  return texture
}

export function nightDomeMap(): THREE.Texture {
  if (nightDomeTexture) return nightDomeTexture
  const texture = new THREE.CanvasTexture(nightCanvas())
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  nightDomeTexture = texture
  return texture
}

/**
 * Just after sunset: deep blue overhead, pink low down and a warm glow where
 * the sun went, with thin cloud catching the last of it.
 */
function duskCanvas(): HTMLCanvasElement {
  const el = document.createElement('canvas')
  el.width = 2048
  el.height = 1024
  const ctx = el.getContext('2d')
  if (!ctx) throw new Error('2d canvas unavailable')
  const g = ctx.createLinearGradient(0, 0, 0, 1024)
  // Pulled down towards the horizon, like the day's (see `skyCanvas`).
  g.addColorStop(0, '#22407F')
  g.addColorStop(0.24, '#3A5FA3')
  g.addColorStop(0.36, '#6C87BE')
  g.addColorStop(0.43, '#A3A4C8')
  g.addColorStop(0.475, '#D9B3BC')
  g.addColorStop(0.498, '#F0C3A6')
  g.addColorStop(0.504, '#6E6660')
  g.addColorStop(1, '#3A3833')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 2048, 1024)

  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, 2048, 512)
  ctx.clip()
  for (const [x, strength] of [[1540, 0.75], [-508, 0.75]]) {
    ctx.save()
    ctx.translate(x, 512)
    ctx.scale(3.4, 1)
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 170)
    glow.addColorStop(0, `rgba(255,190,130,${strength})`)
    glow.addColorStop(0.5, `rgba(250,160,140,${strength * 0.35})`)
    glow.addColorStop(1, 'rgba(240,150,160,0)')
    ctx.fillStyle = glow
    ctx.fillRect(-180, -180, 360, 180)
    ctx.restore()
  }
  const rand = rng(5209)
  ctx.filter = 'blur(7px)'
  for (let i = 0; i < 46; i++) {
    const y = 300 + rand() * 185
    const x = rand() * 2048
    const long = 90 + rand() * 260
    ctx.fillStyle = `rgba(${225 + rand() * 30},${165 + rand() * 40},${185 + rand() * 30},${0.05 + rand() * 0.13})`
    for (let k = 0; k < 4; k++) {
      const [cx, cy] = [x + (rand() - 0.5) * long, y + (rand() - 0.5) * 12]
      const [rx, ry] = [long * (0.3 + rand() * 0.4), 3 + rand() * 5]
      // Again off either end, so the sky has no seam where it meets itself.
      for (const wrap of [-2048, 0, 2048]) {
        ctx.beginPath()
        ctx.ellipse(cx + wrap, cy, rx, ry, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
  ctx.restore()
  return el
}

let dusk: SkyPhoto | null = null

export function duskSky(): SkyPhoto {
  if (dusk) return dusk
  const canvas = duskCanvas()
  const dome = new THREE.CanvasTexture(canvas)
  dome.colorSpace = THREE.SRGBColorSpace
  dome.wrapS = THREE.RepeatWrapping
  dome.repeat.x = -1
  const light = new THREE.CanvasTexture(canvas)
  light.colorSpace = THREE.SRGBColorSpace
  light.mapping = THREE.EquirectangularReflectionMapping
  dusk = { dome, light }
  return dusk
}

let ripples: THREE.Texture | null = null

/** Small crossing waves as a normal map, seamless because every wave fits it whole. */
export function rippleNormals(): THREE.Texture {
  if (ripples) return ripples
  const SIZE = 256
  const rand = rng(6113)
  const waves = Array.from({ length: 22 }, () => {
    const [a, b] = [Math.round((rand() - 0.5) * 18), Math.round((rand() - 0.5) * 18)]
    return { a, b: a || b ? b : 3, phase: rand() * Math.PI * 2, high: 1 / (2 + Math.hypot(a, b)) }
  })
  const data = new Uint8Array(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let [dx, dy] = [0, 0]
      for (const wave of waves) {
        const slope = Math.cos(((wave.a * x + wave.b * y) / SIZE) * Math.PI * 2 + wave.phase) * wave.high
        dx += slope * wave.a
        dy += slope * wave.b
      }
      const n = new THREE.Vector3(-dx * 0.22, -dy * 0.22, 1).normalize()
      data.set([(n.x * 0.5 + 0.5) * 255, (n.y * 0.5 + 0.5) * 255, (n.z * 0.5 + 0.5) * 255, 255], (y * SIZE + x) * 4)
    }
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  ripples = texture
  return texture
}

let glowMap: THREE.Texture | null = null

/** A soft round falloff, for light lying on a surface. */
export function glowTexture(): THREE.Texture {
  if (glowMap) return glowMap
  const el = document.createElement('canvas')
  el.width = 128
  el.height = 128
  const ctx = el.getContext('2d')
  if (!ctx) throw new Error('2d canvas unavailable')
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgb(255,255,255)')
  g.addColorStop(0.25, 'rgb(130,130,130)')
  g.addColorStop(0.6, 'rgb(28,28,28)')
  g.addColorStop(1, 'rgb(0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  glowMap = new THREE.CanvasTexture(el)
  return glowMap
}

/** Star positions on a dome of this radius. Seeded, so they never move. */
export function starPositions(radius: number, count: number): Float32Array {
  const rand = rng(4099)
  const out = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const turn = rand() * Math.PI * 2
    // Evenly over the hemisphere, stopping just short of the horizon.
    const up = 0.03 + rand() * 0.97
    const flat = Math.sqrt(1 - up * up)
    out.set([Math.cos(turn) * flat * radius, up * radius, Math.sin(turn) * flat * radius], i * 3)
  }
  return out
}

/**
 * ONE material per finish, shared by every surface wearing it.
 *
 * ⚠️ This used to be a material per surface, with the texture cloned and its
 * `repeat` set to that surface's size — because a box's UVs run 0..1 whatever
 * it measures, so a shared texture would stretch one brick over a 1 m pier
 * and an 8 m wall. That reasoning was right about the UVs and wrong about
 * where to fix it. A house is ~90 wall, trim and column boxes, so it made ~90
 * materials, and **three.js compiles a shader program per material — twice,
 * since shadows need their own depth variant.** Measured in the browser: one
 * 12-SECOND blocking task on opening the 3D view, against 1.6 s for drawing
 * all the patterns. The tiling now lives on each geometry's UVs instead (see
 * `scaleUv` in `Surfaces.tsx`), which is per-surface data where it belongs
 * and costs nothing to compile.
 *
 * Shared, so NOT disposed per surface: the cache is bounded by the handful of
 * pattern × colour pairs a scene can use, and the textures underneath are
 * shared already.
 */
const materials = new Map<string, THREE.MeshStandardMaterial>()

export function sharedMaterial(
  pattern: SurfacePattern,
  color: string,
  side?: THREE.Side,
): THREE.MeshStandardMaterial {
  const key = `${pattern}|${color}|${side ?? 'front'}`
  const hit = materials.get(key)
  if (hit) return hit

  const spec = PATTERN_SPEC[pattern]
  const { map, bump, normal } = patternTextures(pattern)
  const relief = PHOTO_SURFACES[pattern]?.relief ?? 1

  const material = new THREE.MeshStandardMaterial({
    color,
    map,
    // Set from the start even while flat: adding a map to a material in use
    // compiles its shader again.
    ...(normal
      ? { normalMap: normal, normalScale: new THREE.Vector2(relief, relief) }
      : { bumpMap: bump, bumpScale: spec.bump * 40 }),
    roughness: spec.roughness,
    metalness: spec.metalness,
    ...(side ? { side } : {}),
  })

  materials.set(key, material)
  loadPhoto(pattern)
  return material
}

/** How many tiles of a pattern fit across a given size in metres. */
export function tilesAcross(pattern: SurfacePattern, width: number, height: number): [number, number] {
  const spec = PATTERN_SPEC[pattern]
  return [Math.max(0.05, width / spec.tileU), Math.max(0.05, height / spec.tileV)]
}

/** Patterns a freshly-opened 3D view needs, in the order it needs them. */
const DEFAULT_PATTERNS: SurfacePattern[] = ['plaster', 'roofTile', 'grass', 'gravel']

/**
 * Draws the default patterns BEFORE the customer opens the 3D view.
 *
 * Generating them is the single longest thing between the click and the
 * house appearing, and it is plain CPU work with no dependency on the plan —
 * so it can happen while they are still drawing. One pattern per idle slice,
 * because doing all of them in one callback would drop frames in the 2D
 * editor, which is the thing they are actually using at that moment.
 */
export function warmDefaultPatterns(): void {
  if (typeof document === 'undefined') return

  const queue: Array<() => void> = [
    ...DEFAULT_PATTERNS.map((pattern) => () => patternTextures(pattern)),
    () => skyEquirect(),
    () => skyDomeMap(),
  ]

  const idle =
    window.requestIdleCallback?.bind(window) ??
    ((cb: IdleRequestCallback) => window.setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 0 }), 120))

  const step = () => {
    const job = queue.shift()
    if (!job) return
    try {
      job()
    } catch {
      /* a texture that cannot be drawn is not worth failing the page for */
    }
    idle(step)
  }

  idle(step)
}
