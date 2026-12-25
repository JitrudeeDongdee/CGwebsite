import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { lampsAlong, roundPair, spread } from '../drawing/fixtures'
import { WALL_HEIGHT } from '../drawing/building3d'
import { Loft, Rod, Tap, type Ring } from './Bathroom'
import { Box, Glow, Legs } from './Garden'
import type { Palette } from './Furniture'
import { Boxes, type Slab } from './Kitchen'
import { Sliding } from './Moving'
import { Screen } from './Screen'

/**
 * Pieces for a warm modern interior: timber, pale stone, brass and hidden
 * lights. Same rules as the others: built to the fixture's own width and
 * depth, back at -d/2.
 */
interface PieceProps {
  w: number
  d: number
  p: Palette
}

/** A turned shape: radius and height up its side. */
function Turned({ side, at = [0, 0, 0], material }: { side: [number, number][]; at?: [number, number, number]; material: THREE.Material }) {
  const key = JSON.stringify(side)
  const geometry = useMemo(() => new THREE.LatheGeometry((JSON.parse(key) as [number, number][]).map(([r, y]) => new THREE.Vector2(r, y)), 40), [key])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh position={at} geometry={geometry} material={material} castShadow receiveShadow />
}

/** A round top with its edge eased, from `y` up. */
const disc = (r: number, y: number, thick: number): [number, number][] => [
  [0, y],
  [r - 0.012, y],
  [r, y + thick * 0.4],
  [r, y + thick * 0.75],
  [r - 0.006, y + thick],
  [0, y + thick],
]

export function RoundTables({ w, d, p }: PieceProps) {
  const [high, low] = roundPair(w, d)
  return (
    <>
      {[{ ...high, h: 0.42 }, { ...low, h: 0.32 }].map(({ x, y, r, h }) => (
        <group key={h} position={[x, 0, y]}>
          <Turned material={p.stone} side={disc(r, h - 0.035, 0.035)} />
          <Turned material={p.brass} side={[[0, 0.004], [r * 0.46, 0.004], [r * 0.46, 0.02], [r * 0.42, h * 0.5], [r * 0.46, h - 0.036], [0, h - 0.036]]} />
        </group>
      ))}
      {/* A vase on one, books and a cup on the other. */}
      <Turned at={[high.x - high.r * 0.25, 0.42, high.y - high.r * 0.2]} material={p.ceramic} side={[[0, 0], [0.04, 0], [0.066, 0.05], [0.06, 0.1], [0.026, 0.145], [0.032, 0.165], [0.024, 0.16], [0.02, 0.14], [0, 0.13]]} />
      <Box size={[0.24, 0.022, 0.17]} at={[low.x + 0.03, 0.331, low.y]} turn={[0, 0.3, 0]} material={p.accent} />
      <Box size={[0.2, 0.02, 0.15]} at={[low.x + 0.03, 0.352, low.y]} turn={[0, 0.1, 0]} material={p.linen} />
      <Turned at={[low.x + 0.03, 0.362, low.y]} material={p.ceramic} side={[[0, 0], [0.024, 0], [0.036, 0.05], [0.031, 0.05], [0.02, 0.01], [0, 0.01]]} />
    </>
  )
}

export function SideTable({ w, d, p }: PieceProps) {
  const r = Math.min(w, d) / 2
  return (
    <>
      <Turned material={p.iron} side={[[0, 0], [r * 0.62, 0], [r * 0.62, 0.02], [r * 0.5, 0.05], [r * 0.24, 0.3], [r * 0.2, 0.42], [r * 0.34, 0.51], [0, 0.515]]} />
      <Turned material={p.iron} side={disc(r, 0.515, 0.025)} />
      <Turned at={[r * 0.15, 0.54, 0]} material={p.wood} side={[[0, 0], [0.045, 0], [0.05, 0.08], [0.044, 0.08], [0.04, 0.06], [0, 0.06]]} />
    </>
  )
}

const BOARD = 0.028
const BASE = 0.42

