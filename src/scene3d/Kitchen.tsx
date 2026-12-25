import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { counterSink, kitchenRun, spread, stoolsAlong } from '../drawing/fixtures'
import { Loft, Rod, Tap, type Ring } from './Bathroom'
import { Box, Legs } from './Garden'
import type { Palette } from './Furniture'
import { Hinged } from './Moving'

/**
 * Kitchen units. A run is mostly rows of the same small thing (doors, handles,
 * tiles, bars), so each row is merged into one mesh: `Boxes`. Same rules as
 * the other pieces: built to the fixture's own width and depth, back at -d/2.
 */
interface PieceProps {
  w: number
  d: number
  p: Palette
}

/** Width, height, depth, then the middle. */
export type Slab = [number, number, number, number, number, number]

const TOP = 0.9
const THICK = 0.035
const KICK = 0.1
/** Below this a cabinet is solid; above it there may be a bowl. */
const DEEP = 0.68

export function Boxes({ all, material, cast = true }: { all: Slab[]; material: THREE.Material; cast?: boolean }) {
  const key = JSON.stringify(all)
  const geometry = useMemo(() => {
    const parts = (JSON.parse(key) as Slab[]).map(([w, h, d, x, y, z]) => new THREE.BoxGeometry(w, h, d).translate(x, y, z))
    const made = mergeGeometries(parts)
    for (const part of parts) part.dispose()
    return made
  }, [key])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} material={material} castShadow={cast} receiveShadow />
}

/** A slab from `x1` to `x2` with an opening left in it for a sink. */
function around(x1: number, x2: number, y: number, h: number, z1: number, z2: number, hole: { x: number; w: number; z: number; d: number }): Slab[] {
  const [left, right] = [hole.x - hole.w / 2, hole.x + hole.w / 2]
  const [back, front] = [hole.z - hole.d / 2, hole.z + hole.d / 2]
  const across = (a: number, b: number, from: number, to: number): Slab => [b - a, h, to - from, (a + b) / 2, y, (from + to) / 2]
  return [across(x1, left, z1, z2), across(right, x2, z1, z2), across(left, right, z1, back), across(left, right, front, z2)]
}

function sinkHole(x: number, w: number, d: number) {
  return { x, w, z: 0.03, d: d * 0.64 }
}

/** A steel bowl let into the worktop, with its tap behind. */
function Bowl({ x, w, d, p }: { x: number; w: number } & Omit<PieceProps, 'w'>) {
  const hole = sinkHole(x, w, d)
  const [hw, hd] = [w / 2, hole.d / 2]
  const ring = (y: number, inset: number, square: number): Ring => ({ y, w: hw - inset, front: hd - inset, back: hd - inset, square })
  return (
    <>
      <Loft
        at={[x, 0, hole.z]}
        material={p.metal}
        cast={false}
        rings={[ring(TOP - 0.002, -0.012, 14), ring(TOP + 0.003, -0.01, 14), ring(TOP + 0.003, 0.012, 11), ring(TOP - 0.006, 0.018, 10), ring(DEEP + 0.03, 0.03, 9), ring(DEEP + 0.012, 0.06, 7)]}
      />
      <Rod at={[x, DEEP + 0.015, hole.z]} r={0.035} h={0.006} material={p.chrome} cast={false} />
      <Tap at={[x, TOP, -d / 2 + 0.055]} h={0.32} reach={0.2} p={p} />
    </>
  )
}

/** Fronts with a dark joint round each: doors one high, drawers three. */
function fronts(x1: number, x2: number, count: number, rows: number, z: number, y1 = KICK + 0.01, y2 = TOP - THICK - 0.012): { faces: Slab[]; pulls: Slab[] } {
  const [w, h] = [(x2 - x1) / count, (y2 - y1) / rows]
  const faces: Slab[] = []
  const pulls: Slab[] = []
  for (let i = 0; i < count; i++) {
    for (let row = 0; row < rows; row++) {
      const [x, y] = [x1 + w * (i + 0.5), y1 + h * (row + 0.5)]
      faces.push([w - 0.008, h - 0.008, 0.018, x, y, z - 0.021])
      if (w > 0.2) pulls.push([Math.min(0.2, w * 0.5), 0.012, 0.012, x, y + h / 2 - 0.045, z - 0.006])
    }
  }
  return { faces, pulls }
}

