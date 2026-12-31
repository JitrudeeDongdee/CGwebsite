import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { spread } from '../drawing/fixtures'
import { Box } from './Garden'
import type { Palette } from './Furniture'
import { Hinged } from './Moving'

/**
 * Bathroom ware. China and tubs are curved, which boxes cannot say, so these
 * are lofted: a stack of outlines, joined up the outside, over the rim and
 * down the inside in one skin. Same rules as the other pieces: built to the
 * fixture's own width and depth, back at -d/2.
 */
interface PieceProps {
  w: number
  d: number
  p: Palette
}

type At = [number, number, number]

/** One outline: how far it reaches each way from the loft's own middle. */
export interface Ring {
  y: number
  /** Half the width. */
  w: number
  front: number
  back: number
  /** 2 is an oval; higher is squarer. */
  square?: number
  squareBack?: number
}

const ROUND = 48

function loft(rings: Ring[], capped: boolean): THREE.BufferGeometry {
  const points: number[] = []
  const faces: number[] = []
  const bend = (value: number, n: number) => Math.sign(value) * Math.abs(value) ** (2 / n)
  for (const { y, w, front, back, square = 2, squareBack = square } of rings) {
    for (let i = 0; i < ROUND; i++) {
      const a = (i / ROUND) * Math.PI * 2
      const ahead = Math.sin(a) >= 0
      const n = ahead ? square : squareBack
      points.push(w * bend(Math.cos(a), n), y, (ahead ? front : back) * bend(Math.sin(a), n))
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < ROUND; i++) {
      const next = (i + 1) % ROUND
      const [a, b, c, e] = [r * ROUND + i, r * ROUND + next, (r + 1) * ROUND + i, (r + 1) * ROUND + next]
      faces.push(a, c, b, b, c, e)
    }
  }
  if (capped) {
    const last = (rings.length - 1) * ROUND
    const { y, front, back } = rings[rings.length - 1]
    points.push(0, y, (front - back) / 2)
    for (let i = 0; i < ROUND; i++) faces.push(last + i, rings.length * ROUND, last + ((i + 1) % ROUND))
  }
  const made = new THREE.BufferGeometry()
  made.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  made.setIndex(faces)
  made.computeVertexNormals()
  return made
}

/** The same outlines with more between them, so a profile bends and does not fold. */
function eased(rings: Ring[], steps = 5): Ring[] {
  const all = rings.map((one) => ({ square: 2, squareBack: one.square ?? 2, ...one }))
  const at = (i: number) => all[Math.max(0, Math.min(all.length - 1, i))]
  const out: Ring[] = []
  for (let i = 0; i < all.length - 1; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const mix = (k: 'y' | 'w' | 'front' | 'back' | 'square' | 'squareBack') =>
        0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t * t * t)
      out.push({ y: mix('y'), w: mix('w'), front: mix('front'), back: mix('back'), square: mix('square'), squareBack: mix('squareBack') })
    }
  }
  return [...out, all[all.length - 1]]
}

export function Loft({ rings, at = [0, 0, 0], material, capped = true, cast = true }: { rings: Ring[]; at?: At; material: THREE.Material; capped?: boolean; cast?: boolean }) {
  const key = JSON.stringify(rings)
  const geometry = useMemo(() => loft(JSON.parse(key) as Ring[], capped), [key, capped])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh position={at} geometry={geometry} material={material} castShadow={cast} receiveShadow />
}

/** A bent pipe through some points. */
function Pipe({ through, r, material }: { through: At[]; r: number; material: THREE.Material }) {
  const key = JSON.stringify(through)
  const geometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3((JSON.parse(key) as At[]).map((one) => new THREE.Vector3(...one)), false, 'catmullrom', 0.35)
    return new THREE.TubeGeometry(curve, 28, r, 10)
  }, [key, r])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} material={material} castShadow />
}

export function Rod({ at, r, h, material, turn, cast = true }: { at: At; r: number | [number, number]; h: number; material: THREE.Material; turn?: At; cast?: boolean }) {
  const [top, foot] = typeof r === 'number' ? [r, r] : r
  return (
    <mesh position={at} rotation={turn} material={material} castShadow={cast}>
      <cylinderGeometry args={[top, foot, h, 24]} />
    </mesh>
  )
}

