import { useContext, useMemo, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import type { DrawFixture, FixtureKind, DrawingState, Point } from '../drawing/types'
import { isStair } from '../drawing/stairs'
import { fixtureSpec, isBalcony } from '../drawing/fixtures'
import { Chimney } from './Loft'
import { Stairs, StairwellRail } from './Stairs'
import { Attached, Skylight, type ShellLook } from './Balcony'
import { GardenPiece } from './Garden'
import { InteractionContext, isBehind, usePress, type Action } from './interact'
import { Hinged } from './Moving'
import { Bathtub, Shower, ShowerOpen, Sink, Toilet, Vanity, VanityScreen } from './Bathroom'
import { Counter, Island, Kitchen } from './Kitchen'
import { DeckChair, Firewood, WallArt, WoodStove } from './Timber'
import { Armchair, Bed, Closet, Desk, Nightstand, Shelf, Sofa, SofaL } from './Interior'
import { FloorTable, ShoeCabinet, Tatami, Washer } from './Japanese'
import { Dog, DOGS, PlayingDog } from './Dogs'
import { isSold } from '../catalog/forFixture'
import { Flames } from './Flames'
import { Screen } from './Screen'
import { Bench, ClosetIsland, DressingTable, LitShelf, MediaWall, OfficeChair, OvalTub, Pendant, RoundTables, SideTable } from './Tropical'

/**
 * The furniture from the plan, built in 3D.
 *
 * Every piece is modelled at the fixture's OWN width and depth, so
 * a bed the customer stretched on the plan is that size here too, and nothing
 * ever sticks out past the footprint they placed — a sofa that overhung its
 * plan symbol would make the 3D view disagree with the drawing it came from.
 *
 * Which way round a piece faces cannot be read from the plan: the 2D symbol
 * is a plain rectangle. The convention here is that a piece's BACK is at
 * -depth (local -z) — the headboard of a bed, the back of a sofa, the
 * splashback of a kitchen run — so turning a fixture on the plan turns it the
 * same way in 3D.
 */

export interface Palette {
  wood: THREE.Material
  fabric: THREE.Material
  linen: THREE.Material
  ceramic: THREE.Material
  metal: THREE.Material
  worktop: THREE.Material
  recess: THREE.Material
  glass: THREE.Material
  /** Cushions, throws and chair seats. */
  accent: THREE.Material
  shade: THREE.Material
  mirror: THREE.Material
  water: THREE.Material
  /** Bath water: you can see the tub through it. */
  bath: THREE.Material
  chrome: THREE.Material
  stone: THREE.Material
  fruit: THREE.Material
  /** Stoves, racks and frames. */
  iron: THREE.Material
  bark: THREE.Material
  brass: THREE.Material
  /** Lamps and light strips that are on. */
  lit: THREE.Material
}

function usePalette(): Palette {
  const palette = useMemo<Palette>(() => {
    const make = (color: string, roughness: number, metalness = 0) =>
      new THREE.MeshStandardMaterial({ color, roughness, metalness })
    return {
      wood: make('#B08A62', 0.6),
      fabric: make('#CDC4B6', 0.95),
      linen: make('#ECE8E0', 0.85),
      ceramic: make('#F6F6F4', 0.2),
      metal: make('#A8AEB4', 0.3, 0.8),
      accent: make('#8C7F70', 0.95),
      shade: new THREE.MeshStandardMaterial({ color: '#F6EAD2', roughness: 0.9, emissive: '#FFC27A', emissiveIntensity: 0.35 }),
      mirror: make('#D3DFE4', 0.1, 0.45),
      water: make('#BFE0EA', 0.08),
      bath: new THREE.MeshStandardMaterial({ color: '#A9D6E2', roughness: 0.05, transparent: true, opacity: 0.55 }),
      chrome: make('#E2E6E9', 0.16, 0.82),
      stone: make('#DAD6CF', 0.4),
      fruit: make('#DB9A3C', 0.55),
      iron: make('#26282A', 0.55, 0.3),
      bark: make('#6B5443', 0.95),
      brass: make('#CDAB78', 0.42, 0.5),
      lit: new THREE.MeshBasicMaterial({ color: '#FFE0AE', toneMapped: false }),
      worktop: make('#3C4042', 0.35),
      recess: make('#2E3134', 0.7),
      glass: new THREE.MeshStandardMaterial({
        color: '#CFE3EC',
        roughness: 0.05,
        metalness: 0,
        transparent: true,
        opacity: 0.25,
      }),
    }
  }, [])

  useEffect(
    () => () => {
      for (const material of Object.values(palette)) material.dispose()
    },
    [palette],
  )

  return palette
}

interface PieceProps {
  /** Width across the piece, depth front-to-back, both in metres. */
  w: number
  d: number
  p: Palette
}

function Box({
  size,
  at,
  material,
  cast = true,
}: {
  size: [number, number, number]
  at: [number, number, number]
  material: THREE.Material
  cast?: boolean
}) {
  return (
    <mesh position={at} material={material} castShadow={cast} receiveShadow>
      <boxGeometry args={size} />
    </mesh>
  )
}

function Table({ w, d, p }: PieceProps) {
  const inset = 0.09
  return (
    <>
      <Box size={[w, 0.05, d]} at={[0, 0.73, 0]} material={p.wood} />
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <Box
            key={`${sx}${sz}`}
            size={[0.07, 0.71, 0.07]}
            at={[sx * (w / 2 - inset), 0.355, sz * (d / 2 - inset)]}
            material={p.wood}
          />
        )),
      )}
    </>
  )
}