/**
 * Open shelves over a closed base, with a light under every board. Things on
 * them are gathered by finish, so a whole wall of books is a few draws.
 */
function LitBays({ x: middle, w, d, high, bays, p, lit, seed }: { x: number; w: number; d: number; high: number; bays: number; lit: boolean; seed: number; p: Palette }) {
  const rows = Math.max(3, Math.round((high - BASE) / 0.4))
  const pitch = (high - BASE - BOARD) / rows
  const bay = (w - BOARD) / bays
  const [timber, things, vases, strips] = useMemo(() => {
    const boards: Slab[] = [
      [w, high, 0.02, 0, high / 2, -d / 2 + 0.01],
      ...Array.from({ length: bays + 1 }, (_, i): Slab => [BOARD, high - BASE, d - 0.02, -w / 2 + BOARD / 2 + i * bay, (high + BASE) / 2, 0.01]),
      ...Array.from({ length: rows + 1 }, (_, i): Slab => [w, BOARD, d - 0.02, 0, BASE + BOARD / 2 + i * pitch, 0.01]),
      [w, BASE - 0.06, d - 0.04, 0, 0.06 + (BASE - 0.06) / 2, -0.02],
      ...spread(bays, w - BOARD).map((x): Slab => [bay - 0.008, BASE - 0.085, 0.018, x, 0.065 + (BASE - 0.085) / 2, d / 2 - 0.029]),
    ]
    const stock: Slab[][] = [[], [], [], []]
    const pots: { x: number; y: number; s: number }[] = []
    const lights: Slab[] = []
    for (let row = 0; row < rows; row++) {
      const floor = BASE + BOARD + row * pitch
      spread(bays, w - BOARD).forEach((x, i) => {
        lights.push([bay - BOARD - 0.02, 0.008, 0.012, x, floor + pitch - BOARD - 0.004, -d / 2 + 0.05])
        const room = bay - BOARD - 0.06
        const pick = (row * 5 + i * 3 + seed) % 4
        // A run of books to one side, something to look at on the other.
        if (pick < 3) {
          const books = Math.max(3, Math.floor((room * (pick === 1 ? 0.75 : 0.5)) / 0.034))
          const from = pick === 2 ? x + room / 2 - books * 0.034 : x - room / 2
          for (let n = 0; n < books; n++) {
            const odd = Math.abs(Math.sin(row * 31.7 + i * 11.3 + n * 7.9 + seed)) % 1
            const tall = Math.min(pitch - 0.09, 0.17 + odd * 0.09)
            stock[Math.floor(odd * 97) % 4].push([0.028, tall, d * 0.5, from + n * 0.034 + 0.017, floor + tall / 2, 0])
          }
        } else stock[1].push([room * 0.42, 0.05, d * 0.5, x - room * 0.18, floor + 0.025, 0], [room * 0.36, 0.04, d * 0.45, x - room * 0.18, floor + 0.07, 0])
        if (pick !== 1) pots.push({ x: pick === 2 ? x - room * 0.27 : x + room * 0.28, y: floor, s: Math.min(1, pitch * 2.2) })
      })
    }
    return [boards, stock, pots, lights]
  }, [w, d, high, bays, rows, pitch, bay, seed])
  const books = [p.linen, p.accent, p.recess, p.fabric]
  return (
    <group position={[middle, 0, 0]}>
      <Boxes material={p.wood} all={timber} />
      <Box size={[w - 0.03, BASE - 0.07, 0.004]} at={[0, 0.06 + (BASE - 0.06) / 2, d / 2 - 0.039]} material={p.recess} cast={false} />
      <Box size={[w - 0.04, 0.06, d - 0.1]} at={[0, 0.03, -0.03]} material={p.recess} cast={false} />
      {things.map((all, i) => all.length > 0 && <Boxes key={i} material={books[i]} all={all} />)}
      {vases.map(({ x, y, s }, i) => (
        <group key={`${x} ${y}`} position={[x, y, 0]} scale={s}>
          <Turned material={[p.ceramic, p.accent, p.brass][i % 3]} side={i % 2 ? [[0, 0], [0.05, 0], [0.075, 0.05], [0.06, 0.12], [0.03, 0.15], [0.03, 0.18], [0, 0.17]] : [[0, 0], [0.04, 0], [0.045, 0.13], [0.025, 0.2], [0.032, 0.22], [0, 0.21]]} />
        </group>
      ))}
      <Boxes material={lit ? p.lit : p.linen} all={strips} cast={false} />
      {lit && strips.map(([wide, , , x, y]) => (
        <Glow key={`${x} ${y}`} size={[wide, pitch * 0.94]} at={[x, y - pitch * 0.42, -d / 2 + 0.024]} turn={[0, 0, 0]} strength={0.85} />
      ))}
    </group>
  )
}

