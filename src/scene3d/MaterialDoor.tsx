import { useEffect, useMemo, type ReactNode } from 'react'
import * as THREE from 'three'
import type { OpeningUnit } from '../drawing/building3d'
import type { DoorLeaf } from '../drawing/types'
import { Boxes } from './Kitchen'

type Slab = [w: number, h: number, d: number, x: number, y: number, z: number]

/** Grain running up the leaf, in greys that the timber's own colour tints. Drawn once. */
let grain: THREE.CanvasTexture | null = null
function grainMap(): THREE.CanvasTexture {
  if (grain) return grain
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#e4e4e4'
  ctx.fillRect(0, 0, 256, 512)
  // The same streaks every time, so a door never changes under the customer.
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 150; i++) {
    const x = random() * 256
    const bend = (random() - 0.5) * 14
    ctx.strokeStyle = random() > 0.45 ? `rgba(70,70,70,${0.05 + random() * 0.16})` : `rgba(255,255,255,${random() * 0.3})`
    ctx.lineWidth = 0.6 + random() * 2.6
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.bezierCurveTo(x + bend, 170, x - bend, 340, x, 512)
    ctx.stroke()
  }
  grain = new THREE.CanvasTexture(canvas)
  grain.colorSpace = THREE.SRGBColorSpace
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping
  grain.anisotropy = 4
  return grain
}

interface Finish {
  color: string
  roughness: number
  metalness: number
  grain?: boolean
}

/** The leaf of each kind, and its frame where it does not take the house's. */
const FINISH: Record<DoorLeaf, { leaf: Finish; frame?: Finish; glass?: { color: string; opacity: number; roughness: number } }> = {
  teak: { leaf: { color: '#8F5630', roughness: 0.55, metalness: 0, grain: true } },
  oak: { leaf: { color: '#D9B683', roughness: 0.6, metalness: 0, grain: true } },
  slats: { leaf: { color: '#6A4128', roughness: 0.6, metalness: 0, grain: true } },
  white: { leaf: { color: '#F1F0EC', roughness: 0.5, metalness: 0 } },
  upvc: { leaf: { color: '#F6F7F7', roughness: 0.28, metalness: 0 }, frame: { color: '#F6F7F7', roughness: 0.28, metalness: 0 } },
  steel: {
    leaf: { color: '#5A636B', roughness: 0.45, metalness: 0.35 },
    frame: { color: '#4B535A', roughness: 0.45, metalness: 0.35 },
    glass: { color: '#C3D3CD', opacity: 0.9, roughness: 0.5 },
  },
  aluminium: {
    leaf: { color: '#C3C7CA', roughness: 0.35, metalness: 0.65 },
    frame: { color: '#C3C7CA', roughness: 0.35, metalness: 0.65 },
    glass: { color: '#A9C0C4', opacity: 0.38, roughness: 0.03 },
  },
  smoked: {
    leaf: { color: '#1F2124', roughness: 0.4, metalness: 0.3 },
    frame: { color: '#1F2124', roughness: 0.4, metalness: 0.3 },
    glass: { color: '#4A535A', opacity: 0.72, roughness: 0.03 },
  },
  reeded: {
    leaf: { color: '#A98954', roughness: 0.32, metalness: 0.75 },
    frame: { color: '#A98954', roughness: 0.32, metalness: 0.75 },
    glass: { color: '#D5DEDA', opacity: 0.72, roughness: 0.18 },
  },
}

function useFinish(finish: Finish | undefined): THREE.MeshStandardMaterial | null {
  const material = useMemo(
    () =>
      finish
        ? new THREE.MeshStandardMaterial({
            color: finish.color,
            roughness: finish.roughness,
            metalness: finish.metalness,
            ...(finish.grain && { map: grainMap() }),
          })
        : null,
    [finish],
  )
  useEffect(() => () => material?.dispose(), [material])
  return material
}

/** Glass pressed in upright flutes, about 25 mm apart. */
function Fluted({ width, height, material }: { width: number; height: number; material: THREE.Material }) {
  const geometry = useMemo(() => {
    const flutes = Math.max(4, Math.round(width / 0.025))
    const made = new THREE.PlaneGeometry(width, height, flutes * 6, 1)
    const at = made.getAttribute('position')
    for (let i = 0; i < at.count; i++) {
      at.setZ(i, Math.abs(Math.sin((at.getX(i) / width + 0.5) * flutes * Math.PI)) * 0.009)
    }
    made.computeVertexNormals()
    return made
  }, [width, height])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} material={material} />
}