function CoffeeTable({ w, d, p }: PieceProps) {
  return (
    <>
      <Box size={[w, 0.06, d]} at={[0, 0.38, 0]} material={p.wood} />
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <Box
            key={`${sx}${sz}`}
            size={[0.05, 0.35, 0.05]}
            at={[sx * (w / 2 - 0.07), 0.175, sz * (d / 2 - 0.07)]}
            material={p.wood}
          />
        )),
      )}
    </>
  )
}

/** A chair on its own: also the one used four times round the dining table. */
function Chair({ w, d, p }: PieceProps) {
  return (
    <>
      <Box size={[w * 0.9, 0.06, d * 0.9]} at={[0, 0.44, 0]} material={p.wood} />
      <Box
        size={[w * 0.9, 0.48, 0.06]}
        at={[0, 0.71, -(d / 2 - 0.03)]}
        material={p.wood}
      />
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <Box
            key={`${sx}${sz}`}
            size={[0.05, 0.42, 0.05]}
            at={[sx * (w / 2 - 0.06), 0.21, sz * (d / 2 - 0.06)]}
            material={p.wood}
          />
        )),
      )}
    </>
  )
}

/** Round pedestal table with four chairs — one fixture, as it is drawn. */
function DiningRound({ w, d, p }: PieceProps) {
  const r = Math.min(w, d) * 0.3
  const seatOut = Math.min(w, d) / 2 - 0.22
  return (
    <>
      <mesh position={[0, 0.74, 0]} material={p.wood} castShadow receiveShadow>
        <cylinderGeometry args={[r, r, 0.05, 24]} />
      </mesh>
      <mesh position={[0, 0.37, 0]} material={p.wood} castShadow>
        <cylinderGeometry args={[0.08, 0.08, 0.72, 12]} />
      </mesh>
      <mesh position={[0, 0.03, 0]} material={p.wood} castShadow>
        <cylinderGeometry args={[r * 0.6, r * 0.6, 0.05, 20]} />
      </mesh>
      {[0, 1, 2, 3].map((i) => {
        const angle = (i * Math.PI) / 2
        return (
          <group
            key={i}
            position={[Math.sin(angle) * seatOut, 0, Math.cos(angle) * seatOut]}
            rotation={[0, angle + Math.PI, 0]}
          >
            <Chair w={0.45} d={0.45} p={p} />
          </group>
        )
      })}
    </>
  )
}

