import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { DrawFixture } from '../drawing/types'
import { solarGrid, stoneRun, seatsAlong, spread, stoolsAlong } from '../drawing/fixtures'
import { GrassClumps, Hedges, Shrubs, Trees, type Plant } from './Foliage'
import { useSolid } from './Surfaces'
import { Hinged } from './Moving'
import { glowTexture, rippleNormals, sharedMaterial, tilesAcross } from './textures'

/**
 * What stands round the house: pool, paving, planting and the furniture on
 * the terrace. Each piece is built at its fixture's own size, back at -depth,
 * like the furniture indoors.
 */

/** The pool is cut out of everything laid on the ground, wherever it is put. */
const POOL_STENCIL = 1

/**
 * A finish for something lying on the ground, which gives way to a pool.
 *
 * A stencil and not a hole in each sheet: the lawn, the gravel and any patio
 * would all need cutting again on every step of a drag.
 */
export function useGroundMaterial(pattern: Parameters<typeof sharedMaterial>[0], color: string) {
  const material = useMemo(() => {
    const made = sharedMaterial(pattern, color).clone()
    made.stencilWrite = true
    made.stencilRef = POOL_STENCIL
    made.stencilFunc = THREE.NotEqualStencilFunc
    return made
  }, [pattern, color])
  useEffect(() => () => material.dispose(), [material])
  return material
}

type Size = [number, number, number]

export function Box({
  size,
  at,
  material,
  soft = 0,
  turn,
  cast = true,
}: {
  size: Size
  at: Size
  material: THREE.Material
  /** Radius of the rounded edges, for cushions. */
  soft?: number
  turn?: Size
  cast?: boolean
}) {
  return (
    <mesh position={at} rotation={turn} material={material} castShadow={cast} receiveShadow>
      {soft > 0 ? <SoftBox size={size} radius={soft} /> : <boxGeometry args={size} />}
    </mesh>
  )
}

/** A box with rounded edges, as cushions and mattresses have. */
export function SoftBox({ size: [w, h, d], radius }: { size: Size; radius: number }) {
  const geometry = useMemo(
    () => new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w * 0.45, h * 0.45, d * 0.45)),
    [w, h, d, radius],
  )
  useEffect(() => () => geometry.dispose(), [geometry])
  return <primitive object={geometry} attach="geometry" />
}

/** Four strips round an opening: a pool's coping, its tiled band. */
function Rim({ w, d, wide, y, high, material }: { w: number; d: number; wide: number; y: number; high: number; material: THREE.Material }) {
  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side}>
          <Tiled size={[w, high, wide]} at={[0, y, side * (d / 2 - wide / 2)]} material={material} />
          <Tiled size={[wide, high, d - wide * 2]} at={[side * (w / 2 - wide / 2), y, 0]} material={material} />
        </group>
      ))}
    </>
  )
}

/** A box whose top shows paving at its real size. */
function Tiled({ size, at, material }: { size: Size; at: Size; material: THREE.Material }) {
  const [w, h, d] = size
  const geometry = useMemo(() => {
    const made = new THREE.BoxGeometry(w, h, d)
    const uv = made.getAttribute('uv')
    const faces = [tilesAcross('paving', d, h), tilesAcross('paving', w, d), tilesAcross('paving', w, h)]
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = faces[Math.floor(i / 8)]
      uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v)
    }
    return made
  }, [w, h, d])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh position={at} geometry={geometry} material={material} castShadow receiveShadow />
}

const COPING = 0.4
const POOL_DEEP = 1.35
const WATER = -0.09

