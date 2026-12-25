import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { firewoodStack, framesAlong, spread } from '../drawing/fixtures'
import { WALL_HEIGHT } from '../drawing/building3d'
import { Rod } from './Bathroom'
import { Flames } from './Flames'
import { Box } from './Garden'
import type { Palette } from './Furniture'
import { Boxes, type Slab } from './Kitchen'

/** Stove, logs, pictures and a deck chair. Back at -d/2, like the rest. */
interface PieceProps {
  w: number
  d: number
  p: Palette
}

/** Logs lying front to back: bark round them, pale wood at the ends. */
function Logs({ all, p }: { all: { x: number; y: number; z: number; r: number; long: number; turn?: number }[]; p: Palette }) {
  const key = JSON.stringify(all)
  const [bark, ends] = useMemo(() => {
    const logs = JSON.parse(key) as typeof all
    const join = (parts: THREE.BufferGeometry[]) => {
      const made = mergeGeometries(parts)
      for (const part of parts) part.dispose()
      return made
    }
    const place = (part: THREE.BufferGeometry, log: (typeof all)[number]) => part.rotateY(log.turn ?? 0).translate(log.x, log.y, log.z)
    return [
      join(logs.map((log) => place(new THREE.CylinderGeometry(log.r, log.r, log.long, 9, 1, true).rotateX(Math.PI / 2), log))),
      join(
        logs.flatMap((log) => [
          place(new THREE.CircleGeometry(log.r, 9).translate(0, 0, log.long / 2), log),
          place(new THREE.CircleGeometry(log.r, 9).rotateY(Math.PI).translate(0, 0, -log.long / 2), log),
        ]),
      ),
    ]
  }, [key])
  useEffect(
    () => () => {
      bark.dispose()
      ends.dispose()
    },
    [bark, ends],
  )
  return (
    <>
      <mesh geometry={bark} material={p.bark} castShadow receiveShadow />
      <mesh geometry={ends} material={p.wood} receiveShadow />
    </>
  )
}

/** A bar in the piece's side view, from one point to another. */
function Bar({ x, from, to, thick, material }: { x: number; from: [number, number]; to: [number, number]; thick: number; material: THREE.Material }) {
  const [dy, dz] = [to[0] - from[0], to[1] - from[1]]
  return (
    <Box
      size={[thick, thick, Math.hypot(dy, dz) + thick * 0.6]}
      at={[x, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2]}
      turn={[-Math.atan2(dy, dz), 0, 0]}
      material={material}
      soft={thick * 0.25}
    />
  )
}