function Fridge({ w, d, p, on }: PieceProps & { on: boolean }) {
  const deep = d - 0.06
  const front = d / 2 - 0.03
  // Freezer above, fridge below, split by the seam at 1.25 m.
  const doors = [{ from: 0.02, to: 1.24 }, { from: 1.26, to: 1.8 }]
  return (
    <>
      <Box size={[w, 1.8, deep]} at={[0, 0.9, -0.03]} material={p.linen} />
      <Box size={[w - 0.08, 1.7, 0.01]} at={[0, 0.9, front - 0.032]} material={p.recess} cast={false} />
      {[0.35, 0.65, 0.95, 1.5].map((y) => (
        <Box key={y} size={[w - 0.1, 0.02, 0.012]} at={[0, y, front - 0.027]} material={p.linen} cast={false} />
      ))}
      {doors.map(({ from, to }) => (
        <Hinged key={from} open={on} hinge={[-w / 2, 0, front]} angle={-1.75}>
          <Box size={[w, to - from, 0.05]} at={[0, (from + to) / 2, front]} material={p.linen} />
          <Box
            size={[0.03, (to - from) * 0.55, 0.04]}
            at={[w / 2 - 0.08, (from + to) / 2, front + 0.045]}
            material={p.metal}
          />
        </Hinged>
      ))}
    </>
  )
}

function Tv({ w, d, p, on }: PieceProps & { on: boolean }) {
  // A low unit with the screen standing on it: the stand is what gives the
  // piece its footprint on the plan, the screen is what names it.
  return (
    <>
      <Box size={[w, 0.45, d]} at={[0, 0.225, 0]} material={p.wood} />
      <Box size={[w - 0.06, 0.02, 0.02]} at={[0, 0.3, d / 2 + 0.005]} material={p.recess} cast={false} />
      {/* Screen: a thin dark slab on a short neck, tight to the back. */}
      <Box size={[0.1, 0.18, 0.1]} at={[0, 0.54, 0]} material={p.metal} />
      <Box size={[w * 0.92, 0.55, 0.04]} at={[0, 0.92, -0.02]} material={p.recess} />
      {on && <Screen width={w * 0.9} height={0.52} at={[0, 0.92, 0.003]} />}
    </>
  )
}

function CampChair({ w, d, p }: PieceProps) {
  // A folding chair is mostly its frame, so the legs are what to get right:
  // two crossed pairs with a sling slung between them.
  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side}>
          <Box
            size={[0.035, 0.75, 0.035]}
            at={[side * (w / 2 - 0.05), 0.37, 0]}
            material={p.metal}
          />
          <Box
            size={[0.035, 0.6, 0.035]}
            at={[side * (w / 2 - 0.08), 0.3, d / 2 - 0.08]}
            material={p.metal}
          />
        </group>
      ))}
      {/* Seat sling and back, the fabric part. */}
      <Box size={[w - 0.12, 0.05, d - 0.18]} at={[0, 0.42, 0.02]} material={p.fabric} />
      <Box size={[w - 0.12, 0.42, 0.05]} at={[0, 0.63, -d / 2 + 0.07]} material={p.fabric} />
      {/* Arms. */}
      {[-1, 1].map((side) => (
        <Box
          key={`arm${side}`}
          size={[0.04, 0.04, d - 0.24]}
          at={[side * (w / 2 - 0.05), 0.62, 0.02]}
          material={p.metal}
        />
      ))}
    </>
  )
}

function FirePit({ w, d, p, on }: PieceProps & { on: boolean }) {
  const r = Math.min(w, d) / 2
  return (
    <>
      {/* A square steel bowl on a plinth, as in the render. */}
      <Box size={[w, 0.12, d]} at={[0, 0.06, 0]} material={p.recess} />
      <Box size={[w - 0.1, 0.26, d - 0.1]} at={[0, 0.25, 0]} material={p.worktop} />
      {/* Pale gravel fill, which is what reads from above. */}
      <Box size={[w - 0.26, 0.05, d - 0.26]} at={[0, 0.4, 0]} material={p.linen} />
      <mesh position={[0, 0.5, 0]} material={p.wood} castShadow>
        <coneGeometry args={[r * 0.3, 0.22, 8]} />
      </mesh>
      {on && <Flames size={r} at={[0, 0.44, 0]} />}
    </>
  )
}