/** A tall bookcase. A press works its lights. */
export function LitShelf({ w, d, p, on }: PieceProps & { on: boolean }) {
  return <LitBays x={0} w={w} d={d} high={2.4} bays={Math.max(1, Math.round(w / 0.8))} p={p} lit={on} seed={1} />
}

/** A fluted timber panel with the TV on it, lit shelves to each side. A press turns it all on. */
export function MediaWall({ w, d, p, on }: PieceProps & { on: boolean }) {
  const high = 2.6
  const side = w * 0.24
  const middle = w - side * 2
  const face = -d / 2 + 0.1
  const ribs = Math.max(6, Math.round(middle / 0.09))
  const screen = Math.min(1.45, middle * 0.86)
  const tall = screen * 0.5625
  const [y, front] = [1.2, face + 0.075]
  return (
    <>
      {[-1, 1].map((s) => (
        <LitBays key={s} x={s * (w - side) / 2} w={side} d={d} high={high} bays={1} p={p} lit={on} seed={s + 2} />
      ))}
      <Box size={[middle, high, 0.08]} at={[0, high / 2, -d / 2 + 0.04]} material={p.wood} />
      <Boxes material={p.wood} all={spread(ribs, middle).map((x): Slab => [(middle / ribs) * 0.72, high - BASE, 0.02, x, (high + BASE) / 2, face - 0.01])} />
      {/* A low unit under the screen, its drawers with dark joints. */}
      <Box size={[middle, BASE - 0.16, d - 0.02]} at={[0, 0.14 + (BASE - 0.16) / 2, -0.01]} material={p.recess} />
      <Boxes
        material={p.wood}
        all={[
          [middle, 0.03, d, 0, BASE - 0.015, 0],
          ...spread(3, middle).map((x): Slab => [middle / 3 - 0.01, BASE - 0.19, 0.018, x, 0.145 + (BASE - 0.19) / 2, d / 2 - 0.012]),
        ]}
      />
      <Box size={[screen, tall, 0.035]} at={[0, y, front - 0.02]} material={p.recess} soft={0.008} />
      <Box size={[0.4, 0.3, 0.05]} at={[0, y, face + 0.02]} material={p.recess} cast={false} />
      {on && <Screen width={screen - 0.03} height={tall - 0.03} at={[0, y, front]} />}
      {/* Light down both edges of the panel. */}
      <Boxes material={on ? p.lit : p.linen} cast={false} all={[-1, 1].map((s): Slab => [0.012, high - BASE - 0.04, 0.012, s * (middle / 2 - 0.008), (high + BASE) / 2, face + 0.006])} />
    </>
  )
}