function Pool({ w, d, lit }: { w: number; d: number; lit: boolean }) {
  const iw = Math.max(0.6, w - COPING * 2)
  const id = Math.max(0.6, d - COPING * 2)
  const stone = sharedMaterial('paving', '#CFCBC3')
  const tile = useSolid(
    { color: lit ? '#58B7C4' : '#7CC3CF', roughness: 0.4, metalness: 0 },
    { emissive: '#1FA9BE', emissiveIntensity: lit ? 0.75 : 0.06 },
  )
  const band = useSolid({ color: '#3D5B66', roughness: 0.3, metalness: 0 })
  const lamp = useSolid({ color: '#FFFFFF', roughness: 1, metalness: 0 }, { emissive: '#E8FFFF', emissiveIntensity: lit ? 4 : 0.2 })

  const [water, normals] = useMemo(() => {
    const map = rippleNormals().clone()
    map.repeat.set(iw / 2.6, id / 2.6)
    map.needsUpdate = true
    return [
      new THREE.MeshStandardMaterial({
        color: '#2C8FA6',
        transparent: true,
        opacity: 0.5,
        roughness: 0.04,
        metalness: 0.1,
        normalMap: map,
        normalScale: new THREE.Vector2(0.22, 0.22),
        envMapIntensity: 1.5,
      }),
      map,
    ]
  }, [iw, id])
  useEffect(
    () => () => {
      water.dispose()
      normals.dispose()
    },
    [water, normals],
  )
  useFrame((_, passed) => {
    normals.offset.x = (normals.offset.x + passed * 0.012) % 1
    normals.offset.y = (normals.offset.y + passed * 0.02) % 1
  })

  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} renderOrder={-0.5}>
        <planeGeometry args={[iw, id]} />
        <meshBasicMaterial
          colorWrite={false}
          depthWrite={false}
          stencilWrite
          stencilRef={POOL_STENCIL}
          stencilZPass={THREE.ReplaceStencilOp}
        />
      </mesh>
      <Rim w={w} d={d} wide={COPING} y={0} high={0.09} material={stone} />
      {/* Walls, floor, and three steps down at the end. */}
      <Box size={[iw + 0.1, 0.05, id + 0.1]} at={[0, -POOL_DEEP, 0]} material={tile} cast={false} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Box size={[iw, POOL_DEEP, 0.05]} at={[0, -POOL_DEEP / 2 - 0.04, side * (id / 2 + 0.025)]} material={tile} cast={false} />
          <Box size={[0.05, POOL_DEEP, id]} at={[side * (iw / 2 + 0.025), -POOL_DEEP / 2 - 0.04, 0]} material={tile} cast={false} />
          <Box size={[iw, 0.16, 0.02]} at={[0, -0.12, side * (id / 2 - 0.005)]} material={band} cast={false} />
          <Box size={[0.02, 0.16, id]} at={[side * (iw / 2 - 0.005), -0.12, 0]} material={band} cast={false} />
        </group>
      ))}
      {[1, 2, 3].map((step) => (
        <Box
          key={step}
          size={[step * 0.32, 0.3, id]}
          at={[-iw / 2 + step * 0.16, -0.1 - step * 0.3, 0]}
          material={tile}
          cast={false}
        />
      ))}
      {[-0.25, 0.25].map((t) => (
        <mesh key={t} position={[iw * t, -0.55, -id / 2 + 0.03]} material={lamp}>
          <circleGeometry args={[0.11, 20]} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, WATER, 0]} material={water} renderOrder={2} receiveShadow>
        <planeGeometry args={[iw, id]} />
      </mesh>
    </>
  )
}

function Patio({ w, d }: { w: number; d: number }) {
  const stone = useGroundMaterial('paving', '#D3CFC7')
  return <Tiled size={[w, 0.05, d]} at={[0, 0.004, 0]} material={stone} />
}

function SteppingStones({ w, d }: { w: number; d: number }) {
  const { count, pitch, slab } = stoneRun(d)
  const stone = useGroundMaterial('paving', '#CFCBC2')
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <Tiled key={i} size={[w, 0.06, slab]} at={[0, 0, -d / 2 + pitch * (i + 0.5)]} material={stone} />
      ))}
    </>
  )
}

const GREENS = ['#6A8C42', '#5F8439', '#7A9A4A', '#668B45']

/** A plant's own random look, the same each time it is drawn. */
function seedOf(id: string): number {
  let sum = 7
  for (const letter of id) sum = (sum * 31 + letter.charCodeAt(0)) % 9973
  return sum
}

function Hedge({ w, d, seed }: { w: number; d: number; seed: number }) {
  const core = useSolid({ color: '#26361B', roughness: 1, metalness: 0 })
  const plants = useMemo<Plant[]>(() => {
    const count = Math.max(1, Math.round(w / 0.5))
    return Array.from({ length: count }, (_, i) => ({
      x: -w / 2 + (w * (i + 0.5)) / count,
      z: 0,
      scale: 1,
      stretch: [w / count / 0.5, 1.35 + (((seed + i) * 7) % 5) * 0.02, d / 0.6],
      turn: (seed + i) % 2 ? Math.PI : 0,
      tint: GREENS[(seed + i * 3) % 4],
    }))
  }, [w, d, seed])
  return (
    <>
      <Box size={[w - 0.12, 1.24, d - 0.14]} at={[0, 0.62, 0]} material={core} />
      <Hedges plants={plants} />
    </>
  )
}