function Wardrobe({ w, d, p, on }: PieceProps & { on: boolean }) {
  const front = d / 2 + 0.012
  return (
    <>
      <Box size={[w, 2.1, d]} at={[0, 1.05, 0]} material={p.linen} />
      {/* What the doors shut away: a dark inside, a shelf and hung clothes. */}
      <Box size={[w - 0.08, 1.98, 0.004]} at={[0, 1.05, d / 2 + 0.001]} material={p.recess} cast={false} />
      <Box size={[w - 0.08, 0.03, 0.006]} at={[0, 1.8, d / 2 + 0.003]} material={p.wood} cast={false} />
      {Array.from({ length: Math.max(3, Math.round(w / 0.16)) }, (_, i, all = Math.max(3, Math.round(w / 0.16))) => (
        <Box
          key={i}
          size={[0.09, 0.8 + (i % 3) * 0.12, 0.006]}
          at={[-w / 2 + 0.12 + ((w - 0.24) * i) / (all - 1), 1.7 - (0.8 + (i % 3) * 0.12) / 2, d / 2 + 0.003]}
          material={i % 2 ? p.fabric : p.linen}
          cast={false}
        />
      ))}
      {[-1, 1].map((side) => (
        <Hinged key={side} open={on} hinge={[side * (w / 2 - 0.02), 0, front]} angle={side * 1.7}>
          <Box size={[w / 2 - 0.03, 2, 0.02]} at={[side * (w / 4), 1.05, front + 0.004]} material={p.wood} />
          <Box size={[0.03, 0.3, 0.03]} at={[side * 0.05, 1.1, front + 0.03]} material={p.metal} cast={false} />
        </Hinged>
      ))}
    </>
  )
}

/** What a press does to a piece: i18n keys, and whether it follows the lamps. */
const PRESSES: Partial<Record<DrawFixture['kind'], { open: string; shut: string; lamp?: boolean }>> = {
  wardrobe: { open: 'openIt', shut: 'shutIt' },
  fridge: { open: 'openIt', shut: 'shutIt' },
  bbq: { open: 'openIt', shut: 'shutIt' },
  kitchen: { open: 'openIt', shut: 'shutIt' },
  toilet: { open: 'openIt', shut: 'shutIt' },
  shower: { open: 'openIt', shut: 'shutIt' },
  shoeCabinet: { open: 'openIt', shut: 'shutIt' },
  woodStove: { open: 'turnOn', shut: 'turnOff', lamp: true },
  washer: { open: 'openIt', shut: 'shutIt' },
  closetIsland: { open: 'openIt', shut: 'shutIt' },
  mediaWall: { open: 'turnOn', shut: 'turnOff', lamp: true },
  litShelf: { open: 'turnOn', shut: 'turnOff', lamp: true },
  pendant: { open: 'turnOn', shut: 'turnOff', lamp: true },
  tv: { open: 'turnOn', shut: 'turnOff' },
  floorLamp: { open: 'turnOn', shut: 'turnOff', lamp: true },
  gardenLight: { open: 'turnOn', shut: 'turnOff', lamp: true },
  firePit: { open: 'turnOn', shut: 'turnOff', lamp: true },
  pool: { open: 'turnOn', shut: 'turnOff', lamp: true },
  dogBrown: { open: 'pet', shut: 'pet' },
  dogBlack: { open: 'pet', shut: 'pet' },
  dogSpotted: { open: 'pet', shut: 'pet' },
  dogPlaying: { open: 'pet', shut: 'pet' },
  dogRunning: { open: 'dogStop', shut: 'dogRun' },
}

