import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { DrawFixture } from '../drawing/types'
import type { SurfacePattern } from '../drawing/materials'
import { LEVEL_HEIGHT, PARAPET_HEIGHT, WALL_HEIGHT } from '../drawing/building3d'
import { porchRails, spread, verandaPosts } from '../drawing/fixtures'
import { TRIM_SURFACE } from '../drawing/materials'
import { scaleUv, usePlaneGeometry, useShared, useSolid } from './Surfaces'
import { tilesAcross } from './textures'
import { Downlights, type Downlight } from './Downlights'

/** What the house is finished in, for the parts of it that are balcony. */
export interface ShellLook {
  /** The top storey is inside the roof and has a rail of its own. */
  loft?: boolean
  color: string
  pattern: SurfacePattern
  /** Lining under a framed balcony's roof. */
  soffit: string
  /** Off for the cutaway, which looks down past the frame's lid. */
  roofed: boolean
  night: boolean
  /** Framed balconies the roof behind runs out over. */
  capped?: readonly string[]
  /** The house stands clear of the ground, with proper steps off its veranda. */
  raised?: boolean
  /** The house's roof, for a lean-to in the same. */
  roofing?: { pattern: SurfacePattern; color: string }
  /** Which way the ridge of a plain gable runs, and its rise per metre. */
  gable?: { along: 'x' | 'z'; slope: number }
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
function Balcony({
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

/** Pale timber, as on slatted rails, decks and posts outdoors. */
const TIMBER = '#C39A6B'

/** A balcony railed with timber slats. Its slab is thin enough to lie on a flat roof. */
function TimberBalcony({ fixture, look }: { fixture: DrawFixture; look: ShellLook }) {
  const { width: w, depth: d } = fixture
  const shell = useShared(look.pattern, look.color)
  const deck = useShared('woodLap', look.soffit)
  const slat = useSolid({ color: TIMBER, roughness: 0.7, metalness: 0 })
  const steel = useSolid({ color: '#8F8A82', roughness: 0.5, metalness: 0.4 })
  const slats = 6
  const pitch = 0.18
  const run = (length: number, key: string, at: [number, number, number], turn: number) => (
    <group key={key} position={at} rotation={[0, turn, 0]}>
      {Array.from({ length: slats }, (_, i) => (
        <Slab key={i} size={[length, 0.145, 0.025]} at={[0, 0.12 + i * pitch, 0]} material={slat} />
      ))}
      <Slab size={[length, 0.035, 0.09]} at={[0, 0.12 + slats * pitch - 0.08, 0]} material={slat} />
      {spread(Math.max(2, Math.round(length / 1.2)), length).map((x) => (
        <Slab key={x} size={[0.05, slats * pitch, 0.04]} at={[x, (slats * pitch) / 2, -0.035]} material={steel} />
      ))}
    </group>
  )
  return (
    <>
      <Slab size={[w, 0.2, d]} at={[0, -0.1, 0]} material={shell} />
      <Slab size={[w - 0.1, 0.03, d - 0.06]} at={[0, 0.01, 0]} material={deck} />
      {run(w, 'front', [0, 0, d / 2 - 0.02], 0)}
      {run(d - 0.04, 'left', [-w / 2 + 0.02, 0, 0], -Math.PI / 2)}
      {run(d - 0.04, 'right', [w / 2 - 0.02, 0, 0], Math.PI / 2)}
    </>
  )
}

/** A balcony with thin black railings: posts, a rail along the top and three below. */
function RailedBalcony({ fixture, look }: { fixture: DrawFixture; look: ShellLook }) {
  const { width: w, depth: d } = fixture
  const shell = useShared(look.pattern, look.color)
  const lining = useShared('woodLap', look.soffit)
  const floor = useShared('paving', '#D5D2CB')
  const steel = useSolid({ color: '#26282B', roughness: 0.5, metalness: 0.4 })
  const run = (length: number, key: string, at: [number, number, number], turn: number) => (
    <group key={key} position={at} rotation={[0, turn, 0]}>
      <Slab size={[length, 0.05, 0.06]} at={[0, RAIL, 0]} material={steel} />
      {[0.12, 0.42, 0.72].map((y) => (
        <Slab key={y} size={[length, 0.025, 0.025]} at={[0, y, 0]} material={steel} />
      ))}
      {spread(Math.max(2, Math.round(length / 1.1)), length).map((x) => (
        <Slab key={x} size={[0.04, RAIL, 0.04]} at={[x, RAIL / 2, 0]} material={steel} />
      ))}
      {[-1, 1].map((side) => (
        <Slab key={side} size={[0.05, RAIL, 0.05]} at={[side * (length / 2 - 0.025), RAIL / 2, 0]} material={steel} />
      ))}
    </group>
  )
  return (
    <>
      <Slab size={[w, SLAB, d]} at={[0, -SLAB / 2, 0]} material={shell} />
      <Slab size={[w - 0.1, 0.02, d - 0.06]} at={[0, 0.005, 0]} material={floor} />
      <Slab size={[w - 0.1, 0.02, d - 0.06]} at={[0, -SLAB - 0.01, 0.01]} material={lining} />
      <Downlights
        lamps={spread(Math.max(2, Math.round(w / 1.6)), w).map((x) => ({ x, y: -SLAB - 0.03, z: 0, wall: { x, z: -d / 2 + 0.03, turn: 0 } }))}
        lit={look.night}
      />
      {run(w - 0.1, 'front', [0, 0, d / 2 - 0.08], 0)}
      {run(d - 0.1, 'left', [-w / 2 + 0.05, 0, 0], -Math.PI / 2)}
      {run(d - 0.1, 'right', [w / 2 - 0.05, 0, 0], Math.PI / 2)}
    </>
  )
}

/** A flat slab out over the ground floor, edged along the top in timber. */
function Canopy({ fixture, look }: { fixture: DrawFixture; look: ShellLook }) {
  const { width: w, depth: d } = fixture
  const shell = useShared(look.pattern, look.color)
  const timber = useSolid({ color: TIMBER, roughness: 0.7, metalness: 0 })
  const thick = 0.5
  const under = LEVEL_HEIGHT - thick
  const lamps = spread(Math.max(1, Math.round(w / 2.4)), w).map((x) => ({
    x,
    y: under - 0.01,
    z: 0,
    wall: { x, z: -d / 2 + 0.03, turn: 0 },
  }))
  return (
    <>
      <Slab size={[w, thick, d]} at={[0, under + thick / 2, 0]} material={shell} />
      <Slab size={[w + 0.04, 0.13, d + 0.04]} at={[0, LEVEL_HEIGHT - 0.07, 0]} material={timber} />
      <Downlights lamps={lamps} lit={look.night} />
    </>
  )
}

/** A timber deck with a lean-to roof on posts. */
function Veranda({ fixture, look }: { fixture: DrawFixture; look: ShellLook }) {
  const { width: w, depth: d } = fixture
  const deck = useShared('woodLap', '#A9744A')
  const lining = useShared('woodLap', look.soffit)
  const post = useSolid({ color: TIMBER, roughness: 0.7, metalness: 0 })
  const trim = useSolid(TRIM_SURFACE)
  const { pattern, color } = look.roofing ?? { pattern: 'roofTile' as const, color: '#4A5055' }
  const tiles = useShared(pattern, color)
  // Against the wall just under the storey above, down to over the posts.
  const [high, low] = [2.86, 2.3]
  const out = d + 0.35
  const slope = Math.atan2(high - low, out)
  const long = Math.hypot(out, high - low)
  const over = w + 0.5
  const roof = usePlaneGeometry(over, long, pattern)
  const posts = verandaPosts(w)
  const beam = low + (0.35 + 0.1) * Math.tan(slope) - 0.2
  return (
    <>
      <Slab size={[w, 0.13, d]} at={[0, -0.035, 0]} material={deck} />
      {!look.raised && <Slab size={[w * 0.4, 0.07, 0.35]} at={[w * 0.25, -0.05, d / 2 + 0.17]} material={deck} />}
      {look.raised && <Slab size={[w + 0.04, 0.16, d + 0.02]} at={[0, -0.1, 0]} material={trim} />}
      {Array.from({ length: posts }, (_, i) => (
        <Slab
          key={i}
          size={[0.12, beam, 0.12]}
          at={[-w / 2 + 0.06 + ((w - 0.12) * i) / (posts - 1), beam / 2, d / 2 - 0.1]}
          material={post}
        />
      ))}
      <Slab size={[w, 0.18, 0.12]} at={[0, beam, d / 2 - 0.1]} material={post} />
      {look.roofed && (
        <group position={[0, (high + low) / 2, -d / 2 + out / 2]} rotation={[0, Math.PI, 0]}>
          <mesh geometry={roof} material={tiles} rotation={[-Math.PI / 2 - slope, 0, 0]} position={[0, 0.005, 0]} castShadow receiveShadow />
          <group rotation={[-slope, 0, 0]}>
            <Slab size={[over, 0.12, long]} at={[0, -0.065, 0]} material={trim} />
            <Slab size={[over - 0.08, 0.02, long - 0.08]} at={[0, -0.13, 0]} material={lining} />
          </group>
        </group>
      )}
    </>
  )
}

/** A sheet of ribbed metal, from `high` at the back of its run down to `low` at the front. */
function RibbedSheet({ across, run, high, low, color }: { across: number; run: number; high: number; low: number; color: string }) {
  const metal = useShared('roofMetal', color, THREE.DoubleSide)
  const ribs = useSolid({ color, roughness: 0.45, metalness: 0.3 })
  const slope = Math.atan2(high - low, run)
  const long = Math.hypot(run, high - low)
  const sheet = usePlaneGeometry(across, long, 'roofMetal')
  return (
    <>
      <mesh
        geometry={sheet}
        material={metal}
        position={[0, (high + low) / 2 + 0.05, run / 2]}
        rotation={[-Math.PI / 2 + slope, 0, 0]}
        castShadow
        receiveShadow
      />
      {/* The ribs, which show over the board in front. */}
      <group position={[0, (high + low) / 2 + 0.055, run / 2]} rotation={[slope, 0, 0]}>
        {spread(Math.round(across / 0.28), across).map((x) => (
          <Slab key={x} size={[0.05, 0.035, long]} at={[x, 0.012, 0]} material={ribs} />
        ))}
      </group>
    </>
  )
}

/** A porch roof leaning on the wall behind it. */
function LeanTo({ w, d, high, low, color }: { w: number; d: number; high: number; low: number; color: string }) {
  const white = useSolid(TRIM_SURFACE)
  const out = d + 0.25
  const over = w + 0.5
  const slope = Math.atan2(high - low, out)
  return (
    <group position={[0, 0, -d / 2]}>
      <RibbedSheet across={over} run={out} high={high} low={low} color={color} />
      <Slab size={[over, 0.23, 0.05]} at={[0, low - 0.075, out - 0.03]} material={white} />
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (over / 2 - 0.025), (high + low) / 2 - 0.05, out / 2]} rotation={[slope, 0, 0]}>
          <Slab size={[0.05, 0.14, Math.hypot(out, high - low)]} at={[0, 0, 0]} material={white} />
        </group>
      ))}
    </group>
  )
}

