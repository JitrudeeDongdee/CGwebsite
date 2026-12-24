import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { cushionsAlong, spread, tatamiMats } from '../drawing/fixtures'
import { Box, Legs } from './Garden'
import type { Palette } from './Furniture'
import { Hinged } from './Moving'

/**
 * The rooms of the Japanese house: straw mats, a table to sit on the floor
 * at, the shoe cabinet by the door and the washing machine. Same rules as the
 * other pieces: built to the fixture's own width and depth, back at -d/2.
 */
interface PieceProps {
  w: number
  d: number
  p: Palette
}

const WEAVE = 0.09
let weave: THREE.Texture | null = null

/** Rush woven over cords: fine lines one way, a faint ridge the other. */
function weaveTexture(): THREE.Texture {
  if (weave) return weave
  const el = document.createElement('canvas')
  el.width = el.height = 64
  const ctx = el.getContext('2d')!
  ctx.fillStyle = '#F2F2F2'
  ctx.fillRect(0, 0, 64, 64)
  for (let y = 0; y < 64; y += 4) {
    ctx.fillStyle = y % 8 ? '#D6D6D6' : '#E2E2E2'
    ctx.fillRect(0, y, 64, 2)
  }
  ctx.fillStyle = 'rgba(0,0,0,0.10)'
  for (let x = 0; x < 64; x += 16) ctx.fillRect(x, 0, 2, 64)
  weave = new THREE.CanvasTexture(el)
  weave.colorSpace = THREE.SRGBColorSpace
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping
  weave.anisotropy = 8
  return weave
}

/** One mat, its rush running the long way and a cloth band down each long side. */
function Mat({ w, d, straw, band }: { w: number; d: number; straw: THREE.Material; band: THREE.Material }) {
  const along = w >= d
  const [long, short] = along ? [w, d] : [d, w]
  const geometry = useMemo(() => {
    const made = new THREE.BoxGeometry(long - 0.006, 0.02, short - 0.006)
    const uv = made.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * long) / WEAVE, (uv.getY(i) * short) / WEAVE)
    return made
  }, [long, short])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <group rotation={[0, along ? 0 : Math.PI / 2, 0]}>
      <mesh position={[0, 0.01, 0]} geometry={geometry} material={straw} receiveShadow />
      {[-1, 1].map((side) => (
        <Box key={side} size={[long - 0.006, 0.022, 0.03]} at={[0, 0.0112, side * (short / 2 - 0.018)]} material={band} cast={false} />
      ))}
    </group>
  )
}

export function Tatami({ w, d }: { w: number; d: number }) {
  const [straw, turned, band] = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ color: '#CFC48F', roughness: 0.9, map: weaveTexture() }),
      // Rush catches the light differently across the grain.
      new THREE.MeshStandardMaterial({ color: '#C4BA86', roughness: 0.9, map: weaveTexture() }),
      new THREE.MeshStandardMaterial({ color: '#46503C', roughness: 0.95 }),
    ],
    [],
  )
  useEffect(() => () => [straw, turned, band].forEach((one) => one.dispose()), [straw, turned, band])
  return (
    <>
      {tatamiMats(w, d).map((mat) => (
        <group key={`${mat.x} ${mat.y}`} position={[mat.x, 0, mat.y]}>
          <Mat w={mat.w} d={mat.d} straw={mat.w >= mat.d ? straw : turned} band={band} />
        </group>
      ))}
    </>
  )
}