/** A mixer tap standing on something, its spout reaching towards +z. */
export function Tap({ at, h, reach, p }: { at: At; h: number; reach: number; p: Palette }) {
  return (
    <group position={at}>
      <Rod at={[0, 0.006, 0]} r={0.026} h={0.012} material={p.chrome} />
      <Rod at={[0, h * 0.3, 0]} r={0.019} h={h * 0.6} material={p.chrome} />
      <Pipe through={[[0, h * 0.5, 0], [0, h * 0.86, 0.004], [0, h, reach * 0.4], [0, h * 0.94, reach * 0.88], [0, h * 0.8, reach]]} r={0.011} material={p.chrome} />
      <Box size={[0.014, 0.012, 0.075]} at={[0.026, h * 0.52, 0.01]} turn={[-0.35, 0.5, 0]} material={p.chrome} soft={0.005} />
    </group>
  )
}

/** A towel over an edge that runs along x. */
function Towel({ at, w, drop, thick, material }: { at: At; w: number; drop: number; thick: number; material: THREE.Material }) {
  return (
    <group position={at}>
      <Box size={[w, 0.022, thick + 0.03]} at={[0, 0.011, 0]} material={material} soft={0.01} />
      <Box size={[w, drop, 0.018]} at={[0, 0.012 - drop / 2, thick / 2 + 0.01]} material={material} soft={0.008} />
      <Box size={[w, drop * 0.45, 0.018]} at={[0, 0.012 - drop * 0.225, -thick / 2 - 0.01]} material={material} soft={0.008} />
    </group>
  )
}

/** Close-coupled, its foot skirted to the floor. A press lifts the lid. */
export function Toilet({ w, d, p, on }: PieceProps & { on: boolean }) {
  const wall = -d / 2
  const tank = Math.min(0.18, d * 0.27)
  // The bowl's widest point, and how far it runs to the front and to the tank.
  const middle = wall + d * 0.62
  const front = d / 2 - middle
  const back = middle - wall
  const seat = back - tank - 0.035
  const half = w * 0.47
  const lid = (y: number, inset: number): Ring => ({ y, w: half - inset, front: front - inset, back: seat - inset, square: 2.1, squareBack: 3.4 })
  return (
    <>
      <Loft
        at={[0, 0, middle]}
        material={p.ceramic}
        rings={[
          { y: 0, w: half * 0.66, front: front * 0.62, back: back - 0.03, squareBack: 7 },
          { y: 0.03, w: half * 0.64, front: front * 0.6, back: back - 0.03, squareBack: 7 },
          { y: 0.16, w: half * 0.68, front: front * 0.68, back: back - 0.03, squareBack: 7 },
          { y: 0.28, w: half * 0.84, front: front * 0.86, back: back - 0.02, squareBack: 7 },
          { y: 0.36, w: half * 0.97, front: front * 0.98, back: back - 0.01, squareBack: 7 },
          { y: 0.385, w: half * 0.99, front: front * 0.995, back: back - 0.01, squareBack: 7 },
          { y: 0.4, w: half * 0.965, front: front * 0.975, back: back - 0.015, squareBack: 7 },
          // Over the rim and down into the bowl.
          { y: 0.4, w: half * 0.74, front: front * 0.78, back: seat * 0.8, squareBack: 2.4 },
          { y: 0.385, w: half * 0.7, front: front * 0.74, back: seat * 0.76, squareBack: 2.4 },
          { y: 0.29, w: half * 0.56, front: front * 0.52, back: seat * 0.62 },
          { y: 0.21, w: half * 0.32, front: front * 0.24, back: seat * 0.36 },
        ]}
      />
      <Loft at={[0, 0, middle]} material={p.water} cast={false} rings={[{ y: 0.238, w: half * 0.42, front: front * 0.35, back: seat * 0.46 }]} />
      {/* The seat is a ring; the lid a shallow dome. */}
      <Loft
        at={[0, 0, middle]}
        material={p.ceramic}
        capped={false}
        rings={[
          lid(0.403, 0.004),
          lid(0.408, 0),
          lid(0.418, 0),
          lid(0.423, 0.006),
          { y: 0.423, w: half * 0.68, front: front * 0.7, back: seat * 0.7 },
          { y: 0.405, w: half * 0.66, front: front * 0.68, back: seat * 0.68 },
        ]}
      />
      <Hinged open={on} hinge={[0, 0.43, middle - seat + 0.012]} angle={-1.72} axis="x">
        <Loft at={[0, 0, middle]} material={p.ceramic} rings={[lid(0.4265, 0.012), lid(0.4265, 0.002), lid(0.44, 0), lid(0.447, 0.008), lid(0.4525, 0.06)]} />
      </Hinged>
      {[-1, 1].map((side) => (
        <Rod key={side} at={[side * w * 0.17, 0.425, middle - seat + 0.004]} r={0.012} h={0.05} turn={[0, 0, Math.PI / 2]} material={p.chrome} cast={false} />
      ))}
      <Box size={[w * 0.93, 0.368, tank - 0.015]} at={[0, 0.579, wall + tank / 2]} material={p.ceramic} soft={0.022} />
      <Box size={[w * 0.96, 0.032, tank]} at={[0, 0.77, wall + tank / 2]} material={p.ceramic} soft={0.014} />
      <Rod at={[0, 0.788, wall + tank / 2]} r={0.026} h={0.008} material={p.chrome} cast={false} />
      <Box size={[0.002, 0.002, 0.05]} at={[0.006, 0.793, wall + tank / 2]} material={p.recess} cast={false} />
      {/* Water supply to the tank. */}
      <Pipe through={[[-w * 0.43, 0.16, wall + 0.012], [-w * 0.43, 0.17, wall + 0.05], [-w * 0.42, 0.29, wall + 0.06], [-w * 0.36, 0.4, wall + 0.07]]} r={0.006} material={p.chrome} />
    </>
  )
}