/** A porch roof with a gable of its own, stepped down under the one of the house. */
function PorchGable({ w, d, ridge, slope, color, look }: { w: number; d: number; ridge: number; slope: number; color: string; look: ShellLook }) {
  const white = useSolid(TRIM_SURFACE)
  const edge = useSolid({ color, roughness: 0.45, metalness: 0.3 })
  const boards = useShared(look.pattern, look.color, THREE.DoubleSide)
  const out = d + 0.25
  const half = w / 2 + 0.25
  const low = ridge - half * slope
  const angle = Math.atan(slope)
  const long = Math.hypot(half, ridge - low)
  const infill = useMemo(() => {
    const [wide, foot] = [w / 2, ridge - (w / 2) * slope]
    const shape = new THREE.Shape([[-wide, foot - 0.06], [wide, foot - 0.06], [wide, foot], [0, ridge], [-wide, foot]].map(([x, y]) => new THREE.Vector2(x, y)))
    const made = new THREE.ShapeGeometry(shape)
    scaleUv(made, ...tilesAcross(look.pattern, 1, 1))
    return made
  }, [w, ridge, slope, look.pattern])
  useEffect(() => () => infill.dispose(), [infill])
  return (
    <group position={[0, 0, -d / 2]}>
      {[-1, 1].map((side) => (
        <group key={side}>
          <group position={[0, 0, out / 2]} rotation={[0, (side * Math.PI) / 2, 0]}>
            <RibbedSheet across={out} run={half} high={ridge} low={low} color={color} />
          </group>
          <Slab size={[0.05, 0.16, out]} at={[side * (half - 0.025), low - 0.05, out / 2]} material={white} />
          {/* The board up the slope, with the metal turned down over it. */}
          <group position={[(side * half) / 2, (ridge + low) / 2, out - 0.03]} rotation={[0, 0, -side * angle]}>
            <Slab size={[long, 0.17, 0.05]} at={[0, -0.05, 0]} material={white} />
            <Slab size={[long, 0.08, 0.075]} at={[0, 0.045, 0]} material={edge} />
          </group>
        </group>
      ))}
      <Slab size={[0.16, 0.05, out]} at={[0, ridge + 0.07, out / 2]} material={edge} />
      <mesh geometry={infill} material={boards} position={[0, 0, d - 0.08]} castShadow receiveShadow />
      <Slab size={[w, 0.16, 0.1]} at={[0, ridge - (w / 2) * slope - 0.13, d - 0.1]} material={white} />
    </group>
  )
}