/** The middle of the footprint is the table; the cushions reach its edges. */
export function FloorTable({ w, d, p }: PieceProps) {
  const top = { w: w * 0.75, d: d * 0.5 }
  const cup = (x: number, z: number) => (
    <mesh key={x} position={[x, 0.395, z]} material={p.ceramic} castShadow>
      <cylinderGeometry args={[0.034, 0.026, 0.06, 16]} />
    </mesh>
  )
  return (
    <>
      <Box size={[top.w, 0.045, top.d]} at={[0, 0.34, 0]} material={p.wood} soft={0.018} />
      <Box size={[top.w - 0.16, 0.05, top.d - 0.16]} at={[0, 0.295, 0]} material={p.wood} />
      <Legs w={top.w - 0.1} d={top.d - 0.1} h={0.32} thick={0.06} material={p.wood} />
      {/* Tea for two. */}
      <Box size={[0.36, 0.014, 0.24]} at={[0, 0.37, 0]} material={p.recess} soft={0.006} />
      <mesh position={[0, 0.425, 0]} scale={[1, 0.8, 1]} material={p.accent} castShadow>
        <sphereGeometry args={[0.062, 20, 14]} />
      </mesh>
      <mesh position={[0.075, 0.435, 0]} rotation={[0, 0, -0.9]} material={p.accent}>
        <cylinderGeometry args={[0.009, 0.013, 0.06, 10]} />
      </mesh>
      {cup(-0.12, 0.05)}
      {cup(0.13, -0.06)}
      {[-1, 1].map((side) =>
        spread(cushionsAlong(w), top.w * 0.86).map((at, i) => (
          <Box
            key={`${side}${i}`}
            size={[0.46, 0.075, 0.5]}
            at={[at, 0.04, side * (d / 2 - 0.25)]}
            material={(i + (side > 0 ? 1 : 0)) % 2 ? p.linen : p.fabric}
            soft={0.035}
          />
        )),
      )}
    </>
  )
}

const CABINET = 0.96
/** Everyday shoes stand in the open space under the doors. */
const NICHE = 0.22

function Shoes({ at, material }: { at: [number, number, number]; material: THREE.Material }) {
  return (
    <group position={at}>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.052, 0, 0]}>
          <Box size={[0.085, 0.045, 0.25]} at={[0, 0.0225, 0]} material={material} soft={0.02} />
          <Box size={[0.078, 0.06, 0.11]} at={[0, 0.06, -0.065]} material={material} soft={0.02} />
        </group>
      ))}
    </group>
  )
}

export function ShoeCabinet({ w, d, p, on }: PieceProps & { on: boolean }) {
  const bays = Math.max(1, Math.round(w / 0.9))
  const bay = w / bays
  const leaf = CABINET - 0.03 - NICHE
  const middle = NICHE + leaf / 2
  const front = d / 2 - 0.012
  const slats = Math.round(leaf / 0.05)
  const pairs = Math.max(1, Math.floor((bay - 0.06) / 0.24))
  const kinds: THREE.Material[] = [p.recess, p.accent, p.linen, p.fabric]
  return (
    <>
      <Box size={[w, 0.03, d]} at={[0, CABINET - 0.015, 0]} material={p.wood} />
      <Box size={[w, CABINET - 0.03, 0.015]} at={[0, CABINET / 2 - 0.015, -d / 2 + 0.0075]} material={p.wood} />
      {Array.from({ length: bays + 1 }, (_, i) => (
        <Box key={i} size={[0.025, CABINET - 0.03, d - 0.03]} at={[-w / 2 + 0.0125 + ((w - 0.025) * i) / bays, CABINET / 2 - 0.015, -0.005]} material={p.wood} />
      ))}
      {[0.02, NICHE, NICHE + leaf * 0.36, NICHE + leaf * 0.7].map((y) => (
        <Box key={y} size={[w - 0.03, 0.018, d - 0.04]} at={[0, y, -0.01]} material={p.wood} />
      ))}
      {spread(bays, w).map((centre, b) => (
        <group key={b} position={[centre, 0, 0]}>
          {spread(pairs, bay - 0.06).flatMap((at, i) =>
            [0.03, NICHE + 0.01, NICHE + leaf * 0.36 + 0.01, NICHE + leaf * 0.7 + 0.01].map((y, row) =>
              (i + row + b) % 4 === 3 ? null : <Shoes key={`${i}${row}`} at={[at, y, 0]} material={kinds[(i + row * 2 + b) % 4]} />,
            ),
          )}
          {[-1, 1].map((side) => {
            const wide = bay / 2 - 0.016
            const x = side * (bay / 4)
            return (
              <Hinged key={side} open={on} hinge={[side * (bay / 2 - 0.008), 0, front]} angle={side * 1.75}>
                {/* A frame of louvres, to let the shoes air. */}
                {[-1, 1].map((edge) => (
                  <Box key={edge} size={[0.035, leaf - 0.01, 0.022]} at={[x + edge * (wide / 2 - 0.0175), middle, front]} material={p.wood} />
                ))}
                <Box size={[wide - 0.06, leaf - 0.02, 0.004]} at={[x, middle, front - 0.008]} material={p.recess} cast={false} />
                {Array.from({ length: slats }, (_, i) => (
                  <Box key={i} size={[wide - 0.07, 0.036, 0.012]} at={[x, NICHE + (leaf * (i + 0.5)) / slats, front]} turn={[-0.35, 0, 0]} material={p.wood} cast={false} />
                ))}
                <Box size={[0.014, 0.12, 0.02]} at={[side * 0.03, middle + 0.08, front + 0.02]} material={p.recess} cast={false} />
              </Hinged>
            )
          })}
        </group>
      ))}
      {/* A dish for the keys, and a vase. */}
      <mesh position={[-w * 0.3, CABINET + 0.012, 0.02]} material={p.accent} castShadow>
        <cylinderGeometry args={[0.085, 0.06, 0.024, 24]} />
      </mesh>
      <mesh position={[w * 0.32, CABINET + 0.09, -0.02]} material={p.ceramic} castShadow>
        <cylinderGeometry args={[0.028, 0.052, 0.18, 20]} />
      </mesh>
    </>
  )
}