/** The basin: up from its foot, over a flat rim and down to the waste. */
function basin(w: number, front: number, back: number, foot: number, top: number, shelf: number, square = 2.6): Ring[] {
  const deep = top - foot
  const rim = 0.018
  const inner = back - shelf
  return [
    ...eased([
      { y: foot, w: w * 0.42, front: front * 0.42, back: back * 0.5, square },
      { y: foot + deep * 0.12, w: w * 0.62, front: front * 0.62, back: back * 0.7, square },
      { y: foot + deep * 0.4, w: w * 0.84, front: front * 0.84, back: back * 0.88, square, squareBack: square * 1.3 },
      { y: top - deep * 0.25, w: w * 0.97, front: front * 0.97, back: back * 0.98, square, squareBack: square * 1.6 },
      { y: top - 0.012, w, front, back, square, squareBack: square * 1.6 },
    ]),
    { y: top - 0.002, w: w - 0.003, front: front - 0.003, back: back - 0.003, square, squareBack: square * 1.6 },
    { y: top, w: w - 0.009, front: front - 0.009, back: back - 0.009, square, squareBack: square * 1.6 },
    { y: top, w: w - rim, front: front - rim, back: inner - rim * 0.4, square },
    { y: top - 0.01, w: w - rim - 0.006, front: front - rim - 0.006, back: inner - rim, square },
    { y: top - deep * 0.45, w: w * 0.8, front: front * 0.78, back: inner * 0.78, square },
    { y: top - deep * 0.72, w: w * 0.5, front: front * 0.46, back: inner * 0.46 },
    { y: top - deep * 0.78, w: w * 0.12, front: front * 0.12, back: inner * 0.12 },
  ]
}