function Bed({ w, d, seed }: { w: number; d: number; seed: number }) {
  const soil = useSolid({ color: '#40352A', roughness: 1, metalness: 0 })
  const { shrubs, grasses } = useMemo(() => {
    const count = Math.max(2, Math.round(w / 0.62))
    const all = Array.from({ length: count }, (_, i) => ({
      x: -w / 2 + (w * (i + 0.5)) / count,
      z: (((seed + i * 5) % 7) / 7 - 0.5) * d * 0.25,
      // Runs of three of a kind, as beds are planted, not every other one.
      shrub: Math.floor((i + (seed % 3)) / 3) % 2 === 0,
      scale: 0.72 + (((seed + i * 3) % 5) / 5) * 0.25,
      turn: (seed + i) * 1.9,
      tint: GREENS[(seed + i) % 4],
    }))
    return {
      shrubs: all.filter((p) => p.shrub).map((p) => ({ ...p, scale: p.scale * 0.8 })),
      grasses: all.filter((p) => !p.shrub).map((p) => ({ ...p, tint: '#C9D79A' })),
    }
  }, [w, d, seed])
  return (
    <>
      <Box size={[w, 0.08, d]} at={[0, 0.02, 0]} material={soil} />
      <Grip size={[w, 0.7, d]} />
      <Shrubs plants={shrubs} />
      <GrassClumps plants={grasses} />
    </>
  )
}

/** Leaves ignore the pointer, so a plant is caught by the block it fills. */
function Grip({ size: [w, h, d] }: { size: Size }) {
  return (
    <mesh position={[0, h / 2, 0]} visible={false}>
      <boxGeometry args={[w, h, d]} />
    </mesh>
  )
}

/** One plant filling its footprint. */
function Single({ kind, size, seed }: { kind: 'tree' | 'shrub' | 'grass'; size: number; seed: number }) {
  const plants = useMemo<Plant[]>(
    () => [
      {
        x: 0,
        z: 0,
        scale: size,
        turn: seed,
        tint: kind === 'grass' ? '#C9D79A' : GREENS[seed % 4],
      },
    ],
    [kind, size, seed],
  )
  return (
    <>
      <Grip size={kind === 'tree' ? [size * 1.6, size * 4, size * 1.6] : [size, size * 0.9, size]} />
      {kind === 'tree' && <Trees plants={plants} shape={seed} />}
      {kind === 'shrub' && <Shrubs plants={plants} />}
      {kind === 'grass' && <GrassClumps plants={plants} />}
    </>
  )
}

/** A pool of light on the ground. Not a lamp: every one of those costs every pixel. */
export function Glow({ size, at, turn = [-Math.PI / 2, 0, 0], strength = 0.5 }: { size: [number, number]; at: Size; turn?: Size; strength?: number }) {
  return (
    <mesh position={at} rotation={turn} renderOrder={3} raycast={() => null}>
      <planeGeometry args={size} />
      <meshBasicMaterial
        map={glowTexture()}
        color="#FFB765"
        transparent
        opacity={strength}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
        fog={false}
      />
    </mesh>
  )
}

function GardenLight({ lit }: { lit: boolean }) {
  const steel = useSolid({ color: '#26282A', roughness: 0.5, metalness: 0.4 })
  const lamp = useSolid({ color: '#FFE2B0', roughness: 1, metalness: 0 }, { emissive: '#FFC46B', emissiveIntensity: lit ? 3.5 : 0.3 })
  return (
    <>
      <Box size={[0.07, 0.42, 0.07]} at={[0, 0.21, 0]} material={steel} />
      <Box size={[0.075, 0.07, 0.075]} at={[0, 0.36, 0]} material={lamp} cast={false} />
      <Box size={[0.13, 0.03, 0.13]} at={[0, 0.43, 0]} material={steel} />
      {lit && <Glow size={[2.6, 2.6]} at={[0, 0.045, 0]} strength={0.55} />}
    </>
  )
}