/** Front loader. */
export function Washer({ w, d, p, on }: PieceProps & { on: boolean }) {
  const high = 0.85
  const front = d / 2 - 0.03
  const round = Math.min(w * 0.33, 0.21)
  const middle = 0.41
  const facing: [number, number, number] = [Math.PI / 2, 0, 0]
  return (
    <>
      <Box size={[w, high - 0.02, d - 0.03]} at={[0, high / 2 + 0.01, -0.015]} material={p.ceramic} soft={0.018} />
      <Box size={[w - 0.04, 0.02, d - 0.1]} at={[0, 0.01, -0.02]} material={p.recess} cast={false} />
      {/* Soap drawer, dial and display along the top. */}
      <Box size={[w * 0.27, 0.075, 0.008]} at={[-w * 0.32, high - 0.085, front + 0.003]} material={p.linen} cast={false} />
      <mesh position={[0, high - 0.085, front + 0.012]} rotation={facing} material={p.metal} castShadow>
        <cylinderGeometry args={[0.032, 0.034, 0.026, 28]} />
      </mesh>
      <Box size={[w * 0.27, 0.05, 0.006]} at={[w * 0.3, high - 0.085, front + 0.003]} material={p.recess} cast={false} />
      <Box size={[w - 0.03, 0.004, 0.004]} at={[0, high - 0.145, front + 0.001]} material={p.metal} cast={false} />
      {/* The drum: a rim, and the dark of the inside with its paddles. */}
      <mesh position={[0, middle, front + 0.002]} material={p.metal}>
        <torusGeometry args={[round * 0.86, 0.016, 12, 48]} />
      </mesh>
      <mesh position={[0, middle, front + 0.001]} rotation={facing} material={p.recess}>
        <cylinderGeometry args={[round * 0.86, round * 0.86, 0.004, 40]} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <group key={i} position={[0, middle, front + 0.004]} rotation={[0, 0, (i * Math.PI * 2) / 3]}>
          <Box size={[0.03, round * 0.34, 0.006]} at={[0, round * 0.62, 0]} material={p.metal} cast={false} />
        </group>
      ))}
      <Hinged open={on} hinge={[-round - 0.02, 0, front + 0.012]} angle={-1.9}>
        <mesh position={[0, middle, front + 0.018]} material={p.metal} castShadow>
          <torusGeometry args={[round, 0.026, 14, 56]} />
        </mesh>
        <mesh position={[0, middle, front + 0.012]} rotation={facing} scale={[1, 0.3, 1]} material={p.worktop}>
          <sphereGeometry args={[round * 0.94, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
        <Box size={[0.022, 0.1, 0.022]} at={[round + 0.004, middle, front + 0.042]} material={p.recess} soft={0.008} />
      </Hinged>
    </>
  )
}