/** On a pedestal. */
export function Sink({ w, d, p }: PieceProps) {
  const top = 0.85
  return (
    <>
      <Loft
        at={[0, 0, -d * 0.12]}
        material={p.ceramic}
        rings={eased([
          { y: 0, w: w * 0.23, front: d * 0.22, back: d * 0.24, squareBack: 5 },
          { y: 0.03, w: w * 0.22, front: d * 0.21, back: d * 0.24, squareBack: 5 },
          { y: 0.12, w: w * 0.16, front: d * 0.16, back: d * 0.22, squareBack: 5 },
          { y: 0.45, w: w * 0.14, front: d * 0.15, back: d * 0.22, squareBack: 5 },
          { y: 0.7, w: w * 0.24, front: d * 0.26, back: d * 0.3, squareBack: 5 },
        ])}
      />
      <Loft material={p.ceramic} rings={basin(w / 2, d / 2, d / 2, 0.64, top, 0.085)} />
      <Rod at={[0, top - 0.155, 0]} r={0.02} h={0.006} material={p.chrome} cast={false} />
      <Tap at={[0, top, -d / 2 + 0.05]} h={0.17} reach={0.13} p={p} />
    </>
  )
}

/** Drawers hung off the wall, a bowl on the counter and a lit mirror over it. */
export function Vanity({ w, d, p }: PieceProps) {
  const back = -d / 2
  const counter = 0.8
  const bowls = w >= 1.5 ? 2 : 1
  const each = w / bowls
  const bowl = Math.min(0.23, each * 0.28)
  const deep = Math.min(0.17, d * 0.35)
  const drawers = 2
  const face = 0.46 / drawers
  const glass = { w: Math.max(0.3, w * 0.88), h: 0.85, y: 1.58 }
  return (
    <>
      <Box size={[w - 0.02, 0.48, d - 0.04]} at={[0, 0.53, -0.02]} material={p.wood} />
      {/* Dark in the joints, so the drawers read as drawers. */}
      <Box size={[w - 0.03, 0.47, 0.004]} at={[0, 0.53, d / 2 - 0.039]} material={p.recess} cast={false} />
      {Array.from({ length: drawers }, (_, row) =>
        spread(bowls, w - 0.02).map((x) => (
          <group key={`${row}${x}`} position={[x, 0.305 + face * (row + 0.5), d / 2 - 0.03]}>
            <Box size={[(w - 0.02) / bowls - 0.008, face - 0.022, 0.018]} at={[0, -0.006, 0]} material={p.wood} soft={0.003} />
          </group>
        )),
      )}
      <Box size={[w, 0.03, d]} at={[0, counter - 0.015, 0]} material={p.stone} soft={0.005} />
      <Box size={[w, 0.09, 0.012]} at={[0, counter + 0.045, back + 0.006]} material={p.stone} />
      {spread(bowls, w).map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <Loft at={[0, 0, 0.035]} material={p.ceramic} rings={basin(bowl, deep, deep, counter, counter + 0.125, 0, 2.8)} />
          <Rod at={[0, counter + 0.031, 0.035]} r={0.02} h={0.006} material={p.chrome} cast={false} />
          <Tap at={[0, counter, back + 0.055]} h={0.27} reach={0.15} p={p} />
        </group>
      ))}
      {/* Soap, and a folded towel, where there is room beside the bowl. */}
      {each - bowl * 2 > 0.4 && (
        <>
          <Rod at={[-w / 2 + 0.1, counter + 0.06, back + 0.12]} r={0.03} h={0.12} material={p.accent} />
          <Rod at={[-w / 2 + 0.1, counter + 0.135, back + 0.12]} r={0.007} h={0.035} material={p.chrome} />
          <Box size={[0.012, 0.01, 0.05]} at={[-w / 2 + 0.1, counter + 0.153, back + 0.135]} material={p.chrome} cast={false} />
          {[0, 1].map((i) => (
            <Box key={i} size={[0.17, 0.035, 0.24]} at={[w / 2 - 0.12, counter + 0.018 + i * 0.034, 0]} material={i ? p.linen : p.fabric} soft={0.015} />
          ))}
        </>
      )}
      <Box size={[glass.w - 0.06, glass.h - 0.06, 0.006]} at={[0, glass.y, back + 0.003]} material={p.stone} cast={false} />
      <Box size={[glass.w + 0.02, glass.h + 0.02, 0.008]} at={[0, glass.y, back + 0.01]} material={p.shade} cast={false} />
      <Box size={[glass.w, glass.h, 0.016]} at={[0, glass.y, back + 0.02]} material={p.mirror} soft={0.006} />
    </>
  )
}