function FencePanel({ w }: { w: number }) {
  const post = useSolid({ color: '#232527', roughness: 0.65, metalness: 0.2 })
  const slat = useSolid({ color: '#303336', roughness: 0.7, metalness: 0.1 })
  const posts = Math.max(2, Math.round(w / 2.4) + 1)
  return (
    <>
      {Array.from({ length: posts }, (_, i) => (
        <Box key={i} size={[0.08, 1.65, 0.08]} at={[-w / 2 + 0.04 + ((w - 0.08) * i) / (posts - 1), 0.825, 0]} material={post} />
      ))}
      {Array.from({ length: 11 }, (_, i) => (
        <Box key={i} size={[w, 0.115, 0.025]} at={[0, 0.13 + i * 0.142, 0]} material={slat} />
      ))}
    </>
  )
}

interface Outdoor {
  frame: THREE.Material
  sling: THREE.Material
  cushion: THREE.Material
  accent: THREE.Material
  teak: THREE.Material
}

function useOutdoor(): Outdoor {
  return {
    frame: useSolid({ color: '#5F5A54', roughness: 0.55, metalness: 0.3 }),
    sling: useSolid({ color: '#B9B2A6', roughness: 0.9, metalness: 0 }),
    cushion: useSolid({ color: '#E9E4DA', roughness: 0.95, metalness: 0 }),
    accent: useSolid({ color: '#B5AA9A', roughness: 0.95, metalness: 0 }),
    teak: useSolid({ color: '#A98056', roughness: 0.6, metalness: 0 }),
  }
}

export function Legs({ w, d, h, thick = 0.05, material }: { w: number; d: number; h: number; thick?: number; material: THREE.Material }) {
  return (
    <>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Box key={`${sx}${sz}`} size={[thick, h, thick]} at={[sx * (w / 2 - thick / 2), h / 2, sz * (d / 2 - thick / 2)]} material={material} />
        )),
      )}
    </>
  )
}

function Lounger({ w, d, m }: { w: number; d: number; m: Outdoor }) {
  const back = d * 0.38
  const flat = d - back
  const tilt = 0.62
  return (
    <>
      <Legs w={w} d={d * 0.8} h={0.28} material={m.frame} />
      {[-1, 1].map((side) => (
        <Box key={side} size={[0.05, 0.05, d]} at={[side * (w / 2 - 0.025), 0.28, 0]} material={m.frame} />
      ))}
      <Box size={[w - 0.08, 0.07, flat]} at={[0, 0.32, d / 2 - flat / 2]} material={m.cushion} soft={0.03} />
      <Box
        size={[w - 0.08, 0.07, back]}
        at={[0, 0.32 + (Math.sin(tilt) * back) / 2, -d / 2 + back - (Math.cos(tilt) * back) / 2]}
        turn={[tilt, 0, 0]}
        material={m.cushion}
        soft={0.03}
      />
    </>
  )
}

function OutdoorSeat({ w, d, m }: { w: number; d: number; m: Outdoor }) {
  const seats = Math.max(1, Math.round(w / 0.75))
  const inner = w - 0.16
  const each = inner / seats
  return (
    <>
      <Legs w={w} d={d} h={0.6} material={m.frame} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Box size={[0.06, 0.04, d]} at={[side * (w / 2 - 0.03), 0.61, 0]} material={m.frame} />
          <Box size={[0.03, 0.2, d - 0.1]} at={[side * (w / 2 - 0.03), 0.42, 0]} material={m.sling} />
        </group>
      ))}
      <Box size={[w, 0.05, d]} at={[0, 0.23, 0]} material={m.frame} />
      <Box size={[w, 0.4, 0.04]} at={[0, 0.45, -(d / 2 - 0.03)]} material={m.sling} />
      {Array.from({ length: seats }, (_, i) => {
        const x = -inner / 2 + each * (i + 0.5)
        return (
          <group key={i}>
            <Box size={[each - 0.015, 0.17, d - 0.12]} at={[x, 0.34, 0.03]} material={m.cushion} soft={0.05} />
            <Box size={[each - 0.03, 0.42, 0.17]} at={[x, 0.6, -(d / 2 - 0.17)]} turn={[-0.18, 0, 0]} material={m.cushion} soft={0.07} />
          </group>
        )
      })}
      {seats > 1 &&
        [-1, 1].map((side) => (
          <Box
            key={side}
            size={[0.4, 0.38, 0.13]}
            at={[side * (inner / 2 - 0.24), 0.62, -(d / 2 - 0.33)]}
            turn={[-0.3, side * -0.2, 0]}
            material={m.accent}
            soft={0.06}
          />
        ))}
    </>
  )
}