/** A black iron stove on its hearth, the flue going up to the ceiling. A press lights it. */
export function WoodStove({ w, d, p, on }: PieceProps & { on: boolean }) {
  const hearth = 0.03
  const [sw, sd] = [Math.min(0.56, w * 0.62), Math.min(0.46, d * 0.52)]
  const z = -d / 2 + sd / 2 + d * 0.16
  const front = z + sd / 2
  const [low, high] = [hearth + 0.3, hearth + 0.72]
  const wall = 0.04
  const middle = (low + high) / 2
  const flue = { from: high + 0.05, z: z - sd * 0.12 }
  return (
    <>
      <Box size={[w, hearth, d]} at={[0, hearth / 2, 0]} material={p.stone} soft={0.006} />
      <Boxes
        material={p.iron}
        all={[
          // A base with a gap for wood under the firebox.
          [sw, 0.03, sd, 0, hearth + 0.015, z],
          [wall, 0.27, sd, -sw / 2 + wall / 2, hearth + 0.15, z],
          [wall, 0.27, sd, sw / 2 - wall / 2, hearth + 0.15, z],
          [sw, 0.27, wall, 0, hearth + 0.15, z - sd / 2 + wall / 2],
          // The firebox, open at the front.
          [sw, wall, sd, 0, low, z],
          [wall, high - low, sd, -sw / 2 + wall / 2, middle, z],
          [wall, high - low, sd, sw / 2 - wall / 2, middle, z],
          [sw, high - low, wall, 0, middle, z - sd / 2 + wall / 2],
          [sw + 0.03, 0.04, sd + 0.03, 0, high + 0.015, z],
        ]}
      />
      {/* The door: a frame round its glass, and a handle. */}
      <Boxes
        material={p.iron}
        all={[
          [sw - 0.05, 0.045, 0.02, 0, low + 0.045, front + 0.008],
          [sw - 0.05, 0.045, 0.02, 0, high - 0.03, front + 0.008],
          [0.045, high - low - 0.03, 0.02, -sw / 2 + 0.05, middle + 0.007, front + 0.008],
          [0.045, high - low - 0.03, 0.02, sw / 2 - 0.05, middle + 0.007, front + 0.008],
        ]}
      />
      <Box size={[sw - 0.1, high - low - 0.1, 0.004]} at={[0, middle + 0.007, front + 0.004]} material={p.glass} cast={false} />
      <Rod at={[sw / 2 - 0.05, middle, front + 0.034]} r={0.007} h={0.13} material={p.chrome} />
      <Logs
        p={p}
        all={[
          { x: -0.06, y: low + 0.06, z, r: 0.038, long: sd * 0.62, turn: 0.5 },
          { x: 0.07, y: low + 0.06, z, r: 0.036, long: sd * 0.62, turn: -0.4 },
          { x: 0, y: low + 0.125, z, r: 0.034, long: sd * 0.6, turn: 1.2 },
          ...[-0.1, 0, 0.1].map((x, i) => ({ x, y: hearth + 0.075, z: z + 0.01, r: 0.045, long: sd - 0.08 - i * 0.02 })),
        ]}
      />
      {on && <Flames size={sw * 0.48} at={[0, low + 0.07, z + 0.03]} />}
      <Rod at={[0, (flue.from + WALL_HEIGHT) / 2, flue.z]} r={0.075} h={WALL_HEIGHT - flue.from} material={p.iron} />
      <Rod at={[0, flue.from, flue.z]} r={0.092} h={0.05} material={p.iron} />
      <Rod at={[0, WALL_HEIGHT * 0.62, flue.z]} r={0.081} h={0.03} material={p.iron} />
    </>
  )
}

/** Split logs in a black steel rack. */
export function Firewood({ w, d, p }: PieceProps) {
  const { high, logs } = firewoodStack(w)
  const bar = 0.025
  const foot = 0.08
  const [sx, sz] = [w / 2 - bar / 2, d / 2 - 0.05]
  return (
    <>
      <Boxes
        material={p.iron}
        all={[
          ...[-1, 1].flatMap((side): Slab[] => [
            ...[-1, 1].map((end): Slab => [bar, high, bar, side * sx, high / 2, end * sz]),
            [bar, bar, sz * 2, side * sx, high - bar / 2, 0],
            [bar, bar, sz * 2, side * sx, foot, 0],
          ]),
          ...[-1, 1].map((end): Slab => [w, bar, bar, 0, foot, end * sz]),
          [w, bar, bar, 0, high - bar / 2, -sz],
        ]}
      />
      <Logs p={p} all={logs.map(({ x, y, r, out }) => ({ x, y: y + foot + bar / 2, z: out, r, long: d - 0.07 }))} />
    </>
  )
}