/** Timber shows on these; on everything else a chosen colour is the covering's. */
const TIMBER = new Set<FixtureKind>(['table', 'coffeeTable', 'diningSet', 'diningRound', 'desk', 'shelf', 'lowShelf', 'wardrobe', 'closet', 'nightstand', 'shoeCabinet', 'sideTable', 'roundTables', 'closetIsland'])

const tints = new Map<string, THREE.MeshStandardMaterial>()

/** The palette with one piece's chosen colour in it. */
function tinted(p: Palette, kind: FixtureKind, color: string): Palette {
  const timber = TIMBER.has(kind)
  const id = `${color}${timber}`
  let material = tints.get(id)
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: timber ? 0.6 : 0.9 })
    tints.set(id, material)
  }
  return timber ? { ...p, wood: material } : { ...p, fabric: material, linen: material }
}

function Piece({
  fixture,
  p,
  open,
  lit,
  flush,
  on,
  still = true,
}: {
  fixture: DrawFixture
  p: Palette
  open: boolean
  lit: boolean
  flush: boolean
  /** Opened or switched on. */
  on: boolean
  /** Being arranged: whatever moves by itself waits. */
  still?: boolean
}) {
  const w = Math.max(0.1, fixture.width)
  const d = Math.max(0.1, fixture.depth)

  switch (fixture.kind) {
    case 'bedDouble':
      return <Bed w={w} d={d} p={p} pillows={2} />
    case 'bedSingle':
      return <Bed w={w} d={d} p={p} pillows={1} />
    case 'sofa':
      return <Sofa w={w} d={d} p={p} />
    case 'table':
      return <Table w={w} d={d} p={p} />
    case 'kitchen':
      return <Kitchen w={w} d={d} p={p} on={on} />
    case 'toilet':
      return <Toilet w={w} d={d} p={p} on={on} />
    case 'sink':
      return <Sink w={w} d={d} p={p} />
    case 'sofaL':
      return <SofaL w={w} d={d} p={p} />
    case 'coffeeTable':
      return <CoffeeTable w={w} d={d} p={p} />
    case 'diningRound':
      return <DiningRound w={w} d={d} p={p} />
    case 'chair':
      return <Chair w={w} d={d} p={p} />
    case 'fridge':
      return <Fridge w={w} d={d} p={p} on={on} />
    case 'wardrobe':
      return <Wardrobe w={w} d={d} p={p} on={on} />
    case 'nightstand':
      return <Nightstand w={w} d={d} p={p} />
    case 'armchair':
      return <Armchair w={w} d={d} p={p} />
    case 'island':
      return <Island w={w} d={d} p={p} />
    case 'counter':
      return <Counter w={w} d={d} p={p} />
    case 'vanity':
      return <Vanity w={w} d={d} p={p} />
    case 'bathtub':
      return <Bathtub w={w} d={d} p={p} />
    case 'desk':
      return <Desk w={w} d={d} p={p} />
    case 'shelf':
      return <Shelf w={w} d={d} p={p} />
    case 'lowShelf':
      return <Shelf w={w} d={d} p={p} low />
    case 'closet':
      return <Closet w={w} d={d} p={p} />
    case 'tatami':
      return <Tatami w={w} d={d} />
    case 'floorTable':
      return <FloorTable w={w} d={d} p={p} />
    case 'shoeCabinet':
      return <ShoeCabinet w={w} d={d} p={p} on={on} />
    case 'washer':
      return <Washer w={w} d={d} p={p} on={on} />
    case 'vanityScreen':
      return <VanityScreen w={w} d={d} p={p} />

    case 'showerOpen':
      return <ShowerOpen w={w} d={d} p={p} />

    case 'shower':
      return <Shower w={w} d={d} p={p} on={on} />
    case 'tv':
      return <Tv w={w} d={d} p={p} on={on} />
    case 'woodStove':
      return <WoodStove w={w} d={d} p={p} on={on} />
    case 'firewood':
      return <Firewood w={w} d={d} p={p} />
    case 'wallArt':
      return <WallArt w={w} d={d} p={p} />
    case 'deckChair':
      return <DeckChair w={w} d={d} p={p} />
    case 'roundTables':
      return <RoundTables w={w} d={d} p={p} />
    case 'sideTable':
      return <SideTable w={w} d={d} p={p} />
    case 'litShelf':
      return <LitShelf w={w} d={d} p={p} on={on} />
    case 'mediaWall':
      return <MediaWall w={w} d={d} p={p} on={on} />
    case 'closetIsland':
      return <ClosetIsland w={w} d={d} p={p} on={on} />
    case 'bench':
      return <Bench w={w} d={d} p={p} />
    case 'pendant':
      return <Pendant w={w} d={d} p={p} on={on} />
    case 'dressingTable':
      return <DressingTable w={w} d={d} p={p} />
    case 'ovalTub':
      return <OvalTub w={w} d={d} p={p} />
    case 'officeChair':
      return <OfficeChair w={w} d={d} p={p} />
    case 'dogBrown':
    case 'dogBlack':
    case 'dogSpotted':
      return <Dog look={DOGS[fixture.kind] ?? 'brown'} d={d} on={on} still={still} />
    case 'dogRunning':
    case 'dogPlaying':
      return <PlayingDog look={DOGS[fixture.kind] ?? 'brown'} w={w} d={d} running={fixture.kind === 'dogRunning'} on={on} still={still} />
    case 'campChair':
      return <CampChair w={w} d={d} p={p} />
    case 'firePit':
      return <FirePit w={w} d={d} p={p} on={on} />
    case 'stairStraight':
    case 'stairL':
    case 'stairU':
      return <Stairs fixture={fixture} open={open} wood={p.wood} steel={p.recess} />
    case 'chimney':
      return <Chimney w={w} d={d} />
    case 'skylight':
      return <Skylight w={w} d={d} />
    default:
      return <GardenPiece fixture={fixture} lit={PRESSES[fixture.kind]?.lamp ? on : lit} on={on} wood={p.wood} flush={flush} />
  }
}