export interface LeafParts {
  frame: THREE.Material | null
  leaf: ReactNode
}

/**
 * The leaf of a door in a chosen material, middle at the origin. The frame
 * comes back beside it, null where the house's own frame goes round it.
 */
export function useLeaf(kind: DoorLeaf, { width: w, height: h }: Pick<OpeningUnit, 'width' | 'height'>, night: boolean, metal: THREE.Material): LeafParts {
  const finish = FINISH[kind]
  const body = useFinish(finish.leaf)!
  const frame = useFinish(finish.frame)
  // The line of shadow round a panel, too fine for the sun to draw.
  const line = useMemo(() => new THREE.MeshStandardMaterial({ color: new THREE.Color(finish.leaf.color).multiplyScalar(0.42), roughness: 0.9 }), [finish])
  useEffect(() => () => line.dispose(), [line])
  const glass = useMemo(
    () =>
      finish.glass
        ? new THREE.MeshStandardMaterial({
            color: finish.glass.color,
            roughness: finish.glass.roughness,
            metalness: 0.3,
            transparent: true,
            opacity: finish.glass.opacity,
            side: THREE.DoubleSide,
            envMapIntensity: 1.6,
            emissive: '#FFC68A',
            emissiveIntensity: night ? 0.22 : 0,
          })
        : null,
    [finish, night],
  )
  useEffect(() => () => glass?.dispose(), [glass])

  const T = 0.045
  const both = (make: (face: 1 | -1) => Slab[]): Slab[] => [...make(1), ...make(-1)]
  const edge = w / 2 - 0.09
  const lever = <Boxes material={metal} all={both((f) => [[0.05, 0.16, 0.008, edge + 0.02, -0.03, f * (T / 2 + 0.004)], [0.13, 0.022, 0.02, edge - 0.03, -0.01, f * (T / 2 + 0.045)], [0.02, 0.022, 0.045, edge + 0.025, -0.01, f * (T / 2 + 0.024)]])} />
  /** A long upright bar on stand-offs. */
  const pull = (tall: number) => (
    <Boxes material={metal} all={both((f) => [[0.026, tall, 0.022, edge + 0.01, 0, f * (T / 2 + 0.05)], ...[-0.42, 0.42].map((t): Slab => [0.018, 0.018, 0.045, edge + 0.01, t * tall, f * (T / 2 + 0.024)])])} />
  )
  const slab = (
    <mesh material={body} castShadow receiveShadow>
      <boxGeometry args={[w, h, T]} />
    </mesh>
  )
  /** Four rails round a pane. */
  const ring = (stile: number, top: number, foot: number): Slab[] => [
    [stile, h, T, -w / 2 + stile / 2, 0, 0],
    [stile, h, T, w / 2 - stile / 2, 0, 0],
    [w - stile * 2, top, T, 0, h / 2 - top / 2, 0],
    [w - stile * 2, foot, T, 0, -h / 2 + foot / 2, 0],
  ]
  const pane = (stile: number, top: number, foot: number) => ({ w: w - stile * 2, h: h - top - foot, y: (foot - top) / 2 })

  let leaf: ReactNode
  if (kind === 'teak' || kind === 'white') {
    // Raised panels: six on the teak one, two tall ones on the painted one.
    const rows = kind === 'teak' ? [[0.31, 0.24], [0.02, 0.24], [-0.31, 0.3]] : [[0.17, 0.52], [-0.3, 0.26]]
    const cols = kind === 'teak' ? [-0.2, 0.2] : [0]
    const across = kind === 'teak' ? 0.31 : 0.68
    leaf = (
      <>
        {slab}
        <Boxes material={line} cast={false} all={both((f) => rows.flatMap(([y, tall]) => cols.map((x): Slab => [w * across + 0.014, h * tall + 0.014, 0.004, x * w, y * h, f * (T / 2 + 0.001)])))} />
        <Boxes
          material={body}
          all={both((f) => rows.flatMap(([y, tall]) => cols.flatMap((x): Slab[] => [[w * across, h * tall, 0.012, x * w, y * h, f * (T / 2 + 0.006)], [w * across - 0.05, h * tall - 0.05, 0.012, x * w, y * h, f * (T / 2 + 0.014)]])))}
        />
        {lever}
      </>
    )
  } else if (kind === 'oak') {
    leaf = (
      <>
        {slab}
        <Boxes material={metal} cast={false} all={both((f) => [0.27, 0, -0.27].map((y): Slab => [w * 0.98, 0.006, 0.002, 0, y * h, f * (T / 2 + 0.001)]))} />
        {lever}
      </>
    )
  } else if (kind === 'slats') {
    const count = Math.max(6, Math.round(w / 0.055))
    leaf = (
      <>
        <mesh material={metal} castShadow>
          <boxGeometry args={[w, h, T * 0.6]} />
        </mesh>
        <Boxes material={body} all={both((f) => Array.from({ length: count }, (_, i): Slab => [(w / count) * 0.74, h, 0.022, w * ((i + 0.5) / count - 0.5), 0, f * (T * 0.3 + 0.011)]))} />
        {pull(1.1)}
      </>
    )
  } else if (kind === 'upvc') {
    // Louvres at the foot, so a wet room can breathe.
    const grille = { w: w * 0.62, h: h * 0.17, y: -h * 0.33 }
    leaf = (
      <>
        {slab}
        <Boxes material={line} cast={false} all={both((f) => [[w * 0.7 + 0.012, h * 0.56 + 0.012, 0.004, 0, h * 0.13, f * (T / 2 + 0.001)]])} />
        <Boxes material={body} all={both((f) => [[w * 0.7, h * 0.56, 0.01, 0, h * 0.13, f * (T / 2 + 0.005)], [w * 0.7 - 0.06, h * 0.56 - 0.06, 0.01, 0, h * 0.13, f * (T / 2 + 0.012)]])} />
        <Boxes material={metal} cast={false} all={both((f) => [[grille.w, grille.h, 0.002, 0, grille.y, f * (T / 2 + 0.001)]])} />
        <Boxes material={body} all={both((f) => Array.from({ length: 8 }, (_, i): Slab => [grille.w + 0.02, grille.h / 8 - 0.014, 0.014, 0, grille.y + grille.h * ((i + 0.5) / 8 - 0.5), f * (T / 2 + 0.008)]))} />
        {lever}
      </>
    )
  } else if (kind === 'steel') {
    const [lightW, lightH, x] = [0.11, h * 0.5, w / 2 - 0.24]
    leaf = (
      <>
        <Boxes
          material={body}
          all={[
            [w / 2 + x - lightW / 2, h, T, (-w / 2 + x - lightW / 2) / 2, 0, 0],
            [w / 2 - x - lightW / 2, h, T, (w / 2 + x + lightW / 2) / 2, 0, 0],
            [lightW, (h - lightH) / 2 - h * 0.1, T, x, h / 2 - ((h - lightH) / 2 - h * 0.1) / 2, 0],
            [lightW, (h - lightH) / 2 + h * 0.1, T, x, -h / 2 + ((h - lightH) / 2 + h * 0.1) / 2, 0],
            // Ribs pressed into the sheet.
            ...both((f) => [0.36, 0.18, 0, -0.18, -0.36].map((y): Slab => [(w / 2 + x - lightW / 2) * 0.8, 0.02, 0.012, (-w / 2 + x - lightW / 2) / 2, y * h, f * (T / 2 + 0.004)])),
          ]}
        />
        <mesh material={glass!} position={[x, h * 0.1, 0]}>
          <boxGeometry args={[lightW, lightH, 0.014]} />
        </mesh>
        {lever}
      </>
    )
  } else {
    const [stile, top, foot] = kind === 'aluminium' ? [0.075, 0.075, 0.16] : [0.045, 0.045, 0.045]
    const hole = pane(stile, top, foot)
    leaf = (
      <>
        <Boxes material={body} all={[...ring(stile, top, foot), ...(kind === 'aluminium' ? [[hole.w, 0.06, T, 0, -h * 0.03, 0] as Slab] : [])]} />
        <group position={[0, hole.y, 0]}>
          {kind === 'reeded' ? (
            <Fluted width={hole.w} height={hole.h} material={glass!} />
          ) : (
            <mesh material={glass!}>
              <boxGeometry args={[hole.w, hole.h, 0.012]} />
            </mesh>
          )}
        </group>
        {kind === 'aluminium' ? lever : pull(kind === 'smoked' ? 1.2 : 0.6)}
      </>
    )
  }
  return { frame, leaf }
}