function LowTable({ w, d, m }: { w: number; d: number; m: Outdoor }) {
  return (
    <>
      <Legs w={w} d={d} h={0.32} material={m.frame} />
      {Array.from({ length: 5 }, (_, i) => (
        <Box key={i} size={[w, 0.03, d / 5 - 0.012]} at={[0, 0.335, -d / 2 + (d * (i + 0.5)) / 5]} material={m.teak} />
      ))}
    </>
  )
}

/** A platform to sit on the edge of, with a slatted screen along the back. */
function DeckBench({ w, d, m }: { w: number; d: number; m: Outdoor }) {
  const boards = Math.max(2, Math.round(d / 0.15))
  const each = d / boards
  const posts = Math.max(2, Math.round(w / 1.2) + 1)
  const back = -d / 2
  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side}>
          <Box size={[w - 0.12, 0.16, 0.05]} at={[0, 0.22, side * (d / 2 - 0.09)]} material={m.teak} />
          <Box size={[0.05, 0.16, d - 0.18]} at={[side * (w / 2 - 0.085), 0.22, 0]} material={m.teak} />
        </group>
      ))}
      <Legs w={w - 0.16} d={d - 0.2} h={0.3} thick={0.09} material={m.frame} />
      {/* Joists: dark between the boards, and a press there still lands on the deck. */}
      <Box size={[w - 0.14, 0.01, d - 0.14]} at={[0, 0.294, 0]} material={m.frame} cast={false} />
      {Array.from({ length: boards }, (_, i) => (
        <Box key={i} size={[w, 0.035, each - 0.012]} at={[0, 0.3175, back + each * (i + 0.5)]} material={m.teak} />
      ))}
      {Array.from({ length: posts }, (_, i) => (
        <Box key={i} size={[0.06, 0.82, 0.045]} at={[-w / 2 + 0.05 + ((w - 0.1) * i) / (posts - 1), 0.745, back + 0.025]} material={m.teak} />
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <Box key={i} size={[w, 0.07, 0.022]} at={[0, 0.48 + i * 0.105, back + 0.06]} material={m.teak} />
      ))}
      {spread(Math.max(1, Math.round(w / 1.2)), w).map((at) => (
        <Box key={at} size={[0.48, 0.08, 0.48]} at={[at, 0.375, back + Math.min(d - 0.26, 0.4)]} material={m.cushion} soft={0.035} />
      ))}
    </>
  )
}

/** A long table with three chairs a side. Also the one indoors, in timber. */
function DiningSet({ w, d, top, frame, seat }: { w: number; d: number; top: THREE.Material; frame: THREE.Material; seat: THREE.Material }) {
  const tw = w * 0.86
  const td = d * 0.5
  const seats = seatsAlong(w)
  return (
    <>
      <Box size={[tw, 0.045, td]} at={[0, 0.735, 0]} material={top} />
      <Legs w={tw - 0.1} d={td - 0.1} h={0.71} thick={0.06} material={frame} />
      {[-1, 1].flatMap((side) =>
        spread(seats, tw * 0.96).map((x) => (
          <group
            key={`${side}${x}`}
            position={[x, 0, side * (d / 2 - 0.24)]}
            rotation={[0, side > 0 ? Math.PI : 0, 0]}
          >
            <Legs w={0.46} d={0.44} h={0.44} thick={0.03} material={frame} />
            <Box size={[0.46, 0.05, 0.44]} at={[0, 0.455, 0]} material={seat} soft={0.02} />
            <Box size={[0.46, 0.4, 0.035]} at={[0, 0.68, -0.21]} turn={[-0.1, 0, 0]} material={seat} soft={0.015} />
          </group>
        )),
      )}
    </>
  )
}