/** How high a piece reaches above where it stands, which for a picture is not its own height. */
function reach(piece: THREE.Object3D): number | null {
  const box = new THREE.Box3().setFromObject(piece)
  return box.isEmpty() ? null : box.max.y - Math.min(box.min.y, piece.getWorldPosition(new THREE.Vector3()).y)
}

const BRACKET = '#F08A3C'

/** One piece on its own, for the pictures in the menu (scripts/piece-studio.tsx). */
export function PieceModel({ fixture, on }: { fixture: DrawFixture; on: boolean }) {
  return <Piece fixture={fixture} p={usePalette()} open on={on} lit={false} flush={false} />
}

/** A piece not set down yet, marked the way a pointed-at one is. */
export function GhostPiece({ fixture, y, up = UP }: { fixture: DrawFixture; y: number; up?: THREE.Vector3 }) {
  const palette = usePalette()
  const group = useRef<THREE.Group>(null)
  const [height, setHeight] = useState(0.5)
  useEffect(() => {
    if (!group.current) return
    setHeight((was) => reach(group.current!) ?? was)
  }, [fixture.kind])
  return (
    <group position={[fixture.x, y, fixture.y]} quaternion={new THREE.Quaternion().setFromUnitVectors(UP, up)}>
      <group ref={group}>
        <Piece fixture={fixture} p={palette} open={false} on={false} lit={false} flush={up.y < 0.999} />
      </group>
      <Brackets width={fixture.width} depth={fixture.depth} height={height} />
    </group>
  )
}

/** The marks on a piece somebody was sent here to see. */
function ShownMark({ fixture }: { fixture: DrawFixture }) {
  const here = useRef<THREE.Group>(null)
  const [height, setHeight] = useState<number | null>(null)
  useEffect(() => {
    if (!here.current?.parent) return
    setHeight(reach(here.current.parent))
  }, [])
  return (
    <group ref={here}>
      {height !== null && <Brackets width={fixture.width} depth={fixture.depth} height={height} />}
    </group>
  )
}