/** The run under the worktop, sink and all, from `x1` to `x2`. */
function Base({ x1, x2, d, sink, doors, drawers, p }: { x1: number; x2: number; d: number; sink: { x: number; w: number }; doors: [number, number, number]; drawers?: [number, number]; p: Palette }) {
  const [back, front] = [-d / 2, d / 2]
  const hole = sinkHole(sink.x, sink.w, d)
  const [mid, wide] = [(x1 + x2) / 2, x2 - x1]
  const shut = fronts(...doors, 1, front)
  const pulled = drawers ? fronts(...drawers, 1, 3, front) : { faces: [], pulls: [] }
  return (
    <>
      <Box size={[wide, KICK, d - 0.09]} at={[mid, KICK / 2, -0.045]} material={p.recess} />
      <Boxes
        material={p.linen}
        all={[
          [wide, DEEP - KICK, d - 0.036, mid, (DEEP + KICK) / 2, -0.018],
          ...around(x1, x2, (DEEP + TOP - THICK) / 2, TOP - THICK - DEEP, back, front - 0.036, hole),
        ]}
      />
      <Box size={[wide - 0.004, TOP - THICK - KICK, 0.004]} at={[mid, (TOP - THICK + KICK) / 2, front - 0.034]} material={p.recess} cast={false} />
      <Boxes all={[...shut.faces, ...pulled.faces]} material={p.linen} />
      <Boxes all={[...shut.pulls, ...pulled.pulls]} material={p.metal} cast={false} />
      <Bowl x={sink.x} w={sink.w} d={d} p={p} />
    </>
  )
}

/** A wooden board and a jar of spoons, leaning on the wall behind. */
function Props({ x, back, p }: { x: number; back: number; p: Palette }) {
  return (
    <>
      <Box size={[0.22, 0.32, 0.018]} at={[x, TOP + 0.158, back + 0.055]} turn={[-0.16, 0, 0]} material={p.wood} soft={0.008} />
      <Rod at={[x + 0.18, TOP + 0.065, back + 0.09]} r={0.045} h={0.13} material={p.ceramic} />
      {[-1, 0, 1].map((i) => (
        <Rod key={i} at={[x + 0.18 + i * 0.022, TOP + 0.18, back + 0.09]} r={[0.012, 0.005]} h={0.2} turn={[0.08 * i, 0, -0.14 * i]} material={i ? p.wood : p.chrome} />
      ))}
    </>
  )
}

/** Gas hob: four burners under two iron grates, a pot on one of them. */
function Hob({ x, w, d, p }: { x: number } & PieceProps) {
  const [wide, deep] = [w - 0.03, d * 0.78]
  const [dx, dz] = [wide * 0.25, deep * 0.21]
  const z = -0.005
  const y = TOP + 0.012
  const burners = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => [x + sx * dx, z - deep * 0.06 + sz * dz] as const))
  const grates = burners.flatMap(([bx, bz]): Slab[] => [
    [dx * 1.8, 0.01, 0.01, bx, y + 0.03, bz],
    [0.01, 0.01, dz * 1.85, bx, y + 0.03, bz],
    ...[-1, 1].flatMap((side): Slab[] => [
      [0.012, 0.012, dz * 1.95, bx + side * dx * 0.9, y + 0.028, bz],
      [dx * 1.8, 0.012, 0.012, bx, y + 0.028, bz + side * dz * 0.95],
      [0.012, 0.028, 0.012, bx + side * dx * 0.9, y + 0.014, bz + side * dz * 0.95],
    ]),
  ])
  const [px, pz] = burners[0]
  const pot = Math.min(0.105, dz * 1.05)
  return (
    <>
      <Box size={[wide, 0.012, deep]} at={[x, TOP + 0.006, z]} material={p.worktop} soft={0.005} />
      {burners.map(([bx, bz], i) => (
        <group key={i}>
          <Rod at={[bx, y + 0.006, bz]} r={0.045} h={0.012} material={p.metal} cast={false} />
          <Rod at={[bx, y + 0.015, bz]} r={0.03} h={0.01} material={p.recess} cast={false} />
        </group>
      ))}
      <Boxes all={grates} material={p.recess} cast={false} />
      {spread(4, wide * 0.6).map((at) => (
        <Rod key={at} at={[x + at, y + 0.01, z + deep / 2 - 0.03]} r={0.016} h={0.02} material={p.chrome} cast={false} />
      ))}
      <group position={[px, y + 0.035, pz]}>
        <Rod at={[0, 0.065, 0]} r={pot} h={0.13} material={p.chrome} />
        <Rod at={[0, 0.136, 0]} r={[pot * 0.7, pot * 1.03]} h={0.014} material={p.chrome} />
        <Rod at={[0, 0.156, 0]} r={0.016} h={0.028} material={p.recess} />
        <Box size={[pot * 2.6, 0.014, 0.05]} at={[0, 0.105, 0]} material={p.recess} soft={0.006} />
      </group>
    </>
  )
}

