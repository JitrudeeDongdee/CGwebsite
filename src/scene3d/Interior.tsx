import type * as THREE from 'three'
import { Box, Legs } from './Garden'
import type { Palette } from './Furniture'

/**
 * What the owner's furnished floor plan has indoors, over the plain pieces in
 * Furniture.tsx. Same rules: built to the fixture's own width and depth, back
 * at -d/2.
 */
interface PieceProps {
  w: number
  d: number
  p: Palette
}

export function Bed({ w, d, p, pillows }: PieceProps & { pillows: 1 | 2 }) {
  const back = -d / 2
  const pillowW = pillows === 2 ? w * 0.42 : w * 0.7
  return (
    <>
      <Box size={[w, 0.2, d - 0.08]} at={[0, 0.18, 0.04]} material={p.wood} soft={0.02} />
      <Box size={[w, 0.95, 0.1]} at={[0, 0.5, back + 0.05]} material={p.fabric} soft={0.04} />
      <Box size={[w - 0.06, 0.24, d - 0.16]} at={[0, 0.4, 0.05]} material={p.linen} soft={0.07} />
      {(pillows === 2 ? [-1, 1] : [0]).map((side) => (
        <Box
          key={side}
          size={[pillowW, 0.13, 0.42]}
          at={[side * w * 0.235, 0.58, back + 0.34]}
          turn={[0.22, 0, 0]}
          material={p.ceramic}
          soft={0.06}
        />
      ))}
      {/* The cover turned down short of the pillows, and a throw at the foot. */}
      <Box size={[w + 0.02, 0.2, d * 0.62]} at={[0, 0.45, d * 0.19]} material={p.fabric} soft={0.05} />
      <Box size={[w + 0.05, 0.21, d * 0.2]} at={[0, 0.455, d * 0.26]} material={p.accent} soft={0.03} />
    </>
  )
}

/** Seat, back and cushions of one straight run, facing +z from `z`. */
function Run({ x, z, w, seat, p, cushions }: { x: number; z: number; w: number; seat: number; p: Palette; cushions: number }) {
  const each = w / cushions
  return (
    <>
      <Box size={[w, 0.26, seat]} at={[x, 0.21, z + seat / 2]} material={p.fabric} soft={0.04} />
      <Box size={[w, 0.6, 0.2]} at={[x, 0.42, z + 0.1]} material={p.fabric} soft={0.06} />
      {Array.from({ length: cushions }, (_, i) => {
        const at = x - w / 2 + each * (i + 0.5)
        return (
          <group key={i}>
            <Box size={[each - 0.02, 0.16, seat - 0.2]} at={[at, 0.4, z + 0.2 + (seat - 0.2) / 2]} material={p.linen} soft={0.05} />
            <Box size={[each - 0.05, 0.38, 0.16]} at={[at, 0.62, z + 0.27]} turn={[-0.18, 0, 0]} material={p.linen} soft={0.06} />
          </group>
        )
      })}
    </>
  )
}

export function Sofa({ w, d, p }: PieceProps) {
  const arm = 0.18
  return (
    <>
      <Run x={0} z={-d / 2} w={w - arm * 2} seat={d} p={p} cushions={Math.max(1, Math.round((w - arm * 2) / 0.8))} />
      {[-1, 1].map((side) => (
        <Box key={side} size={[arm, 0.54, d]} at={[side * (w / 2 - arm / 2), 0.31, 0]} material={p.fabric} soft={0.05} />
      ))}
      <Box size={[0.4, 0.36, 0.13]} at={[-w / 2 + arm + 0.26, 0.66, -d / 2 + 0.42]} turn={[-0.3, 0.25, 0]} material={p.accent} soft={0.06} />
    </>
  )
}

/** Main run along the back, chaise down the left. */
export function SofaL({ w, d, p }: PieceProps) {
  const arm = 0.18
  const seat = Math.min(0.95, d)
  const chaise = Math.min(0.95, w * 0.4)
  return (
    <>
      <Run x={(chaise - arm) / 2} z={-d / 2} w={w - chaise - arm} seat={seat} p={p} cushions={Math.max(1, Math.round((w - chaise - arm) / 0.8))} />
      <Box size={[arm, 0.54, seat]} at={[w / 2 - arm / 2, 0.31, -d / 2 + seat / 2]} material={p.fabric} soft={0.05} />
      <Run x={-w / 2 + chaise / 2} z={-d / 2} w={chaise} seat={d} p={p} cushions={1} />
      <Box size={[0.42, 0.38, 0.13]} at={[w / 2 - arm - 0.28, 0.66, -d / 2 + 0.42]} turn={[-0.3, -0.25, 0]} material={p.accent} soft={0.06} />
      <Box size={[0.42, 0.38, 0.13]} at={[-w / 2 + 0.36, 0.66, -d / 2 + 0.42]} turn={[-0.3, 0.2, 0]} material={p.wood} soft={0.06} />
    </>
  )
}