/** Drawers under a glass top with watches and belts in it. A press opens one. */
export function ClosetIsland({ w, d, p, on }: PieceProps & { on: boolean }) {
  const [kick, top] = [0.07, 0.9]
  const across = Math.max(1, Math.round(w / 0.6))
  const rows = 4
  const tray = top - 0.075
  const [cw, ch] = [(w - 0.02) / across, (tray - kick) / rows]
  const face = (x: number, row: number): Slab => [cw - 0.008, ch - 0.01, 0.018, x, kick + ch * (row + 0.5), d / 2 - 0.009]
  const columns = spread(across, w - 0.02)
  const all = columns.flatMap((x) => Array.from({ length: rows }, (_, row) => ({ x, row })))
  const moves = ({ x, row }: { x: number; row: number }) => x === columns[across - 1] && row === rows - 1
  const pull = (x: number, row: number): Slab => [cw * 0.36, 0.012, 0.014, x, kick + ch * (row + 0.5), d / 2 + 0.006 - 0.012]
  const out = columns[across - 1]
  const edge = kick + ch * (rows - 0.5)
  return (
    <>
      <Box size={[w - 0.08, kick, d - 0.1]} at={[0, kick / 2, 0]} material={p.recess} />
      <Box size={[w - 0.02, tray - kick, d - 0.03]} at={[0, (tray + kick) / 2, -0.012]} material={p.wood} />
      <Box size={[w - 0.03, tray - kick - 0.01, 0.004]} at={[0, (tray + kick) / 2, d / 2 - 0.024]} material={p.recess} cast={false} />
      <Boxes material={p.wood} all={all.filter((one) => !moves(one)).map(({ x, row }) => face(x, row))} />
      <Boxes material={p.iron} cast={false} all={all.filter((one) => !moves(one)).map(({ x, row }) => pull(x, row))} />
      <Sliding open={on} by={[0, 0, d * 0.5]}>
        <Boxes material={p.wood} all={[face(out, rows - 1)]} />
        <Boxes material={p.iron} cast={false} all={[pull(out, rows - 1)]} />
        <Boxes
          material={p.linen}
          all={[
            [cw - 0.05, 0.01, d * 0.6, out, edge - ch * 0.36, d * 0.17],
            ...[-1, 1].map((s): Slab => [0.012, ch * 0.7, d * 0.6, out + s * (cw / 2 - 0.03), edge - ch * 0.02, d * 0.17]),
          ]}
        />
        {spread(3, cw - 0.12).map((x, i) => (
          <Box key={x} size={[cw * 0.24, ch * 0.42, d * 0.42]} at={[out + x, edge - ch * 0.12, d * 0.2]} material={[p.accent, p.ceramic, p.fabric][i]} soft={0.02} />
        ))}
      </Sliding>
      {/* The tray: lined, with a rim round it and glass over. */}
      <Box size={[w - 0.04, 0.012, d - 0.04]} at={[0, tray + 0.006, 0]} material={p.linen} cast={false} />
      <Boxes
        material={p.wood}
        all={[
          ...[-1, 1].map((s): Slab => [w, top - tray, 0.05, 0, (top + tray) / 2, s * (d / 2 - 0.025)]),
          ...[-1, 1].map((s): Slab => [0.05, top - tray, d - 0.1, s * (w / 2 - 0.025), (top + tray) / 2, 0]),
          [0.02, top - tray - 0.02, d - 0.1, 0, (top + tray) / 2 - 0.01, 0],
        ]}
      />
      {spread(4, w * 0.4).map((x) => (
        <Rod key={x} at={[x - w * 0.24, tray + 0.034, 0]} r={0.022} h={d * 0.34} turn={[Math.PI / 2, 0, 0]} material={p.recess} cast={false} />
      ))}
      {spread(3, w * 0.36).map((x, i) => (
        <Rod key={x} at={[x + w * 0.24, tray + 0.03, 0]} r={0.038} h={0.035} material={[p.bark, p.recess, p.accent][i]} cast={false} />
      ))}
      <Box size={[w - 0.09, 0.008, d - 0.09]} at={[0, top - 0.006, 0]} material={p.glass} cast={false} />
    </>
  )
}

/** A padded seat for the foot of a bed. */
export function Bench({ w, d, p }: PieceProps) {
  return (
    <>
      <Legs w={w - 0.16} d={d - 0.08} h={0.27} thick={0.035} material={p.wood} />
      <Box size={[w - 0.05, 0.05, d - 0.04]} at={[0, 0.27, 0]} material={p.wood} soft={0.008} />
      <Box size={[w, 0.16, d]} at={[0, 0.375, 0]} material={p.fabric} soft={0.055} />
      <Box size={[w * 0.24, 0.02, d + 0.004]} at={[w * 0.24, 0.45, 0]} material={p.accent} soft={0.008} />
    </>
  )
}

