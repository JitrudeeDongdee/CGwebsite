import type * as THREE from 'three'
import type { DrawFixture } from '../drawing/types'
import type { SurfacePattern } from '../drawing/materials'
import { LEVEL_HEIGHT, PARAPET_HEIGHT, WALL_HEIGHT } from '../drawing/building3d'
import { useShared, useSolid } from './Surfaces'
import { Downlights, type Downlight } from './Downlights'

/** What the house is finished in, for the parts of it that are balcony. */
export interface ShellLook {
  color: string
  pattern: SurfacePattern
  /** Lining under a framed balcony's roof. */
  soffit: string
  /** Off for the cutaway, which looks down past the frame's lid. */
  roofed: boolean
  night: boolean
  /** Framed balconies the roof behind runs out over. */
  capped?: readonly string[]
}

const SLAB = 0.35
const SIDE = 0.25
const RAIL = 1
/** Underside of a framed balcony's lid, above its floor. */
const HEAD = WALL_HEIGHT - 0.15

function Slab({
  size,
  at,
  material,
}: {
  size: [number, number, number]
  at: [number, number, number]
  material: THREE.Material
}) {
  return (
    <mesh position={at} material={material} castShadow receiveShadow>
      <boxGeometry args={size} />
    </mesh>
  )
}

/**
 * A balcony: slab and glass guard, open on its back (-depth), which goes
 * against the house. `framed` wraps it in a deep surround running up past the
 * roof, as on a box-fronted modern house.
 */
export function Balcony({
  fixture,
  framed,
  covered,
  look,
}: {
  fixture: DrawFixture
  framed: boolean
  /** There is a storey above, so the frame stops at its floor. */
  covered: boolean
  look: ShellLook
}) {
  const { width: w, depth: d } = fixture
  const shell = useShared(look.pattern, look.color)
  const lining = useShared('woodLap', look.soffit)
  const steel = useSolid({ color: '#2E3134', roughness: 0.5, metalness: 0.4 })
  const glass = useSolid(
    { color: '#CFE3EC', roughness: 0.05, metalness: 0 },
    { transparent: true, opacity: 0.28, envMapIntensity: 1.6 },
  )

  const inset = framed ? SIDE : 0.05
  const clear = w - inset * 2
  const front = d / 2 - 0.08
  /** A row of lamps across, washing the wall behind. */
  const row = (y: number): Downlight[] => {
    const count = Math.max(2, Math.round(clear / 1.4))
    return Array.from({ length: count }, (_, i) => {
      const x = -clear / 2 + (clear * (i + 0.5)) / count
      return { x, y, z: 0, wall: { x, z: -d / 2 + 0.03, turn: 0 } }
    })
  }
  const top = covered
    ? LEVEL_HEIGHT - 0.03
    : look.capped?.includes(fixture.id)
      ? WALL_HEIGHT
      : WALL_HEIGHT + PARAPET_HEIGHT - 0.03

  return (
    <>
      <Slab size={[w, SLAB, d]} at={[0, -SLAB / 2, 0]} material={shell} />
      {/* Dark edge where the glass is let in, timber and lamps underneath. */}
      <Slab size={[w + 0.02, 0.05, d + 0.02]} at={[0, -0.04, 0]} material={steel} />
      <Slab size={[w - 0.1, 0.02, d - 0.06]} at={[0, -SLAB - 0.01, 0.01]} material={lining} />
      <Downlights lamps={row(-SLAB - 0.03)} lit={look.night} />

      <Slab size={[clear, RAIL, 0.02]} at={[0, RAIL / 2, front]} material={glass} />
      <Slab size={[clear, 0.03, 0.04]} at={[0, RAIL, front]} material={steel} />
      {!framed &&
        [-1, 1].map((side) => (
          <group key={side} position={[side * (w / 2 - 0.05), 0, 0]}>
            <Slab size={[0.02, RAIL, d - 0.1]} at={[0, RAIL / 2, 0]} material={glass} />
            <Slab size={[0.04, 0.03, d - 0.1]} at={[0, RAIL, 0]} material={steel} />
          </group>
        ))}

      {framed && (
        <>
          {[-1, 1].map((side) => (
            <Slab
              key={side}
              size={[SIDE, look.roofed ? HEAD : RAIL, d]}
              at={[side * (w / 2 - SIDE / 2), (look.roofed ? HEAD : RAIL) / 2, 0]}
              material={shell}
            />
          ))}
          {look.roofed && (
            <>
              <Slab size={[w, top - HEAD, d]} at={[0, (top + HEAD) / 2, 0]} material={shell} />
              <Slab size={[clear, 0.03, d - 0.05]} at={[0, HEAD - 0.015, 0]} material={lining} />
              <Downlights lamps={row(HEAD - 0.04)} lit={look.night} />
            </>
          )}
        </>
      )}
    </>
  )
}