function Brackets({ width, depth, height }: { width: number; depth: number; height: number }) {
  const points = useMemo(() => {
    const x = width / 2 + 0.06
    const z = depth / 2 + 0.06
    const top = height + 0.06
    const arm = Math.min(0.22, Math.min(width, depth, height) * 0.35)
    const out: [number, number, number][] = []
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        for (const [y, up] of [[0.02, 1], [top, -1]]) {
          const corner: [number, number, number] = [sx * x, y, sz * z]
          out.push(corner, [sx * (x - arm), y, sz * z])
          out.push(corner, [sx * x, y, sz * (z - arm)])
          out.push(corner, [sx * x, y + up * arm, sz * z])
        }
    return out
  }, [width, depth, height])

  return (
    <Line
      points={points}
      segments
      color={BRACKET}
      lineWidth={2}
      transparent
      opacity={0.95}
      // Over the piece itself, so all of it shows from any side.
      depthTest={false}
      toneMapped={false}
      renderOrder={5}
      raycast={() => null}
    />
  )
}

/** Where a piece stands, when that is not the storey's floor. */
export interface Resting {
  /** Height in the house's own frame. */
  y: number
  /** Which way is up there: off a pitched roof. */
  up?: THREE.Vector3
}

const UP = new THREE.Vector3(0, 1, 0)