function Barbecue({ w, d, m, on }: { w: number; d: number; m: Outdoor; on: boolean }) {
  const steel = useSolid({ color: '#B7BCC0', roughness: 0.28, metalness: 0.85 })
  const dark = useSolid({ color: '#2A2C2E', roughness: 0.5, metalness: 0.4 })
  return (
    <>
      <Box size={[w * 0.6, 0.78, d * 0.85]} at={[0, 0.44, 0]} material={dark} />
      <Box size={[w * 0.27, 0.02, d * 0.02]} at={[-w * 0.15, 0.66, d * 0.43]} material={steel} />
      <Box size={[w, 0.04, d * 0.8]} at={[0, 0.86, 0]} material={steel} />
      <Box size={[w * 0.54, 0.02, d * 0.7]} at={[0, 0.885, 0]} material={dark} />
      {Array.from({ length: 9 }, (_, i) => (
        <Box key={i} size={[0.012, 0.012, d * 0.66]} at={[w * 0.5 * (i / 8 - 0.5), 0.9, 0]} material={steel} cast={false} />
      ))}
      <Hinged open={on} hinge={[0, 0.92, -d * 0.38]} angle={-1.2} axis="x">
        <Box size={[w * 0.58, 0.26, d * 0.8]} at={[0, 1, 0]} material={steel} soft={0.1} />
        <Box size={[w * 0.4, 0.03, 0.03]} at={[0, 0.98, d * 0.45]} material={dark} />
      </Hinged>
      <Legs w={w * 0.56} d={d * 0.75} h={0.08} material={m.frame} />
    </>
  )
}

/** Panels on a tilt, or lying along whatever slope they are put on. */
function Solar({ w, d, tilt }: { w: number; d: number; tilt: number }) {
  const { across, down } = solarGrid(w, d)
  const cell = useSolid({ color: '#14213A', roughness: 0.16, metalness: 0.35 }, { envMapIntensity: 1.3 })
  const rail = useSolid({ color: '#AEB4B9', roughness: 0.35, metalness: 0.8 })
  const line = useSolid({ color: '#6F7F94', roughness: 0.4, metalness: 0.5 })
  const pw = w / across
  const pd = d / down
  return (
    <>
      {Array.from({ length: down }, (_, row) => {
        const lift = 0.09 + (Math.sin(tilt) * pd) / 2
        return (
          <group key={row} position={[0, lift, -d / 2 + pd * (row + 0.5)]} rotation={[tilt, 0, 0]}>
            {Array.from({ length: across }, (_, i) => (
              <group key={i} position={[-w / 2 + pw * (i + 0.5), 0, 0]}>
                <Box size={[pw - 0.03, 0.03, pd - 0.03]} at={[0, 0, 0]} material={rail} />
                <Box size={[pw - 0.07, 0.034, pd - 0.07]} at={[0, 0.001, 0]} material={cell} />
                {[-1, 0, 1].map((t) => (
                  <Box key={t} size={[0.006, 0.036, pd - 0.08]} at={[t * pw * 0.24, 0.001, 0]} material={line} cast={false} />
                ))}
                {[-1, 0, 1].map((t) => (
                  <Box key={`y${t}`} size={[pw - 0.08, 0.036, 0.006]} at={[0, 0.001, t * pd * 0.24]} material={line} cast={false} />
                ))}
              </group>
            ))}
          </group>
        )
      })}
    </>
  )
}

/**
 * Rooftop plant: a square condenser with coils on every side and its fan on
 * top, or, when it is drawn wider, a low cased unit with a duct.
 */
function RooftopUnit({ w, d }: { w: number; d: number }) {
  const shell = useSolid({ color: '#AEB2B4', roughness: 0.5, metalness: 0.35 })
  const dark = useSolid({ color: '#2F3335', roughness: 0.7, metalness: 0.3 })
  const low = w > d * 1.25
  const h = low ? 0.36 : 0.5
  const y = 0.08 + h / 2
  const r = Math.min(w, d)
  return (
    <>
      {[-1, 1].map((side) => (
        <Box key={side} size={[0.08, 0.08, d]} at={[side * w * 0.36, 0.04, 0]} material={dark} />
      ))}
      {low ? (
        <>
          <Box size={[w * 0.7, h, d]} at={[-w * 0.15, y, 0]} material={shell} />
          <Box size={[w * 0.3, h * 0.6, d * 0.6]} at={[w * 0.35, 0.08 + h * 0.3, 0]} material={shell} />
          <Box size={[w * 0.4, 0.02, d * 0.7]} at={[-w * 0.15, 0.09 + h, 0]} material={dark} />
          <Box size={[w * 0.5, h * 0.42, 0.02]} at={[-w * 0.15, y, d / 2]} material={dark} />
        </>
      ) : (
        <>
          <Box size={[w, h, d]} at={[0, y, 0]} material={shell} />
          {/* Coils behind a grille, so each side reads as slats. */}
          <Box size={[w - 0.12, h - 0.14, d + 0.01]} at={[0, y, 0]} material={dark} />
          <Box size={[w + 0.01, h - 0.14, d - 0.12]} at={[0, y, 0]} material={dark} />
          {[-2, -1, 0, 1, 2].map((slat) => (
            <Box key={slat} size={[w + 0.02, 0.018, d + 0.02]} at={[0, y + slat * h * 0.14, 0]} material={shell} cast={false} />
          ))}
          <mesh position={[0, 0.083 + h, 0]} rotation={[-Math.PI / 2, 0, 0]} material={dark}>
            <circleGeometry args={[r * 0.4, 28]} />
          </mesh>
          {[0.16, 0.28, 0.4].map((ring) => (
            <mesh key={ring} position={[0, 0.09 + h, 0]} rotation={[-Math.PI / 2, 0, 0]} material={shell}>
              <torusGeometry args={[r * ring, 0.007, 6, 28]} />
            </mesh>
          ))}
        </>
      )}
    </>
  )
}