export function Armchair({ w, d, p }: PieceProps) {
  const arm = w * 0.17
  return (
    <>
      <Legs w={w - 0.12} d={d - 0.12} h={0.14} thick={0.035} material={p.wood} />
      <Box size={[w, 0.18, d]} at={[0, 0.22, 0]} material={p.fabric} soft={0.05} />
      <Box size={[w, 0.6, 0.18]} at={[0, 0.52, -d / 2 + 0.09]} material={p.fabric} soft={0.07} />
      {[-1, 1].map((side) => (
        <Box key={side} size={[arm, 0.4, d]} at={[side * (w / 2 - arm / 2), 0.38, 0]} material={p.fabric} soft={0.06} />
      ))}
      <Box size={[w - arm * 2 - 0.01, 0.16, d - 0.2]} at={[0, 0.38, 0.09]} material={p.linen} soft={0.06} />
    </>
  )
}

/** A bedside table with its lamp. */
export function Nightstand({ w, d, p }: PieceProps) {
  return (
    <>
      <Box size={[w, 0.4, d]} at={[0, 0.3, 0]} material={p.wood} soft={0.01} />
      <Legs w={w - 0.06} d={d - 0.06} h={0.1} thick={0.03} material={p.wood} />
      <Box size={[w - 0.05, 0.008, 0.01]} at={[0, 0.3, d / 2 + 0.002]} material={p.recess} cast={false} />
      <mesh position={[0, 0.58, 0]} material={p.ceramic} castShadow>
        <cylinderGeometry args={[0.035, 0.05, 0.16, 14]} />
      </mesh>
      <mesh position={[0, 0.74, 0]} material={p.shade} castShadow>
        <cylinderGeometry args={[0.08, 0.12, 0.17, 18]} />
      </mesh>
    </>
  )
}

/** A kitchen run with nothing on the wall, so it can stand under a window. */
export function Counter({ w, d, p }: PieceProps) {
  const doors = Math.max(1, Math.round(w / 0.6))
  const basin = Math.min(0.56, w * 0.5)
  return (
    <>
      <Box size={[w, 0.76, d - 0.02]} at={[0, 0.48, -0.01]} material={p.linen} />
      <Box size={[w, 0.1, d - 0.08]} at={[0, 0.05, -0.04]} material={p.recess} />
      <Box size={[w, 0.04, d + 0.02]} at={[0, 0.88, 0.01]} material={p.ceramic} />
      {Array.from({ length: doors }, (_, i) => (
        <Box key={i} size={[(w / doors) * 0.5, 0.02, 0.025]} at={[-w / 2 + (w / doors) * (i + 0.5), 0.78, d / 2 + 0.01]} material={p.metal} cast={false} />
      ))}
      <Box size={[basin, 0.012, d * 0.6]} at={[0, 0.902, 0.03]} material={p.recess} cast={false} />
      <Box size={[0.03, 0.26, 0.03]} at={[0, 1.03, -d / 2 + 0.07]} material={p.metal} />
      <Box size={[0.025, 0.025, 0.18]} at={[0, 1.15, -d / 2 + 0.15]} material={p.metal} />
    </>
  )
}

/** Basin on a cabinet, with the mirror over it. */
export function Vanity({ w, d, p }: PieceProps) {
  return (
    <>
      <Box size={[w, 0.5, d - 0.02]} at={[0, 0.55, -0.01]} material={p.wood} soft={0.01} />
      <Box size={[w - 0.04, 0.008, 0.01]} at={[0, 0.56, d / 2 - 0.018]} material={p.recess} cast={false} />
      <Box size={[w, 0.035, d]} at={[0, 0.82, 0]} material={p.ceramic} />
      <Box size={[Math.min(0.5, w * 0.6), 0.11, d * 0.66]} at={[0, 0.89, 0.03]} material={p.ceramic} soft={0.04} />
      <Box size={[Math.min(0.42, w * 0.5), 0.008, d * 0.5]} at={[0, 0.947, 0.03]} material={p.recess} cast={false} />
      <Box size={[0.03, 0.24, 0.03]} at={[0, 0.96, -d / 2 + 0.06]} material={p.metal} />
      <Box size={[w * 0.86, 0.85, 0.02]} at={[0, 1.6, -d / 2 + 0.015]} material={p.mirror} />
    </>
  )
}

export function Bathtub({ w, d, p }: PieceProps) {
  const rim = 0.07
  return (
    <>
      <Box size={[w, 0.12, d]} at={[0, 0.06, 0]} material={p.ceramic} soft={0.04} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Box size={[w, 0.54, rim]} at={[0, 0.29, side * (d / 2 - rim / 2)]} material={p.ceramic} soft={0.03} />
          <Box size={[rim, 0.54, d]} at={[side * (w / 2 - rim / 2), 0.29, 0]} material={p.ceramic} soft={0.03} />
        </group>
      ))}
      <Box size={[w - rim * 2, 0.02, d - rim * 2]} at={[0, 0.42, 0]} material={p.water} cast={false} />
      <Box size={[0.03, 0.2, 0.03]} at={[w / 2 - 0.12, 0.64, -d / 2 + 0.05]} material={p.metal} />
      <Box size={[0.03, 0.03, 0.18]} at={[w / 2 - 0.12, 0.73, -d / 2 + 0.13]} material={p.metal} />
    </>
  )
}