/** A concrete slab, two white posts, a low railing and a metal roof. */
function Porch({ fixture, look }: { fixture: DrawFixture; look: ShellLook }) {
  const { width: w, depth: d } = fixture
  const floor = useShared('concrete', '#C9C6BF')
  const white = useSolid(TRIM_SURFACE)
  const color = look.roofing?.color ?? '#8E3038'
  // Under a gable it has one too: a lean-to would run into the boards of the one above.
  const turned = Math.abs(Math.sin(fixture.rotation)) > 0.7
  const gable = look.gable && look.gable.along === (turned ? 'x' : 'z') ? look.gable.slope : null
  const [high, low] = [2.62, 2.42]
  const ridge = WALL_HEIGHT - 0.3 + (w / 2) * (gable ?? 0)
  const post = gable === null ? low : WALL_HEIGHT - 0.35
  const front = d / 2 - 0.1
  // The front either side of the way in, then both ends back to the wall.
  const rails = [
    ...porchRails(w).map(([at, length]) => ({ x: at, z: front, length, turn: 0 })),
    ...[-1, 1].map((side) => ({ x: side * (w / 2 - 0.05), z: -0.05, length: d - 0.1, turn: Math.PI / 2 })),
  ]
  return (
    <>
      <Slab size={[w, 0.13, d]} at={[0, -0.035, 0]} material={floor} />
      {look.raised && <Slab size={[w + 0.04, 0.16, d + 0.02]} at={[0, -0.1, 0]} material={white} />}
      {[-1, 1].map((side) => (
        <Slab key={side} size={[0.1, post, 0.1]} at={[side * (w / 2 - 0.05), post / 2, front]} material={white} />
      ))}
      {rails.map(({ x: at, z, length, turn }) => (
        <group key={at} position={[at, 0, z]} rotation={[0, turn, 0]}>
          {[0.14, 0.62].map((y) => (
            <Slab key={y} size={[length, 0.045, 0.045]} at={[0, y, 0]} material={white} />
          ))}
          {spread(Math.max(2, Math.round(length / 0.22)), length).map((x) => (
            <Slab key={x} size={[0.034, 0.48, 0.034]} at={[x, 0.38, 0]} material={white} />
          ))}
          {[-1, 1].map((side) => (
            <Slab key={side} size={[0.05, 0.66, 0.05]} at={[side * (length / 2 - 0.025), 0.33, 0]} material={white} />
          ))}
        </group>
      ))}
      {look.roofed &&
        (gable === null ? (
          <LeanTo w={w} d={d} high={high} low={low} color={color} />
        ) : (
          <PorchGable w={w} d={d} ridge={ridge} slope={gable} color={color} look={look} />
        ))}
    </>
  )
}