/** A tub with sloping ends, its tap at one of them. */
export function Bathtub({ w, d, p }: PieceProps) {
  const [hw, hd] = [w / 2, d / 2]
  const at = (y: number, inset: number, square = 3.6): Ring => ({ y, w: hw - inset * 1.5, front: hd - inset, back: hd - inset, square })
  const level = 0.4
  const rim = 0.56
  const tap = Math.min(hw * 0.62, hw - 0.3)
  return (
    <>
      <Loft
        material={p.ceramic}
        rings={[
          at(0, 0.085),
          at(0.02, 0.08),
          at(0.2, 0.055),
          at(0.42, 0.025),
          at(rim - 0.03, 0.004),
          at(rim - 0.015, 0),
          at(rim - 0.004, 0.003),
          at(rim, 0.012),
          at(rim, 0.04),
          at(rim - 0.008, 0.05),
          at(level, 0.075, 3.2),
          at(0.22, 0.12, 3),
          at(0.14, 0.18, 2.8),
        ]}
      />
      <Loft material={p.bath} cast={false} rings={[at(level, 0.074, 3.2)]} />
      <Rod at={[tap, 0.48, -hd + 0.066]} r={0.026} h={0.01} turn={[Math.PI / 2, 0, 0]} material={p.chrome} cast={false} />
      {/* The mixer on the rim against the wall, with its hand shower. */}
      <Tap at={[tap, rim, -hd + 0.028]} h={0.2} reach={0.17} p={p} />
      <Rod at={[tap - 0.13, rim + 0.03, -hd + 0.028]} r={0.012} h={0.06} material={p.chrome} />
      <Rod at={[tap - 0.13, rim + 0.13, -hd + 0.04]} r={[0.016, 0.01]} h={0.17} turn={[0.14, 0, 0]} material={p.chrome} />
      {/* A board across, and a towel over the side. */}
      <Box size={[0.2, 0.022, d - 0.02]} at={[-hw * 0.12, rim + 0.012, 0]} material={p.wood} soft={0.006} />
      <Rod at={[-hw * 0.12, rim + 0.058, -d * 0.12]} r={0.03} h={0.07} material={p.linen} />
      <Box size={[0.07, 0.03, 0.1]} at={[-hw * 0.12, rim + 0.038, d * 0.12]} material={p.accent} soft={0.012} />
      <Towel at={[-hw * 0.52, rim, hd - 0.022]} w={0.32} drop={0.36} thick={0.05} material={p.fabric} />
    </>
  )
}