function Condenser({ w, d }: { w: number; d: number }) {
  const shell = useSolid({ color: '#E4E4E0', roughness: 0.5, metalness: 0.1 })
  const dark = useSolid({ color: '#3A3D40', roughness: 0.7, metalness: 0.2 })
  return (
    <>
      <Box size={[w, 0.66, d]} at={[0, 0.41, 0]} material={shell} />
      {[-1, 1].map((side) => (
        <Box key={side} size={[0.06, 0.08, d]} at={[side * w * 0.32, 0.04, 0]} material={dark} />
      ))}
      <mesh position={[-w * 0.13, 0.42, d / 2 + 0.003]} material={dark}>
        <circleGeometry args={[0.25, 28]} />
      </mesh>
      {[0.09, 0.16, 0.23].map((r) => (
        <mesh key={r} position={[-w * 0.13, 0.42, d / 2 + 0.008]} material={shell}>
          <torusGeometry args={[r, 0.006, 6, 28]} />
        </mesh>
      ))}
    </>
  )
}

function Island({ w, d, wood }: { w: number; d: number; wood: THREE.Material }) {
  const body = useSolid({ color: '#EDEAE3', roughness: 0.6, metalness: 0 })
  const stone = useSolid({ color: '#F4F2EE', roughness: 0.2, metalness: 0 })
  const steel = useSolid({ color: '#2E3134', roughness: 0.5, metalness: 0.4 })
  const deep = d * 0.65
  const back = -d / 2 + deep / 2
  return (
    <>
      <Box size={[w - 0.1, 0.86, deep - 0.18]} at={[0, 0.43, back - 0.06]} material={body} />
      <Box size={[w, 0.05, deep]} at={[0, 0.9, back]} material={stone} />
      {[-1, 1].map((side) => (
        <Box key={side} size={[0.05, 0.9, deep]} at={[side * (w / 2 - 0.025), 0.45, back]} material={stone} />
      ))}
      {spread(stoolsAlong(w), w * 0.94).map((x) => (
        <group key={x} position={[x, 0, d / 2 - 0.2]}>
          <Legs w={0.34} d={0.34} h={0.64} thick={0.025} material={steel} />
          <Box size={[0.38, 0.05, 0.36]} at={[0, 0.66, 0]} material={wood} soft={0.02} />
        </group>
      ))}
    </>
  )
}

function Rug({ w, d }: { w: number; d: number }) {
  const pile = useSolid({ color: '#D9D2C5', roughness: 1, metalness: 0 })
  const edge = useSolid({ color: '#A79C8B', roughness: 1, metalness: 0 })
  return (
    <>
      <Box size={[w, 0.014, d]} at={[0, 0.007, 0]} material={edge} cast={false} />
      <Box size={[w - 0.16, 0.018, d - 0.16]} at={[0, 0.009, 0]} material={pile} cast={false} />
    </>
  )
}