/** Built under the hob. A press drops its door. */
function Oven({ x, w, d, p, on }: { x: number; on: boolean } & PieceProps) {
  const front = d / 2
  const [low, high] = [KICK + 0.07, 0.73]
  const tall = high - low
  const middle = (low + high) / 2
  return (
    <>
      <Boxes
        material={p.recess}
        all={[
          [w, low, d - 0.09, x, low / 2, -0.045],
          [w, TOP - THICK - high, d - 0.04, x, (high + TOP - THICK) / 2, -0.02],
          [w, tall, 0.08, x, middle, -d / 2 + 0.04],
          [0.03, tall, d - 0.04, x - w / 2 + 0.015, middle, -0.02],
          [0.03, tall, d - 0.04, x + w / 2 - 0.015, middle, -0.02],
        ]}
      />
      <Boxes material={p.metal} cast={false} all={Array.from({ length: 9 }, (_, i): Slab => [0.006, 0.006, d - 0.2, x + (i / 8 - 0.5) * (w - 0.1), middle - 0.03, 0.01])} />
      {on && <Box size={[w * 0.5, 0.012, 0.06]} at={[x, high - 0.008, 0]} material={p.shade} cast={false} />}
      <Box size={[w - 0.008, 0.115, 0.02]} at={[x, high + 0.064, front - 0.022]} material={p.metal} soft={0.004} />
      <Box size={[0.12, 0.04, 0.004]} at={[x, high + 0.064, front - 0.011]} material={p.recess} cast={false} />
      {[-1, 1].map((side) => (
        <Rod key={side} at={[x + side * w * 0.32, high + 0.064, front - 0.007]} r={0.02} h={0.014} turn={[Math.PI / 2, 0, 0]} material={p.chrome} cast={false} />
      ))}
      <Hinged open={on} hinge={[x, low + 0.01, front - 0.022]} angle={1.45} axis="x">
        <Box size={[w - 0.008, tall - 0.008, 0.02]} at={[x, middle, front - 0.024]} material={p.metal} soft={0.004} />
        <Box size={[w - 0.09, tall - 0.17, 0.004]} at={[x, middle - 0.03, front - 0.013]} material={p.worktop} cast={false} />
        <Boxes
          material={p.chrome}
          cast={false}
          all={[
            [w * 0.76, 0.014, 0.01, x, high - 0.055, front - 0.005],
            [0.012, 0.014, 0.012, x - w * 0.34, high - 0.055, front - 0.013],
            [0.012, 0.014, 0.012, x + w * 0.34, high - 0.055, front - 0.013],
          ]}
        />
      </Hinged>
    </>
  )
}

/** Glazed tiles in courses, each other one shifted half a tile. */
function tiles(w: number, y1: number, y2: number, z: number): Slab[] {
  const rows = Math.max(1, Math.round((y2 - y1) / 0.1))
  const high = (y2 - y1) / rows
  const wide = w / Math.max(1, Math.round(w / 0.2))
  const all: Slab[] = []
  for (let row = 0; row < rows; row++) {
    for (let from = row % 2 ? -wide / 2 : 0; from < w - 0.01; from += wide) {
      const [a, b] = [Math.max(0, from), Math.min(w, from + wide)]
      all.push([b - a - 0.004, high - 0.004, 0.008, (a + b) / 2 - w / 2, y1 + high * (row + 0.5), z])
    }
  }
  return all
}