/** Every piece of furniture on the plan, placed and turned as drawn. */
export function FurnitureView({
  state,
  floor,
  level,
  drag,
  below,
  open = false,
  furniture = true,
  look,
  rest,
  shown,
}: {
  /** Marked for as long as it is on screen. */
  shown?: string
  state: DrawingState
  floor: number
  level: number
  /** The storey underneath, whose stairs come up through this one. */
  below?: DrawingState
  /** There is a storey above for stairs to come out on. */
  open?: boolean
  /** Off leaves the stairs and balconies, which are part of the house. */
  furniture?: boolean
  look: ShellLook
  /** Null leaves the piece out: a thing on a roof that has been lifted off. */
  rest: (fixture: DrawFixture) => Resting | null | undefined
  /**
   * Makes the pieces draggable. Omitted — which is what every storey except
   * the one being edited passes — they are scenery and ignore the pointer,
   * since a move would otherwise land on the wrong floor's plan.
   */
  drag?: {
    grab: (event: ThreeEvent<PointerEvent>, fixtureId: string, at: Point) => void
    isDragging: () => boolean
    turn?: (fixtureId: string) => void
    remove?: (fixtureId: string) => void
  }
}) {
  const palette = usePalette()
  const { states } = useContext(InteractionContext)
  const press = usePress()
  const { gl, scene, raycaster } = useThree()
  /** The piece a press would pick up, and how tall it stands. */
  const [pointed, setPointed] = useState<{ id: string; height: number } | null>(null)

  const point = (event: ThreeEvent<PointerEvent>, fixture: DrawFixture) => {
    if (pointed?.id === fixture.id) return
    setPointed({ id: fixture.id, height: reach(event.eventObject) ?? 0 })
  }
  const release = () => {
    setPointed(null)
    gl.domElement.style.cursor = ''
  }

  /** Only furniture listens to the pointer, so a wall has to be looked for. */
  const hidden = (event: ThreeEvent<PointerEvent>) => isBehind(scene, raycaster, event)

  // Leaving 3D or edit mode with a piece under the cursor.
  const live = drag !== undefined
  useEffect(() => {
    if (!live) return
    const canvas = gl.domElement
    return () => {
      setPointed(null)
      canvas.style.cursor = ''
    }
  }, [live, gl])

  return (
    <>
      {state.fixtures
        // Columns are drawn by the building, and a floor void is a hole in
        // the slab rather than a thing standing on it.
        .filter(({ kind }) => isStair(kind) || kind === 'skylight' || kind === 'chimney' || ((furniture || fixtureSpec(kind).group === 'garden') && !isBalcony(kind) && kind !== 'column' && kind !== 'floorVoid'))
        .map((fixture) => {
          const place = rest(fixture)
          if (place === null) return null
          const slope = new THREE.Quaternion().setFromUnitVectors(UP, place?.up ?? UP)
          const does = PRESSES[fixture.kind]
          // The storey too: two floors of a sample can share an id.
          const id = `${floor}:${fixture.id}`
          const action: Action | null = does ? { id, open: does.open, shut: does.shut, initially: does.lamp && look.night } : null
          // Looking round, a piece the shop could sell shows what it sells;
          // while decorating, a press is for moving it.
          const sold = !drag && isSold(fixture.kind)
          const actions = action ? [action] : []
          if (drag?.turn && drag.remove) {
            const { turn, remove } = drag
            actions.push(
              { id: `${id}-turn`, open: 'turn', shut: 'turn', run: () => turn(fixture.id) },
              {
                id: `${id}-remove`,
                open: 'remove',
                shut: 'remove',
                run: () => {
                  release()
                  remove(fixture.id)
                },
              },
            )
          }
          const handlers = actions.length || sold ? press(actions, sold ? fixture.kind : undefined) : undefined
          return (
          <group
            key={fixture.id}
            userData={{ piece: fixture, level }}
            onClick={handlers?.onClick}
            onPointerOver={drag ? undefined : handlers?.onPointerOver}
            position={[fixture.x, place?.y ?? floor, fixture.y]}
            quaternion={slope.multiply(new THREE.Quaternion().setFromAxisAngle(UP, -fixture.rotation))}
            onPointerDown={
              drag
                ? (event) => {
                    if (event.button !== 0 || hidden(event)) return
                    point(event, fixture)
                    drag.grab(event, fixture.id, { x: fixture.x, y: fixture.y })
                  }
                : undefined
            }
            // Every move, not just the first: the same piece can be behind a
            // wall here and in plain sight through the window beside it.
            onPointerMove={
              drag
                ? (event) => {
                    if (drag.isDragging()) return
                    if (hidden(event)) {
                      release()
                      return
                    }
                    event.stopPropagation()
                    point(event, fixture)
                    gl.domElement.style.cursor = 'grab'
                  }
                : undefined
            }
            onPointerOut={
              drag
                ? () => {
                    // NOT while a drag is live: the piece slides under the
                    // cursor and can outrun it, and clearing here would drop
                    // the grabbing cursor in the middle of the gesture.
                    if (!drag.isDragging()) release()
                  }
                : handlers?.onPointerOut
            }
          >
            <Piece fixture={fixture} p={fixture.tint ? tinted(palette, fixture.kind, fixture.tint) : palette} open={open} on={states[id] ?? action?.initially ?? false} lit={look.night} still={drag !== undefined} flush={place?.up !== undefined && place.up.y < 0.999} />
            {drag && pointed?.id === fixture.id && (
              <Brackets width={fixture.width} depth={fixture.depth} height={pointed.height} />
            )}
            {shown === fixture.id && pointed?.id !== fixture.id && <ShownMark fixture={fixture} />}
          </group>
          )
        })}
      {/* Not draggable here: catching hold of the front of the house by
          accident is too easy. They move on the plan. */}
      {state.fixtures
        .filter((fixture) => isBalcony(fixture.kind))
        .map((fixture) => (
          <group
            key={fixture.id}
            position={[fixture.x, floor, fixture.y]}
            rotation={[0, -fixture.rotation, 0]}
          >
            <Attached fixture={fixture} covered={open} look={look} />
          </group>
        ))}
      {!look?.loft && below?.fixtures
        .filter((fixture) => isStair(fixture.kind))
        .map((fixture) => (
          <group
            key={fixture.id}
            position={[fixture.x, floor, fixture.y]}
            rotation={[0, -fixture.rotation, 0]}
          >
            <StairwellRail fixture={fixture} wood={palette.wood} steel={palette.recess} />
          </group>
        ))}
    </>
  )
}