/** Glass globes on cords from the ceiling, over whatever stands below. */
export function Pendant({ w, d, p, on }: PieceProps & { on: boolean }) {
  const r = Math.min(0.13, d * 0.45)
  const all = spread(lampsAlong(w), w).map((x, i) => ({ x, y: 1.66 + r + (i % 2) * 0.12 }))
  return (
    <>
      <Box size={[Math.max(0.12, w - r * 2 + 0.1), 0.025, 0.07]} at={[0, WALL_HEIGHT - 0.0125, 0]} material={p.brass} soft={0.006} />
      {all.map(({ x, y }) => (
        <group key={x} position={[x, y, 0]}>
          <Rod at={[0, (WALL_HEIGHT - y + r) / 2, 0]} r={0.004} h={WALL_HEIGHT - y - r} material={p.iron} cast={false} />
          <Rod at={[0, r + 0.015, 0]} r={[0.018, 0.03]} h={0.06} material={p.brass} />
          <Rod at={[0, r * 0.55, 0]} r={0.014} h={r * 0.7} material={p.brass} cast={false} />
          <mesh material={on ? p.lit : p.shade}>
            <sphereGeometry args={[r * 0.36, 20, 14]} />
          </mesh>
          <mesh material={p.glass}>
            <sphereGeometry args={[r, 32, 22]} />
          </mesh>
        </group>
      ))}
    </>
  )
}

/** A slim table against the wall, a round lit mirror on it and a stool in front. */
export function DressingTable({ w, d, p }: PieceProps) {
  const top = Math.min(0.46, d * 0.54)
  const at = -d / 2 + top / 2
  const glass = Math.min(0.31, w * 0.3)
  const seat = Math.min(0.2, (d - top) / 2 + 0.03)
  const y = 0.79 + glass
  return (
    <>
      <group position={[0, 0, at]}>
        <Legs w={w - 0.06} d={top - 0.06} h={0.6} thick={0.035} material={p.wood} />
        <Box size={[w - 0.02, 0.13, top - 0.03]} at={[0, 0.665, -0.008]} material={p.wood} />
        <Box size={[w - 0.04, 0.12, 0.004]} at={[0, 0.665, top / 2 - 0.022]} material={p.recess} cast={false} />
        <Boxes material={p.wood} all={spread(2, w - 0.02).map((x): Slab => [(w - 0.02) / 2 - 0.008, 0.112, 0.016, x, 0.665, top / 2 - 0.012])} />
        <Boxes material={p.brass} cast={false} all={spread(2, w - 0.02).map((x): Slab => [0.12, 0.01, 0.012, x, 0.69, top / 2])} />
        <Box size={[w, 0.03, top]} at={[0, 0.745, 0]} material={p.stone} soft={0.006} />
        {/* Mirror: a lit ring behind, the glass in front. */}
        <Rod at={[0, y, -top / 2 + 0.03]} r={glass} h={0.012} turn={[Math.PI / 2, 0, 0]} material={p.shade} />
        <Rod at={[0, y, -top / 2 + 0.042]} r={glass - 0.02} h={0.012} turn={[Math.PI / 2, 0, 0]} material={p.mirror} cast={false} />
        <Box size={[0.2, 0.03, 0.09]} at={[0, 0.775, -top / 2 + 0.05]} material={p.brass} soft={0.008} />
        {[p.brass, p.ceramic, p.accent].map((material, i) => (
          <Rod key={i} at={[w * 0.32 + (i - 1) * 0.07, 0.76 + (0.12 - i * 0.025) / 2, -0.06 + (i % 2) * 0.05]} r={0.024 + i * 0.003} h={0.12 - i * 0.025} material={material} />
        ))}
        <Box size={[0.18, 0.05, 0.12]} at={[-w * 0.33, 0.785, -0.04]} material={p.accent} soft={0.01} />
      </group>
      <group position={[0, 0, d / 2 - seat]}>
        <Turned material={p.brass} side={[[0, 0], [seat * 0.86, 0], [seat * 0.86, 0.05], [0, 0.05]]} />
        <Turned material={p.fabric} side={[[0, 0.05], [seat * 0.94, 0.05], [seat, 0.09], [seat, 0.36], [seat * 0.96, 0.41], [seat * 0.8, 0.435], [0, 0.44]]} />
      </group>
    </>
  )
}