/** Hob over an oven, drawers beside it, then the sink; units and a hood above. */
export function Kitchen({ w, d, p, on }: PieceProps & { on: boolean }) {
  const run = kitchenRun(w)
  const back = -d / 2
  const left = run.hob - run.oven / 2
  const spare = left + w / 2
  const [low, high] = [1.46, 2.16]
  const deep = Math.min(0.34, d * 0.57)
  const wall = fronts(run.from, w / 2, run.doorCount + 1, 1, back + deep, low, high)
  const side = fronts(-w / 2, left, 1, 1, d / 2)
  return (
    <>
      <Base x1={run.from} x2={w / 2} d={d} sink={run.sink} doors={[run.doors, w / 2, run.doorCount]} drawers={[run.from, run.doors]} p={p} />
      {/* What is left beyond the oven: a narrow unit. */}
      <Box size={[spare, KICK, d - 0.09]} at={[(left - w / 2) / 2, KICK / 2, -0.045]} material={p.recess} />
      <Box size={[spare, TOP - THICK - KICK, d - 0.032]} at={[(left - w / 2) / 2, (TOP - THICK + KICK) / 2, -0.016]} material={p.linen} />
      <Boxes all={side.faces} material={p.linen} />
      {side.pulls.length > 0 && <Boxes all={side.pulls} material={p.metal} cast={false} />}
      <Oven x={run.hob} w={run.oven} d={d} p={p} on={on} />
      <Boxes all={around(-w / 2, w / 2, TOP - THICK / 2, THICK, back, d / 2, sinkHole(run.sink.x, run.sink.w, d))} material={p.stone} />
      <Hob x={run.hob} w={run.oven} d={d} p={p} />
      {/* Grout, then the tiles standing proud of it. */}
      <Boxes
        material={p.fabric}
        cast={false}
        all={[
          [w, low - TOP, 0.006, 0, (TOP + low) / 2, back + 0.003],
          [run.oven, high - low, 0.006, run.hob, (low + high) / 2, back + 0.003],
        ]}
      />
      <Boxes all={tiles(w, TOP, low, back + 0.009)} material={p.ceramic} cast={false} />
      <Boxes all={tiles(run.oven, low, high, back + 0.009).map(([a, b, c, x, y, z]) => [a, b, c, x + run.hob, y, z])} material={p.ceramic} cast={false} />
      <Box size={[w / 2 - run.from, high - low, deep - 0.034]} at={[(w / 2 + run.from) / 2, (low + high) / 2, back + (deep - 0.034) / 2]} material={p.wood} />
      <Box size={[w / 2 - run.from - 0.004, high - low - 0.004, 0.003]} at={[(w / 2 + run.from) / 2, (low + high) / 2, back + deep - 0.0325]} material={p.recess} cast={false} />
      <Boxes all={wall.faces} material={p.wood} />
      {/* A strip of light over the worktop. */}
      <Box size={[w / 2 - run.from - 0.1, 0.008, 0.025]} at={[(w / 2 + run.from) / 2, low - 0.003, back + deep * 0.6]} material={p.shade} cast={false} />
      {/* The hood: a thin canopy and its flue. */}
      <Box size={[run.oven - 0.01, 0.05, Math.min(0.48, d * 0.8)]} at={[run.hob, 1.585, back + Math.min(0.48, d * 0.8) / 2 + 0.013]} material={p.metal} soft={0.008} />
      <Box size={[run.oven * 0.45, high - 1.6, 0.25]} at={[run.hob, (high + 1.6) / 2, back + 0.138]} material={p.metal} soft={0.004} />
      <Box size={[run.oven * 0.6, 0.004, 0.05]} at={[run.hob, 1.558, back + 0.3]} material={p.shade} cast={false} />
      {/* Shelves with bowls where there is width for them. */}
      {spare > 0.22 &&
        [low + 0.02, low + 0.36].map((y, i) => (
          <group key={y} position={[(left - w / 2) / 2, y, back + 0.13]}>
            <Box size={[spare - 0.02, 0.025, 0.22]} at={[0, 0, 0.013]} material={p.wood} />
            {i ? (
              <>
                <Rod at={[-0.05, 0.073, 0.01]} r={0.035} h={0.12} material={p.accent} />
                <Rod at={[0.05, 0.063, 0.01]} r={0.035} h={0.1} material={p.linen} />
              </>
            ) : (
              [0, 1, 2].map((n) => <Rod key={n} at={[0, 0.03 + n * 0.022, 0.01]} r={[0.075, 0.045]} h={0.034} material={n % 2 ? p.fabric : p.ceramic} />)
            )}
          </group>
        ))}
      <Props x={run.from + 0.17} back={back} p={p} />
    </>
  )
}