/** Desk and its chair as one piece: the back 55 cm is the top. */
export function Desk({ w, d, p }: PieceProps) {
  const top = Math.min(0.55, d * 0.6)
  const at = -d / 2 + top / 2
  const chair = d / 2 - 0.27
  return (
    <>
      <Box size={[w, 0.04, top]} at={[0, 0.74, at]} material={p.wood} />
      <group position={[0, 0, at]}>
        <Legs w={w - 0.08} d={top - 0.08} h={0.72} thick={0.04} material={p.recess} />
      </group>
      <Box size={[0.36, 0.015, 0.24]} at={[0, 0.768, at + 0.04]} material={p.metal} cast={false} />
      <Box size={[0.36, 0.23, 0.012]} at={[0, 0.88, at - 0.1]} turn={[-0.2, 0, 0]} material={p.recess} />
      <mesh position={[w / 2 - 0.16, 0.9, at - 0.08]} material={p.shade} castShadow>
        <cylinderGeometry args={[0.06, 0.1, 0.14, 16]} />
      </mesh>
      <Box size={[0.02, 0.1, 0.02]} at={[w / 2 - 0.16, 0.8, at - 0.08]} material={p.recess} />
      <group position={[0, 0, chair]}>
        <Legs w={0.4} d={0.4} h={0.42} thick={0.03} material={p.recess} />
        <Box size={[0.46, 0.07, 0.44]} at={[0, 0.45, 0]} material={p.accent} soft={0.03} />
        <Box size={[0.44, 0.42, 0.05]} at={[0, 0.72, 0.21]} turn={[0.1, 0, 0]} material={p.accent} soft={0.025} />
      </group>
    </>
  )
}

const SHELVES = [0.08, 0.5, 0.92, 1.34, 1.76]

/** Open shelving with things on it: books in a room, boxes in a store. */
export function Shelf({ w, d, p }: PieceProps) {
  const each = 0.3
  const slots = Math.max(2, Math.floor((w - 0.08) / each))
  const kinds: THREE.Material[] = [p.linen, p.accent, p.fabric, p.wood, p.recess]
  return (
    <>
      {[-1, 1].map((side) => (
        <Box key={side} size={[0.03, 1.8, d]} at={[side * (w / 2 - 0.015), 0.9, 0]} material={p.wood} />
      ))}
      {SHELVES.map((y) => (
        <Box key={y} size={[w, 0.03, d]} at={[0, y, 0]} material={p.wood} />
      ))}
      {SHELVES.slice(0, -1).flatMap((y, row) =>
        Array.from({ length: slots }, (_, i) => {
          const pick = (row * 7 + i * 5) % 11
          if (pick > 8) return null
          const h = 0.18 + (pick % 4) * 0.045
          return (
            <Box
              key={`${row}${i}`}
              size={[each * (0.6 + (pick % 3) * 0.13), h, d * 0.7]}
              at={[(i - (slots - 1) / 2) * ((w - 0.1) / slots), y + 0.015 + h / 2, 0]}
              material={kinds[pick % kinds.length]}
            />
          )
        }),
      )}
    </>
  )
}

/** Hanging clothes with no doors or top, so they show from above as well. */
export function Closet({ w, d, p }: PieceProps) {
  const hung = Math.max(4, Math.round(w / 0.09))
  const kinds: THREE.Material[] = [p.linen, p.accent, p.fabric, p.recess, p.ceramic, p.wood]
  return (
    <>
      <Box size={[w, 2.1, 0.025]} at={[0, 1.05, -d / 2 + 0.0125]} material={p.wood} />
      {[-1, 1].map((side) => (
        <Box key={side} size={[0.03, 2.1, d]} at={[side * (w / 2 - 0.015), 1.05, 0]} material={p.wood} />
      ))}
      {[0.12, 0.42].map((y) => (
        <Box key={y} size={[w, 0.025, d]} at={[0, y, 0]} material={p.wood} />
      ))}
      <Box size={[w - 0.06, 0.025, 0.025]} at={[0, 1.76, 0]} material={p.metal} />
      {Array.from({ length: hung }, (_, i) => {
        const long = 0.75 + ((i * 7) % 5) * 0.09
        return (
          <Box
            key={i}
            size={[0.045, long, d * 0.72]}
            at={[(i - (hung - 1) / 2) * ((w - 0.14) / hung), 1.74 - long / 2, 0]}
            material={kinds[(i * 5) % kinds.length]}
            soft={0.015}
          />
        )
      })}
      {[-1, 0, 1].map((slot) => (
        <Box key={slot} size={[w * 0.24, 0.13, d * 0.55]} at={[slot * w * 0.3, 0.2, 0]} material={kinds[slot + 2]} soft={0.02} />
      ))}
    </>
  )
}