/** Whatever hangs on the outside of the house. */
export function Attached(props: { fixture: DrawFixture; covered: boolean; look: ShellLook }) {
  switch (props.fixture.kind) {
    case 'balconyWood':
      return <TimberBalcony {...props} />
    case 'balconyRail':
      return <RailedBalcony {...props} />
    case 'canopy':
      // In the way of a look down into the rooms behind it.
      return props.look.roofed ? <Canopy {...props} /> : null
    case 'veranda':
      return <Veranda {...props} />
    case 'porch':
      return <Porch {...props} />
    default:
      return <Balcony {...props} framed={props.fixture.kind === 'balconyFrame'} />
  }
}

/** A window lying in the slope of the roof. */
export function Skylight({ w, d }: { w: number; d: number }) {
  const frame = useSolid({ color: '#5A5F63', roughness: 0.45, metalness: 0.5 })
  const glass = useSolid({ color: '#A9C4D2', roughness: 0.03, metalness: 0.7 }, { envMapIntensity: 1.8, side: THREE.DoubleSide })
  return (
    <>
      <Slab size={[w, 0.09, d]} at={[0, 0.035, 0]} material={frame} />
      <Slab size={[w - 0.14, 0.01, d - 0.14]} at={[0, 0.085, 0]} material={glass} />
    </>
  )
}