/** A run with nothing on the wall, so it can stand under a window. */
export function Counter({ w, d, p }: PieceProps) {
  const sink = { x: 0, w: counterSink(w) }
  return (
    <>
      <Base x1={-w / 2} x2={w / 2} d={d} sink={sink} doors={[-w / 2, w / 2, Math.max(1, Math.round(w / 0.6))]} p={p} />
      <Boxes
        material={p.stone}
        all={[...around(-w / 2, w / 2, TOP - THICK / 2, THICK, -d / 2, d / 2, sinkHole(0, sink.w, d)), [w, 0.06, 0.012, 0, TOP + 0.03, -d / 2 + 0.006]]}
      />
      {w > 1 && (
        <>
          <Rod at={[sink.w / 2 + 0.1, TOP + 0.07, -d / 2 + 0.09]} r={0.028} h={0.14} material={p.accent} />
          <Rod at={[sink.w / 2 + 0.1, TOP + 0.155, -d / 2 + 0.09]} r={0.007} h={0.03} material={p.chrome} />
        </>
      )}
    </>
  )
}

/** Drawers for the cook at the back, stools along the front. */
export function Island({ w, d, p }: PieceProps) {
  const deep = d * 0.65
  const back = -d / 2 + deep / 2
  const body = { w: w - 0.1, d: deep - 0.18, z: back - 0.06 }
  const cook = body.z - body.d / 2
  const { faces, pulls } = fronts(-body.w / 2, body.w / 2, Math.max(1, Math.round(body.w / 0.6)), 3, 0, KICK + 0.01, 0.865)
  const tray = -w * 0.3
  return (
    <>
      <Box size={[body.w, KICK, body.d - 0.06]} at={[0, KICK / 2, body.z + 0.03]} material={p.recess} />
      <Box size={[body.w, 0.875 - KICK, body.d]} at={[0, (0.875 + KICK) / 2, body.z]} material={p.wood} />
      <Box size={[body.w - 0.004, 0.77, 0.003]} at={[0, 0.488, cook - 0.0015]} material={p.recess} cast={false} />
      <Boxes all={faces.map(([a, b, , x, y]) => [a, b, 0.018, x, y, cook - 0.012])} material={p.linen} />
      <Boxes all={pulls.map(([a, b, c, x, y]) => [a, b, c, x, y, cook - 0.024])} material={p.metal} cast={false} />
      <Boxes
        material={p.stone}
        all={[
          [w, 0.05, deep, 0, 0.9, back],
          [0.05, 0.875, deep, -w / 2 + 0.025, 0.4375, back],
          [0.05, 0.875, deep, w / 2 - 0.025, 0.4375, back],
        ]}
      />
      {/* A board, and a bowl of fruit. */}
      <Box size={[w * 0.2, 0.022, deep * 0.5]} at={[tray, 0.936, back]} material={p.wood} soft={0.008} />
      <Loft
        at={[w * 0.12, 0, back]}
        material={p.ceramic}
        rings={[
          { y: 0.926, w: 0.06, front: 0.06, back: 0.06 },
          { y: 0.95, w: 0.11, front: 0.11, back: 0.11 },
          { y: 1.005, w: 0.15, front: 0.15, back: 0.15 },
          { y: 1.007, w: 0.142, front: 0.142, back: 0.142 },
          { y: 0.955, w: 0.09, front: 0.09, back: 0.09 },
        ]}
      />
      {([[-0.045, 0.985, 0.03], [0.05, 0.985, 0.02], [0, 0.985, -0.055], [0.005, 1.035, 0]] as const).map(([x, y, z], i) => (
        <mesh key={i} position={[w * 0.12 + x, y, back + z]} material={p.fruit} castShadow>
          <sphereGeometry args={[0.04, 16, 12]} />
        </mesh>
      ))}
      {spread(stoolsAlong(w), w * 0.94).map((x) => (
        <group key={x} position={[x, 0, d / 2 - 0.2]}>
          <Legs w={0.32} d={0.32} h={0.63} thick={0.022} material={p.recess} />
          <Boxes
            material={p.recess}
            all={[
              [0.3, 0.018, 0.018, 0, 0.22, 0.149],
              [0.3, 0.018, 0.018, 0, 0.22, -0.149],
              [0.018, 0.018, 0.3, 0.149, 0.22, 0],
              [0.018, 0.018, 0.3, -0.149, 0.22, 0],
              [0.32, 0.02, 0.32, 0, 0.625, 0],
            ]}
          />
          <Box size={[0.37, 0.05, 0.37]} at={[0, 0.66, 0]} material={p.accent} soft={0.024} />
        </group>
      ))}
    </>
  )
}