/** A tub standing free, filled from a tap on the floor behind it. */
export function OvalTub({ w, d, p }: PieceProps) {
  const [hw, hd] = [w / 2, d * 0.45]
  const at = (y: number, inset: number, square = 2.3): Ring => ({ y, w: hw - inset * 1.6, front: hd - inset, back: hd - inset, square })
  const [rim, level] = [0.6, 0.45]
  return (
    <>
      <group position={[0, 0, d * 0.05]}>
        <Loft
          material={p.ceramic}
          rings={[
            at(0, 0.13),
            at(0.015, 0.12),
            at(0.1, 0.105),
            at(0.25, 0.075),
            at(0.42, 0.035),
            at(rim - 0.05, 0.006),
            at(rim - 0.012, 0),
            at(rim, 0.006),
            at(rim, 0.016),
            at(rim - 0.012, 0.024),
            at(level, 0.052),
            at(0.28, 0.1),
            at(0.17, 0.16),
            at(0.14, 0.23),
          ]}
        />
        <Loft material={p.bath} cast={false} rings={[at(level, 0.051)]} />
      </group>
      <Tap at={[w * 0.38, 0, -d / 2 + 0.04]} h={0.98} reach={0.27} p={p} />
    </>
  )
}

/** On castors, its back to -d/2 like any chair. */
export function OfficeChair({ w, d, p }: PieceProps) {
  const r = Math.min(w, d) / 2
  const [sw, sd] = [w * 0.74, d * 0.7]
  const seat = 0.47
  return (
    <>
      {Array.from({ length: 5 }, (_, i) => (
        <group key={i} rotation={[0, (i / 5) * Math.PI * 2, 0]}>
          <Box size={[r - 0.05, 0.028, 0.045]} at={[(r - 0.05) / 2, 0.085, 0]} turn={[0, 0, -0.06]} material={p.chrome} soft={0.01} />
          <Rod at={[r - 0.045, 0.03, 0]} r={0.03} h={0.045} turn={[Math.PI / 2, 0, 0]} material={p.recess} />
        </group>
      ))}
      <Rod at={[0, 0.12, 0]} r={0.034} h={0.1} material={p.recess} />
      <Rod at={[0, 0.27, 0]} r={0.02} h={0.24} material={p.chrome} />
      <Box size={[0.2, 0.05, 0.24]} at={[0, seat - 0.065, 0]} material={p.recess} soft={0.015} />
      <Box size={[sw, 0.09, sd]} at={[0, seat, d * 0.04]} material={p.accent} soft={0.04} />
      {/* The back leans away, on a bar up from under the seat. */}
      <Box size={[0.06, 0.34, 0.02]} at={[0, seat + 0.09, -d * 0.36]} turn={[-0.1, 0, 0]} material={p.chrome} soft={0.006} />
      <Box size={[sw * 0.94, 0.52, 0.075]} at={[0, seat + 0.36, -d * 0.36]} turn={[-0.13, 0, 0]} material={p.accent} soft={0.035} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[0.022, 0.2, 0.035]} at={[s * (sw / 2 + 0.018), seat + 0.1, 0]} material={p.chrome} soft={0.006} />
          <Box size={[0.05, 0.028, 0.25]} at={[s * (sw / 2 + 0.018), seat + 0.21, d * 0.02]} material={p.recess} soft={0.012} />
        </group>
      ))}
    </>
  )
}