/** A glass corner: walls behind and to the left, a door in front. */
export function Shower({ w, d, p, on }: PieceProps & { on: boolean }) {
  const high = 2
  const foot = 0.06
  const middle = foot + high / 2
  const [right, front, wall] = [w / 2 - 0.012, d / 2 - 0.012, -d / 2]
  const door = w * 0.58
  const fixed = w - door - 0.02
  const hinge = -w / 2 + fixed + 0.012
  const pane = (size: At, at: At) => (
    <mesh position={at} material={p.glass}>
      <boxGeometry args={size} />
    </mesh>
  )
  const riser = -w * 0.06
  return (
    <>
      <Box size={[w, foot, d]} at={[0, foot / 2, 0]} material={p.ceramic} soft={0.015} />
      <Box size={[w - 0.1, 0.004, d - 0.1]} at={[0, foot + 0.001, 0]} material={p.stone} cast={false} />
      <Box size={[Math.min(0.5, w * 0.55), 0.005, 0.06]} at={[0, foot + 0.003, wall + 0.12]} material={p.chrome} cast={false} />
      {/* Fixed panes in slim channels. */}
      {pane([0.008, high, d - 0.03], [right, middle, 0])}
      {pane([fixed, high, 0.008], [-w / 2 + fixed / 2 + 0.006, middle, front])}
      {[foot + 0.01, foot + high].map((y) => (
        <group key={y}>
          <Box size={[0.022, 0.022, d - 0.01]} at={[right, y, 0]} material={p.chrome} />
          <Box size={[w - 0.01, 0.022, 0.022]} at={[0, y, front]} material={p.chrome} />
        </group>
      ))}
      {([[right, front], [right, wall + 0.012], [-w / 2 + 0.012, front]] as const).map(([x, z]) => (
        <Box key={`${x}${z}`} size={[0.022, high, 0.022]} at={[x, middle, z]} material={p.chrome} />
      ))}
      <Hinged open={on} hinge={[hinge, 0, front]} angle={-1.35}>
        {pane([door - 0.035, high - 0.04, 0.008], [hinge + (door - 0.035) / 2, middle, front])}
        {[foot + 0.3, foot + high - 0.3].map((y) => (
          <Box key={y} size={[0.05, 0.07, 0.022]} at={[hinge + 0.012, y, front]} material={p.chrome} cast={false} />
        ))}
        {[-1, 1].map((side) => (
          <Rod key={side} at={[hinge + door - 0.1, 1.08, front + side * 0.035]} r={0.009} h={0.32} material={p.chrome} cast={false} />
        ))}
        {[0.95, 1.21].map((y) => (
          <Rod key={y} at={[hinge + door - 0.1, y, front]} r={0.006} h={0.07} turn={[Math.PI / 2, 0, 0]} material={p.chrome} cast={false} />
        ))}
      </Hinged>
      <ShowerSet riser={riser} wall={wall} d={d} p={p} />
    </>
  )
}

/** Bar, riser, rain head, hand shower and bottles, on the wall behind. */
function ShowerSet({ riser, wall, d, p }: { riser: number; wall: number; d: number; p: Palette }) {
  return (
    <>
      {/* Thermostat bar, riser and rain head on the back wall. */}
      <Rod at={[riser, 1.08, wall + 0.07]} r={0.021} h={0.28} turn={[0, 0, Math.PI / 2]} material={p.chrome} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Rod at={[riser + side * 0.16, 1.08, wall + 0.07]} r={0.025} h={0.045} turn={[0, 0, Math.PI / 2]} material={p.chrome} />
          <Rod at={[riser + side * 0.08, 1.08, wall + 0.035]} r={0.016} h={0.07} turn={[Math.PI / 2, 0, 0]} material={p.chrome} />
        </group>
      ))}
      <Pipe
        through={[[riser, 1.09, wall + 0.07], [riser, 1.6, wall + 0.07], [riser, 2.02, wall + 0.07], [riser, 2.1, wall + 0.13], [riser, 2.1, wall + d * 0.42]]}
        r={0.011}
        material={p.chrome}
      />
      <Rod at={[riser, 2.07, wall + d * 0.42]} r={0.012} h={0.06} material={p.chrome} />
      <Rod at={[riser, 2.035, wall + d * 0.42]} r={0.12} h={0.014} material={p.chrome} />
      <Rod at={[riser, 2.026, wall + d * 0.42]} r={0.11} h={0.004} material={p.recess} cast={false} />
      {/* Hand shower on the riser, and its hose. */}
      <Rod at={[riser, 1.62, wall + 0.115]} r={[0.011, 0.009]} h={0.17} turn={[0.45, 0, 0]} material={p.chrome} />
      <Rod at={[riser, 1.7, wall + 0.165]} r={0.045} h={0.018} turn={[1.15, 0, 0]} material={p.chrome} />
      <Pipe
        through={[[riser, 1.55, wall + 0.08], [riser + 0.05, 1.2, wall + 0.12], [riser + 0.12, 0.72, wall + 0.12], [riser + 0.17, 0.85, wall + 0.1], [riser + 0.1, 1.06, wall + 0.075]]}
        r={0.006}
        material={p.chrome}
      />
      {/* A shelf with bottles. */}
      <Box size={[0.24, 0.012, 0.1]} at={[riser + 0.26, 1.3, wall + 0.055]} material={p.chrome} />
      {[p.accent, p.linen, p.recess].map((material, i) => (
        <Rod key={i} at={[riser + 0.19 + i * 0.07, 1.306 + (0.15 - i * 0.02) / 2, wall + 0.055]} r={0.024} h={0.15 - i * 0.02} material={material} />
      ))}
    </>
  )
}