function PlantPot({ w, seed }: { w: number; seed: number }) {
  const pot = useSolid({ color: '#E8E5DF', roughness: 0.7, metalness: 0 })
  const soil = useSolid({ color: '#3A3027', roughness: 1, metalness: 0 })
  return (
    <>
      <mesh position={[0, 0.2, 0]} material={pot} castShadow receiveShadow>
        <cylinderGeometry args={[w * 0.32, w * 0.24, 0.4, 24]} />
      </mesh>
      <mesh position={[0, 0.395, 0]} material={soil}>
        <cylinderGeometry args={[w * 0.29, w * 0.29, 0.02, 24]} />
      </mesh>
      <group position={[0, 0.36, 0]}>
        <Single kind="tree" size={(w / 0.6) * 0.33} seed={seed} />
      </group>
    </>
  )
}

function FloorLamp({ w, lit }: { w: number; lit: boolean }) {
  const steel = useSolid({ color: '#2E3134', roughness: 0.4, metalness: 0.6 })
  const shade = useSolid(
    { color: '#F6EAD2', roughness: 0.9, metalness: 0 },
    { side: THREE.DoubleSide, emissive: '#FFC27A', emissiveIntensity: lit ? 1.6 : 0.1 },
  )
  return (
    <>
      <mesh position={[0, 0.015, 0]} material={steel} castShadow>
        <cylinderGeometry args={[w * 0.32, w * 0.32, 0.03, 24]} />
      </mesh>
      <mesh position={[0, 0.72, 0]} material={steel} castShadow>
        <cylinderGeometry args={[0.014, 0.014, 1.4, 10]} />
      </mesh>
      <mesh position={[0, 1.5, 0]} material={shade}>
        <cylinderGeometry args={[w * 0.38, w * 0.48, 0.3, 28, 1, true]} />
      </mesh>
    </>
  )
}

/** Any piece this file knows, or null for one it does not. */
export function GardenPiece({
  fixture,
  lit,
  wood,
  flush = false,
  on = false,
}: {
  fixture: DrawFixture
  /** Lamps on: dusk or night. */
  lit: boolean
  wood: THREE.Material
  /** Solar panels lying along a pitched roof rather than propped on a flat one. */
  flush?: boolean
  /** Opened by a press. */
  on?: boolean
}) {
  const m = useOutdoor()
  const w = Math.max(0.1, fixture.width)
  const d = Math.max(0.1, fixture.depth)
  const seed = seedOf(fixture.id)

  switch (fixture.kind) {
    case 'pool':
      return <Pool w={w} d={d} lit={lit} />
    case 'patio':
      return <Patio w={w} d={d} />
    case 'steppingStones':
      return <SteppingStones w={w} d={d} />
    case 'hedge':
      return <Hedge w={w} d={d} seed={seed} />
    case 'planterBed':
      return <Bed w={w} d={d} seed={seed} />
    case 'tree':
      return <Single kind="tree" size={Math.min(w, d) / 2.4} seed={seed} />
    case 'shrub':
      return <Single kind="shrub" size={Math.min(w, d) / 1.1} seed={seed} />
    case 'grassClump':
      return <Single kind="grass" size={Math.min(w, d) / 0.9} seed={seed} />
    case 'gardenLight':
      return <GardenLight lit={lit} />
    case 'fencePanel':
      return <FencePanel w={w} />
    case 'lounger':
      return <Lounger w={w} d={d} m={m} />
    case 'outdoorSofa':
    case 'outdoorChair':
      return <OutdoorSeat w={w} d={d} m={m} />
    case 'outdoorTable':
      return <LowTable w={w} d={d} m={m} />
    case 'deckBench':
      return <DeckBench w={w} d={d} m={m} />
    case 'outdoorDining':
      return <DiningSet w={w} d={d} top={m.teak} frame={m.frame} seat={m.sling} />
    case 'diningSet':
      return <DiningSet w={w} d={d} top={wood} frame={wood} seat={m.accent} />
    case 'bbq':
      return <Barbecue w={w} d={d} m={m} on={on} />
    case 'solar':
      return <Solar w={w} d={d} tilt={flush ? 0 : 0.17} />
    case 'acUnit':
      // Nearly as deep as it is wide: the kind that stands on a roof.
      return d > w * 0.6 ? <RooftopUnit w={w} d={d} /> : <Condenser w={w} d={d} />
    case 'island':
      return <Island w={w} d={d} wood={wood} />
    case 'rug':
      return <Rug w={w} d={d} />
    case 'plantPot':
      return <PlantPot w={Math.min(w, d)} seed={seed} />
    case 'floorLamp':
      return <FloorLamp w={Math.min(w, d)} lit={lit} />
    default:
      return null
  }
}