/** Framed prints on the wall behind, at eye height. Wider means more of them. */
export function WallArt({ w, d, p }: PieceProps) {
  const count = framesAlong(w)
  const pitch = w / count
  const wide = Math.min(pitch - 0.05, 0.72)
  const high = Math.min(0.75, wide * 1.35)
  const z = -d / 2
  const y = 1.55
  return (
    <>
      {spread(count, w).map((x, i) => {
        const [iw, ih] = [wide - 0.17, high - 0.17]
        const tone = i % 2 ? [p.accent, p.wood] : [p.wood, p.accent]
        return (
          <group key={x} position={[x, y, z]}>
            <Boxes
              material={p.iron}
              all={[
                [wide, 0.022, 0.03, 0, high / 2 - 0.011, 0.015],
                [wide, 0.022, 0.03, 0, -high / 2 + 0.011, 0.015],
                [0.022, high, 0.03, -wide / 2 + 0.011, 0, 0.015],
                [0.022, high, 0.03, wide / 2 - 0.011, 0, 0.015],
              ]}
            />
            <Box size={[wide - 0.02, high - 0.02, 0.014]} at={[0, 0, 0.007]} material={p.ceramic} cast={false} />
            {/* The print: a sun over two hills, the hills swapped on the next. */}
            <Box size={[iw, ih, 0.002]} at={[0, 0, 0.015]} material={p.fabric} cast={false} />
            <mesh position={[(i % 2 ? -1 : 1) * iw * 0.18, ih * 0.2, 0.0175]} material={tone[0]}>
              <circleGeometry args={[iw * 0.17, 28]} />
            </mesh>
            <Hill w={iw} h={ih} peak={i % 2 ? 0.3 : -0.25} top={-0.02} at={0.0185} material={tone[1]} />
            <Hill w={iw} h={ih} peak={i % 2 ? -0.3 : 0.3} top={-0.2} at={0.0195} material={p.bark} />
          </group>
        )
      })}
    </>
  )
}

/** A rounded hill along the foot of a print. */
function Hill({ w, h, peak, top, at, material }: { w: number; h: number; peak: number; top: number; at: number; material: THREE.Material }) {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(-w / 2, -h / 2)
    shape.lineTo(-w / 2, h * (top - 0.12))
    shape.quadraticCurveTo(w * peak, h * (top + 0.14), w / 2, h * (top - 0.14))
    shape.lineTo(w / 2, -h / 2)
    return new THREE.ShapeGeometry(shape, 16)
  }, [w, h, peak, top])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh position={[0, 0, at]} geometry={geometry} material={material} />
}

/** Low and leaning back: crossed black legs, corded back, pale cushions. */
export function DeckChair({ w, d, p }: PieceProps) {
  const thick = 0.034
  const side = w / 2 - thick / 2
  // Height, then front to back, of the side view's joints.
  const seat: [[number, number], [number, number]] = [[0.36, d * 0.42], [0.25, -d * 0.2]]
  const top: [number, number] = [0.8, -d * 0.46]
  const lean = Math.atan2(seat[1][1] - top[1], top[0] - seat[1][0])
  const tall = Math.hypot(top[0] - seat[1][0], top[1] - seat[1][1])
  const pitch = Math.atan2(seat[0][0] - seat[1][0], seat[0][1] - seat[1][1])
  const long = Math.hypot(seat[0][0] - seat[1][0], seat[0][1] - seat[1][1])
  const inner = w - thick * 2
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Bar x={s * side} from={seat[1]} to={seat[0]} thick={thick} material={p.iron} />
          <Bar x={s * side} from={seat[1]} to={top} thick={thick} material={p.iron} />
          <Bar x={s * (side - thick)} from={[thick / 2, d * 0.44]} to={[0.27, -d * 0.12]} thick={thick * 0.9} material={p.iron} />
          <Bar x={s * (side - thick)} from={[thick / 2, -d * 0.44]} to={[0.33, d * 0.28]} thick={thick * 0.9} material={p.iron} />
        </group>
      ))}
      <group position={[0, seat[1][0], seat[1][1]]} rotation={[-lean, 0, 0]}>
        <Boxes
          material={p.iron}
          all={[
            [inner, thick, thick, 0, tall, 0],
            [inner, thick, thick, 0, 0.02, 0],
            ...spread(11, inner).map((x): Slab => [0.012, tall, 0.01, x, tall / 2, 0]),
          ]}
        />
        <Box size={[inner - 0.06, tall * 0.62, 0.09]} at={[0, tall * 0.42, 0.06]} material={p.linen} soft={0.035} />
      </group>
      <group position={[0, seat[1][0], seat[1][1]]} rotation={[-pitch, 0, 0]}>
        <Boxes material={p.iron} all={spread(5, long).map((z): Slab => [inner, 0.012, 0.03, 0, 0, z + long / 2])} />
        <Box size={[inner - 0.03, 0.1, long - 0.06]} at={[0, 0.06, long / 2 + 0.02]} material={p.linen} soft={0.035} />
      </group>
    </>
  )
}