/** A walk-in shower: no glass and no step, a floor of its own with a drain along the wall. */
export function ShowerOpen({ w, d, p }: PieceProps) {
  const wall = -d / 2
  return (
    <>
      <Box size={[w, 0.012, d]} at={[0, 0.006, 0]} material={p.stone} cast={false} />
      <Box size={[w * 0.8, 0.004, 0.07]} at={[0, 0.013, wall + 0.1]} material={p.chrome} cast={false} />
      <Box size={[w * 0.78, 0.002, 0.03]} at={[0, 0.016, wall + 0.1]} material={p.recess} cast={false} />
      <ShowerSet riser={-w * 0.06} wall={wall} d={Math.min(d, 1.05)} p={p} />
    </>
  )
}

/**
 * Two basins against a low wall of their own, which screens whatever is behind
 * it: a shower or a bath. The wall is fluted on the far side and stops well
 * short of the ceiling, so the light comes over it.
 */
export function VanityScreen({ w, d, p }: PieceProps) {
  const thick = 0.09
  const high = 1.25
  const back = -d / 2
  const counter = 0.8
  const deep = d - thick
  const middle = back + thick + deep / 2
  const bowl = Math.min(0.21, w * 0.14)
  const flutes = Math.max(6, Math.round(w / 0.055))
  const front = d / 2
  return (
    <>
      <Box size={[w, high, thick - 0.03]} at={[0, high / 2, back + thick / 2 + 0.015]} material={p.linen} />
      <Box size={[w + 0.01, 0.03, thick + 0.015]} at={[0, high + 0.015, back + thick / 2]} material={p.stone} soft={0.004} />
      {spread(flutes, w).map((x) => (
        <Rod key={x} at={[x, high / 2, back + 0.032]} r={(w / flutes) * 0.47} h={high} material={p.linen} cast={false} />
      ))}
      <Box size={[w - 0.02, 0.46, deep - 0.04]} at={[0, 0.54, middle - 0.02]} material={p.wood} />
      <Box size={[w - 0.03, 0.45, 0.004]} at={[0, 0.54, front - 0.039]} material={p.recess} cast={false} />
      {[0, 1].flatMap((row) =>
        spread(2, w - 0.02).map((x) => (
          <Box
            key={`${row}${x}`}
            size={[(w - 0.02) / 2 - 0.008, 0.21, 0.018]}
            at={[x, 0.42 + row * 0.23, front - 0.03]}
            material={p.wood}
            soft={0.003}
          />
        )),
      )}
      <Box size={[w, 0.03, deep]} at={[0, counter - 0.015, middle]} material={p.stone} soft={0.005} />
      {spread(2, w).map((x) => (
        <group key={x} position={[x, 0, middle]}>
          <Loft at={[0, 0, 0.03]} material={p.ceramic} rings={basin(bowl, deep * 0.33, deep * 0.33, counter, counter + 0.125, 0, 2.4)} />
          <Rod at={[0, counter + 0.031, 0.03]} r={0.02} h={0.006} material={p.chrome} cast={false} />
          <Tap at={[0, counter, -deep / 2 + 0.05]} h={0.27} reach={0.14} p={p} />
          {/* A round mirror on a post off the top of the wall. */}
          <Rod at={[0, high + 0.06, -deep / 2 - 0.03]} r={0.01} h={0.12} material={p.chrome} />
          <Rod at={[0, high + 0.33, -deep / 2 - 0.03]} r={0.245} h={0.016} turn={[Math.PI / 2, 0, 0]} material={p.chrome} />
          <Rod at={[0, high + 0.33, -deep / 2 - 0.018]} r={0.232} h={0.012} turn={[Math.PI / 2, 0, 0]} material={p.mirror} cast={false} />
        </group>
      ))}
      <Rod at={[0, counter + 0.06, middle - deep * 0.25]} r={0.03} h={0.12} material={p.accent} />
    </>
  )
}
