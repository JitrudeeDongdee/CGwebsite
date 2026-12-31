import { useContext, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { OpeningUnit } from '../drawing/building3d'
import {
  DOOR_SURFACE,
  FRAME_SURFACE,
  GLASS_SURFACE,
  TRIM_SURFACE,
  type FrameMaterial,
} from '../drawing/materials'
import { cutTag, useSolid } from './Surfaces'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { InteractionContext, isBehind, useGlide, usePress, type Action } from './interact'
import { Hinged, Sliding } from './Moving'
import { useLeaf } from './MaterialDoor'

/** Width of a frame member, and of the centre mullion. */
const MEMBER = 0.06
const MULLION = 0.045
/** A window wider than this gets a mullion, as a sliding unit would. */
const MULLION_OVER = 1.3

/** Cloth hanging in folds about 11 cm apart. */
function Drape({ width, height }: { width: number; height: number }) {
  const geometry = useMemo(() => {
    const folds = Math.max(2, Math.round(width / 0.11))
    const made = new THREE.PlaneGeometry(width, height, folds * 6, 1)
    const at = made.getAttribute('position')
    for (let i = 0; i < at.count; i++) {
      const t = at.getX(i) / width + 0.5
      at.setZ(i, Math.sin(t * folds * Math.PI * 2) * 0.026 + Math.sin(t * folds * 2.3) * 0.012)
    }
    made.computeVertexNormals()
    return made
  }, [width, height])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <primitive object={geometry} attach="geometry" />
}

interface UnitMaterials {
  frame: THREE.Material
  glass: THREE.Material
  leaf: THREE.Material
  trim: THREE.Material
  curtain: THREE.Material
}

/** What pressing a unit can do, and how it stands now. */
function useUnit(unit: OpeningUnit, curtains = false) {
  const { states, held, grab, editOpening } = useContext(InteractionContext)
  const { scene, raycaster } = useThree()
  const press = usePress()
  const what = unit.garage ? 'Garage' : unit.kind === 'window' ? 'Window' : 'Door'
  const actions: Action[] = [{ id: unit.id, open: `open${what}`, shut: `shut${what}` }]
  const cloth = `${unit.id}-curtain`
  if (curtains) actions.push({ id: cloth, open: 'openCurtain', shut: 'shutCurtain', initially: true })
  if (editOpening) actions.push(...editOpening(unit))
  const lifts = held?.kind === 'opening' && held.id === unit.openingId
  const handlers = {
    ...press(actions),
    onPointerDown: (event: ThreeEvent<PointerEvent>) => {
      if (lifts && !isBehind(scene, raycaster, event)) grab?.(event)
    },
  }
  return { open: states[unit.id] === true, drawn: states[cloth], handlers }
}

/**
 * A pair of sheers on a rail, inside the glass. Hung half drawn; opened they
 * bunch up at the jambs and shut they meet in the middle.
 */
function Curtains({
  width,
  height,
  at,
  open,
  mats,
}: {
  width: number
  height: number
  /** Middle of the cloth. */
  at: [number, number, number]
  open: boolean | undefined
  mats: UnitMaterials
}) {
  const left = useRef<THREE.Group>(null)
  const right = useRef<THREE.Group>(null)
  useGlide(open === undefined ? 0.74 : open ? 0.24 : 1, (t) => {
    left.current?.scale.setX(t)
    right.current?.scale.setX(t)
  })
  const half = width / 2
  return (
    <group position={at}>
      {([[-1, left], [1, right]] as const).map(([side, ref]) => (
        <group key={side} ref={ref} position={[side * half, 0, 0]}>
          <mesh position={[(-side * half) / 2, 0, 0]} material={mats.curtain}>
            <Drape width={half} height={height} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, height / 2 + 0.01, 0]} material={mats.frame}>
        <boxGeometry args={[width + 0.1, 0.03, 0.03]} />
      </mesh>
    </group>
  )
}

/** Which way along local z the room is: -1 or 1. */
function roomSide(unit: OpeningUnit): 1 | -1 {
  if (!unit.outward) return -1
  const facing = -Math.sin(unit.angle) * unit.outward.x + Math.cos(unit.angle) * unit.outward.z
  return facing > 0 ? -1 : 1
}

/**
 * A window built as a real unit — jambs, head, sill, a mullion and a pane —
 * rather than one translucent slab filling the hole. At any distance a
 * customer would actually look from, the frame is most of what says "window".
 */
function WindowUnit({
  unit,
  mats,
  curtains,
}: {
  unit: OpeningUnit
  mats: UnitMaterials
  curtains?: boolean
}) {
  const { width, height, wallThickness } = unit
  const depth = wallThickness * 0.8
  const room = roomSide(unit)
  // Timber frames are drawn slim.
  const member = unit.timber ? 0.035 : MEMBER
  const innerW = width - member * 2
  const innerH = height - member * 2
  const { open, drawn, handlers } = useUnit(unit, curtains)
  const wide = width > MULLION_OVER

  return (
    <group
      position={[unit.x, unit.y, unit.z]}
      rotation={[0, -unit.angle, 0]}
      {...handlers}
      userData={cutTag(unit)}
    >
      {/* Jambs. */}
      {[-1, 1].map((side) => (
        <mesh
          key={`jamb${side}`}
          position={[side * (width / 2 - member / 2), 0, 0]}
          material={mats.frame}
          castShadow
        >
          <boxGeometry args={[member, height, depth]} />
        </mesh>
      ))}

      {/* Head and sill. */}
      {[-1, 1].map((side) => (
        <mesh
          key={`rail${side}`}
          position={[0, side * (height / 2 - member / 2), 0]}
          material={mats.frame}
          castShadow
        >
          <boxGeometry args={[innerW, member, depth]} />
        </mesh>
      ))}

      {/* A wide one slides, half behind half; a narrow one swings outward. */}
      {wide ? (
        <>
          <mesh material={mats.glass} position={[-innerW / 4, 0, 0]}>
            <boxGeometry args={[innerW / 2, innerH, 0.018]} />
          </mesh>
          <mesh material={mats.frame} castShadow>
            <boxGeometry args={[MULLION, innerH, depth * 0.9]} />
          </mesh>
          <Sliding open={open} by={[(-innerW / 2) * 0.94, 0, 0]}>
            <Sash width={innerW / 2} height={innerH} at={[innerW / 4, 0, room * 0.03]} mats={mats} />
          </Sliding>
        </>
      ) : (
        <Hinged open={open} hinge={[-innerW / 2, 0, -room * depth * 0.4]} angle={room * 1.05}>
          <Sash width={innerW} height={innerH} at={[0, 0, 0]} mats={mats} rail={unit.timber ? 0.02 : undefined} />
        </Hinged>
      )}

      {curtains && (
        <Curtains
          width={innerW}
          height={innerH - 0.02}
          at={[0, 0, room * (depth / 2 + 0.07)]}
          open={drawn}
          mats={mats}
        />
      )}

      {/* The sill projects past the wall, and throws the shadow that makes a
          window read as set into the wall rather than printed on it. */}
      {!unit.timber && (
      <mesh position={[0, -(height / 2) - 0.03, 0]} material={mats.trim} castShadow>
        <boxGeometry args={[width + 0.14, 0.06, wallThickness + 0.16]} />
      </mesh>
      )}
    </group>
  )
}

/** Along the wall and up from the foot of the gable, left to right. */
export type Rake = [number, number][]

/**
 * The glazed end of a loft: one tall sheet in bays, its head following the
 * roof, over a dark band that hides the floor edge behind it. It does not open.
 */
function GableGlazing({ unit, mats, head }: { unit: OpeningUnit; mats: UnitMaterials; head?: Rake }) {
  const { width, height, wallThickness } = unit
  const depth = wallThickness * 0.8
  const foot = -height / 2
  const press = usePress()
  const { editOpening } = useContext(InteractionContext)
  const [l, r] = [-width / 2 + MEMBER / 2, width / 2 - MEMBER / 2]
  const line = useMemo<Rake>(
    () => (head ?? [[-width / 2, 0], [width / 2, 0]]).map(([u, y]) => [Math.max(l, Math.min(r, u)), height / 2 + y - MEMBER / 2]),
    [head, width, height, l, r],
  )
  const pane = useMemo(() => {
    const shape = new THREE.Shape([[l, foot], ...line, [r, foot]].map(([x, y]) => new THREE.Vector2(x, y)))
    return new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: false })
  }, [line, foot, l, r])
  useEffect(() => () => pane.dispose(), [pane])
  const headAt = (x: number) => {
    const i = Math.max(0, line.findIndex(([u], n) => n > 0 && u >= x) - 1)
    const [[u, y], [v, z]] = [line[i], line[i + 1]]
    return v > u ? y + ((z - y) * (x - u)) / (v - u) : y
  }
  const bar = (key: string, a: [number, number], b: [number, number], thick = MEMBER) => (
    <mesh
      key={key}
      position={[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0]}
      rotation={[0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])]}
      material={mats.frame}
      castShadow
    >
      <boxGeometry args={[Math.hypot(b[0] - a[0], b[1] - a[1]) + thick, thick, depth]} />
    </mesh>
  )
  const bays = Math.max(2, Math.round(width / 1.5))
  const posts = Array.from({ length: bays - 1 }, (_, i) => l + ((r - l) * (i + 1)) / bays)
  // One bar across each outer bay, where the glass is lowest.
  const bandTop = foot + (Math.min(line[0][1], line[line.length - 1][1]) - foot) * 0.72
  return (
    <group
      position={[unit.x, unit.y, unit.z]}
      rotation={[0, -unit.angle, 0]}
      {...(editOpening ? press(editOpening(unit)) : {})}
      userData={cutTag(unit)}
    >
      <mesh geometry={pane} material={mats.glass} />
      {bar('left', [l, foot], line[0])}
      {bar('right', [r, foot], line[line.length - 1])}
      {bar('foot', [l, foot + MEMBER / 2], [r, foot + MEMBER / 2])}
      {line.slice(1).map((to, i) => bar(`head${i}`, line[i], to))}
      {posts.map((x, i) => bar(`post${i}`, [x, foot], [x, headAt(x)]))}
      {bays > 2 && bar('low', [l, bandTop], [posts[0], bandTop], MULLION)}
      {bays > 2 && bar('low2', [posts[posts.length - 1], bandTop], [r, bandTop], MULLION)}
      <mesh position={[0, foot - 0.27, 0]} material={mats.frame} castShadow receiveShadow>
        <boxGeometry args={[width + 0.02, 0.56, wallThickness + 0.05]} />
      </mesh>
    </group>
  )
}

/**
 * A tall window whose head follows the roof: two rows of panes, one of which
 * opens, and one large light above them running up into the gable.
 */
function RakedWindow({ unit, mats, head }: { unit: OpeningUnit; mats: UnitMaterials; head?: Rake }) {
  const { width, height, wallThickness } = unit
  const depth = wallThickness * 0.8
  const room = roomSide(unit)
  const { open, handlers } = useUnit(unit)
  const [l, r] = [-width / 2 + MEMBER / 2, width / 2 - MEMBER / 2]
  const foot = -height / 2
  const rows = [foot + MEMBER / 2, foot + height * 0.3, foot + height * 0.55]
  const pane = (r - l) / 2 - MULLION
  const line = useMemo<Rake>(
    () => (head ?? [[-width / 2, 0], [width / 2, 0]]).map(([u, y]) => [Math.max(l, Math.min(r, u)), height / 2 + y - MEMBER / 2]),
    [head, width, height, l, r],
  )
  const top = useMemo(() => {
    const base = foot + height * 0.55
    const shape = new THREE.Shape([[l, base], ...line, [r, base]].map(([x, y]) => new THREE.Vector2(x, y)))
    return new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: false })
  }, [line, foot, height, l, r])
  useEffect(() => () => top.dispose(), [top])
  // Where the centre post meets the head.
  const middle = line.reduce((best, [u, y], i) => {
    const [v, z] = line[i + 1] ?? [u, y]
    return u <= 0 && v >= 0 && v > u ? y + ((z - y) * -u) / (v - u) : best
  }, line[0][1])
  const bar = (key: string, a: [number, number], b: [number, number], thick = MEMBER) => (
    <mesh
      key={key}
      position={[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0]}
      rotation={[0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])]}
      material={mats.frame}
      castShadow
    >
      <boxGeometry args={[Math.hypot(b[0] - a[0], b[1] - a[1]) + thick, thick, depth]} />
    </mesh>
  )
  return (
    <group
      position={[unit.x, unit.y, unit.z]}
      rotation={[0, -unit.angle, 0]}
      {...handlers}
      userData={cutTag(unit)}
    >
      {bar('left', [l, foot], line[0])}
      {bar('right', [r, foot], line[line.length - 1])}
      {line.slice(1).map((to, i) => bar(`head${i}`, line[i], to))}
      {rows.map((y, i) => bar(`row${i}`, [l, y], [r, y]))}
      {bar('centre', [0, foot], [0, middle], MULLION)}
      <mesh geometry={top} material={mats.glass} />
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <mesh position={[(side * (r - l)) / 4, (rows[0] + rows[1]) / 2, 0]} material={mats.glass}>
            <boxGeometry args={[pane, rows[1] - rows[0] - MEMBER, 0.018]} />
          </mesh>
          <Hinged open={open} hinge={[side * r, 0, -room * depth * 0.3]} angle={-side * room * 1.05}>
            <Sash
              width={pane}
              height={rows[2] - rows[1] - MEMBER}
              at={[(side * (r - l)) / 4, (rows[1] + rows[2]) / 2, 0]}
              mats={mats}
            />
          </Hinged>
        </group>
      ))}
      <mesh position={[0, foot - 0.03, 0]} material={mats.trim} castShadow>
        <boxGeometry args={[width + 0.14, 0.06, wallThickness + 0.16]} />
      </mesh>
    </group>
  )
}

/** One pane in its own slim frame. */
function Sash({
  width,
  height,
  at,
  mats,
  rail = 0.035,
}: {
  width: number
  height: number
  at: [number, number, number]
  mats: UnitMaterials
  rail?: number
}) {
  return (
    <group position={at}>
      <mesh material={mats.glass}>
        <boxGeometry args={[width - rail, height - rail, 0.018]} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * (width / 2 - rail / 2), 0, 0]} material={mats.frame} castShadow>
            <boxGeometry args={[rail, height, 0.04]} />
          </mesh>
          <mesh position={[0, side * (height / 2 - rail / 2), 0]} material={mats.frame} castShadow>
            <boxGeometry args={[width, rail, 0.04]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/**
 * A sliding glazed door: two big panes on a track, one slightly in front of
 * the other, as the reference render's long elevation has.
 *
 * The OVERLAP is what says "sliding" rather than "two windows" — the panes
 * are each slightly more than half the opening and sit on different depths,
 * so one visibly passes behind the other at the meeting stile.
 */
function SlidingDoorUnit({
  unit,
  mats,
  curtains,
}: {
  unit: OpeningUnit
  mats: UnitMaterials
  curtains?: boolean
}) {
  const { width, height, wallThickness } = unit
  const depth = wallThickness * 0.8
  const room = roomSide(unit)
  const innerW = width - MEMBER * 2
  const innerH = height - MEMBER * 2
  // Two panes, or more once each would be wider than a real one. Each laps
  // its neighbour, which is how a slider is built.
  const panes = Math.max(2, Math.round(innerW / 1.9))
  const leafW = innerW / panes + 0.04
  const { open, drawn, handlers } = useUnit(unit, curtains)

  return (
    <group
      position={[unit.x, unit.y, unit.z]}
      rotation={[0, -unit.angle, 0]}
      {...handlers}
      userData={cutTag(unit)}
    >
      {/* Outer frame: jambs, head, and the track at the foot. */}
      {[-1, 1].map((side) => (
        <mesh
          key={`jamb${side}`}
          position={[side * (width / 2 - MEMBER / 2), 0, 0]}
          material={mats.frame}
          castShadow
        >
          <boxGeometry args={[MEMBER, height, depth]} />
        </mesh>
      ))}
      <mesh position={[0, height / 2 - MEMBER / 2, 0]} material={mats.frame} castShadow>
        <boxGeometry args={[innerW, MEMBER, depth]} />
      </mesh>
      {/* The track is shallower than the head, and sits at the floor. */}
      <mesh position={[0, -(height / 2) + 0.025, 0]} material={mats.frame} castShadow>
        <boxGeometry args={[width, 0.05, depth * 1.1]} />
      </mesh>

      {Array.from({ length: panes }, (_, i) => (
        // Every other leaf slides behind the one before it.
        <Sliding key={`leaf${i}`} open={open && i % 2 === 1} by={[(-innerW / panes) * 0.93, 0, 0]}>
        <group
          position={[innerW * ((i + 0.5) / panes - 0.5), 0, i % 2 === 0 ? -0.03 : 0.03]}
        >
          {/* Each leaf is a pane in its own slim frame. */}
          <mesh material={mats.glass}>
            <boxGeometry args={[leafW - MEMBER, innerH - MEMBER, 0.018]} />
          </mesh>
          {[-1, 1].map((edge) => (
            <mesh
              key={edge}
              position={[edge * (leafW / 2 - MULLION / 2), 0, 0]}
              material={mats.frame}
              castShadow
            >
              <boxGeometry args={[MULLION, innerH, depth * 0.7]} />
            </mesh>
          ))}
        </group>
        </Sliding>
      ))}

      {curtains && (
        <Curtains
          width={innerW}
          height={innerH - 0.1}
          at={[0, 0.05, room * (depth / 2 + 0.08)]}
          open={drawn}
          mats={mats}
        />
      )}
    </group>
  )
}

/** A sectional garage door: horizontal panels in a frame. */
function GarageDoorUnit({ unit, mats }: { unit: OpeningUnit; mats: UnitMaterials }) {
  // Lighter than the frame, or the door reads as an open black hole.
  const panel = useSolid({ color: '#45494D', roughness: 0.5, metalness: 0.35 })
  const { width, height, wallThickness } = unit
  const sections = 5
  const each = (height - MEMBER) / sections
  const { open, handlers } = useUnit(unit)
  const rising = useRef<(THREE.Group | null)[]>([])
  // Up the track: a section is out of sight once it is past the head.
  useGlide(open ? 1 : 0, (t) => {
    rising.current.forEach((section, i) => {
      if (!section) return
      const y = -height / 2 + each * (i + 0.5) + t * (height - 0.12)
      section.position.y = y
      section.visible = y < height / 2 - MEMBER / 2
    })
  })
  return (
    <group
      position={[unit.x, unit.y, unit.z]}
      rotation={[0, -unit.angle, 0]}
      {...handlers}
      userData={cutTag(unit)}
    >
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (width / 2 - MEMBER / 2), 0, 0]} material={mats.frame}>
          <boxGeometry args={[MEMBER, height, wallThickness * 0.8]} />
        </mesh>
      ))}
      <mesh position={[0, height / 2 - MEMBER / 2, 0]} material={mats.frame}>
        <boxGeometry args={[width, MEMBER, wallThickness * 0.8]} />
      </mesh>
      {/* The gaps between the sections are what say "garage"; a strip behind
          each keeps light from coming through them. */}
      {Array.from({ length: sections }, (_, i) => (
        <group
          key={i}
          ref={(group) => {
            rising.current[i] = group
          }}
        >
          <mesh material={mats.frame} castShadow>
            <boxGeometry args={[width - MEMBER * 2, each, 0.02]} />
          </mesh>
          <mesh material={panel} castShadow receiveShadow>
            <boxGeometry args={[width - MEMBER * 2, each - 0.02, 0.06]} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** A door: frame, panelled leaf, lever and threshold. */
function DoorUnit({ unit, mats }: { unit: OpeningUnit; mats: UnitMaterials }) {
  const { width, height, wallThickness } = unit
  const depth = wallThickness * 0.8
  const leafW = width - MEMBER * 2 - 0.01
  const leafH = height - MEMBER - 0.01
  const leafThickness = 0.045
  const { open, handlers } = useUnit(unit)
  const panelOffset = leafThickness / 2 + 0.007

  return (
    <group
      position={[unit.x, unit.y, unit.z]}
      rotation={[0, -unit.angle, 0]}
      {...handlers}
      userData={cutTag(unit)}
    >
      {[-1, 1].map((side) => (
        <mesh
          key={`jamb${side}`}
          position={[side * (width / 2 - MEMBER / 2), 0, 0]}
          material={mats.frame}
          castShadow
        >
          <boxGeometry args={[MEMBER, height, depth]} />
        </mesh>
      ))}

      <mesh position={[0, height / 2 - MEMBER / 2, 0]} material={mats.frame} castShadow>
        <boxGeometry args={[width - MEMBER * 2, MEMBER, depth]} />
      </mesh>

      {/* The leaf, hung on the side the plan draws it. */}
      <Hinged open={open} hinge={[-leafW / 2, 0, 0]} angle={-1.45}>
      <mesh position={[0, -MEMBER / 2, 0]} material={mats.leaf} castShadow>
        <boxGeometry args={[leafW, leafH, leafThickness]} />
      </mesh>

      {/* Two raised panels, on both faces so the door reads from inside too. */}
      {[-1, 1].map((face) =>
        [-1, 1].map((half) => (
          <mesh
            key={`panel${face}${half}`}
            position={[0, -MEMBER / 2 + half * leafH * 0.23, face * panelOffset]}
            material={mats.leaf}
          >
            <boxGeometry args={[leafW * 0.64, leafH * 0.33, 0.014]} />
          </mesh>
        )),
      )}

      {/* Lever, at about a metre off the floor on both faces. */}
      {[-1, 1].map((face) => (
        <mesh
          key={`lever${face}`}
          position={[leafW / 2 - 0.1, -0.05, face * (leafThickness / 2 + 0.03)]}
          material={mats.frame}
        >
          <boxGeometry args={[0.12, 0.028, 0.06]} />
        </mesh>
      ))}
      </Hinged>

      <mesh position={[0, -height / 2 + 0.015, 0]} material={mats.trim}>
        <boxGeometry args={[width, 0.03, wallThickness + 0.06]} />
      </mesh>
    </group>
  )
}

/** A hinged door in a material of its own. */
function MaterialDoorUnit({ unit, mats, metal, night }: { unit: OpeningUnit; mats: UnitMaterials; metal: THREE.Material; night: boolean }) {
  const { width, height, wallThickness } = unit
  const depth = wallThickness * 0.8
  const size = { width: width - MEMBER * 2 - 0.01, height: height - MEMBER - 0.01 }
  const { open, handlers } = useUnit(unit)
  const { frame, leaf } = useLeaf(unit.leaf!, size, night, metal)
  const around = frame ?? mats.frame
  return (
    <group position={[unit.x, unit.y, unit.z]} rotation={[0, -unit.angle, 0]} {...handlers} userData={cutTag(unit)}>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (width / 2 - MEMBER / 2), 0, 0]} material={around} castShadow>
          <boxGeometry args={[MEMBER, height, depth]} />
        </mesh>
      ))}
      <mesh position={[0, height / 2 - MEMBER / 2, 0]} material={around} castShadow>
        <boxGeometry args={[width - MEMBER * 2, MEMBER, depth]} />
      </mesh>
      <Hinged open={open} hinge={[-size.width / 2, 0, 0]} angle={-1.45}>
        <group position={[0, -MEMBER / 2, 0]}>{leaf}</group>
      </Hinged>
      <mesh position={[0, -height / 2 + 0.012, 0]} material={around}>
        <boxGeometry args={[width, 0.024, wallThickness + 0.03]} />
      </mesh>
    </group>
  )
}

/** A pair of leaves hinged at the jambs, each glazed in tall frosted panes. */
function DoubleDoorUnit({ unit, mats, frosted }: { unit: OpeningUnit; mats: UnitMaterials; frosted: THREE.Material }) {
  const { width, height, wallThickness } = unit
  const depth = wallThickness * 0.8
  const leafW = (width - MEMBER * 2) / 2 - 0.004
  const leafH = height - MEMBER - 0.01
  const { open, handlers } = useUnit(unit)
  const stile = 0.11
  const paneW = leafW - stile * 2
  const paneH = leafH * 0.76
  const paneY = leafH * 0.07
  const part = (key: string, size: [number, number, number], at: [number, number, number], material = mats.leaf) => (
    <mesh key={key} position={at} material={material} castShadow>
      <boxGeometry args={size} />
    </mesh>
  )
  const foot = paneY - paneH / 2 + leafH / 2
  const head = leafH / 2 - paneY - paneH / 2

  return (
    <group position={[unit.x, unit.y, unit.z]} rotation={[0, -unit.angle, 0]} {...handlers} userData={cutTag(unit)}>
      {[-1, 1].map((side) => part(`jamb${side}`, [MEMBER, height, depth], [side * (width / 2 - MEMBER / 2), 0, 0], mats.frame))}
      {part('head', [width - MEMBER * 2, MEMBER, depth], [0, height / 2 - MEMBER / 2, 0], mats.frame)}
      {[-1, 1].map((side) => (
        <Hinged key={side} open={open} hinge={[side * (leafW + 0.004), 0, 0]} angle={side * 1.45}>
          <group position={[side * (leafW / 2 + 0.002), -MEMBER / 2, 0]}>
            {[-1, 1].map((edge) => part(`stile${edge}`, [stile, leafH, 0.045], [edge * (leafW / 2 - stile / 2), 0, 0]))}
            {part('top', [paneW, head, 0.045], [0, leafH / 2 - head / 2, 0])}
            {part('foot', [paneW, foot, 0.045], [0, -leafH / 2 + foot / 2, 0])}
            {part('pane', [paneW, paneH, 0.014], [0, paneY, 0], frosted)}
            {part('bar', [0.012, paneH, 0.022], [0, paneY, 0])}
            {[-0.25, 0, 0.25].map((t) => part(`bar${t}`, [paneW, 0.012, 0.022], [0, paneY + t * paneH, 0]))}
            {[-1, 1].map((face) => part(`lever${face}`, [0.1, 0.026, 0.05], [-side * (leafW / 2 - 0.07), -0.05, face * 0.05], mats.trim))}
          </group>
        </Hinged>
      ))}
      {part('threshold', [width, 0.03, wallThickness + 0.06], [0, -height / 2 + 0.015, 0], mats.trim)}
    </group>
  )
}

/** A wet-room door: one frosted pane in a slim metal frame, with a long pull. */
function FrostedDoorUnit({ unit, mats, frosted }: { unit: OpeningUnit; mats: UnitMaterials; frosted: THREE.Material }) {
  const { width, height, wallThickness } = unit
  const depth = wallThickness * 0.8
  const leafW = width - MEMBER * 2 - 0.01
  const leafH = height - MEMBER - 0.01
  const { open, handlers } = useUnit(unit)
  const rail = 0.04
  const part = (key: string, size: [number, number, number], at: [number, number, number], material = mats.frame) => (
    <mesh key={key} position={at} material={material} castShadow>
      <boxGeometry args={size} />
    </mesh>
  )
  return (
    <group position={[unit.x, unit.y, unit.z]} rotation={[0, -unit.angle, 0]} {...handlers} userData={cutTag(unit)}>
      {[-1, 1].map((side) => part(`jamb${side}`, [MEMBER, height, depth], [side * (width / 2 - MEMBER / 2), 0, 0]))}
      {part('head', [width - MEMBER * 2, MEMBER, depth], [0, height / 2 - MEMBER / 2, 0])}
      <Hinged open={open} hinge={[-leafW / 2, 0, 0]} angle={-1.45}>
        <group position={[0, -MEMBER / 2, 0]}>
          {[-1, 1].map((edge) => part(`stile${edge}`, [rail, leafH, 0.04], [edge * (leafW / 2 - rail / 2), 0, 0]))}
          {[-1, 1].map((edge) => part(`rail${edge}`, [leafW - rail * 2, rail, 0.04], [0, edge * (leafH / 2 - rail / 2), 0]))}
          {part('pane', [leafW - rail * 2, leafH - rail * 2, 0.012], [0, 0, 0], frosted)}
          {[-1, 1].map((face) => part(`pull${face}`, [0.02, 0.4, 0.02], [leafW / 2 - 0.08, 0, face * 0.05]))}
        </group>
      </Hinged>
      {part('threshold', [width, 0.02, wallThickness + 0.02], [0, -height / 2 + 0.01, 0])}
    </group>
  )
}

/** One wide leaf with two tall frosted panes in it, a knob at the edge away from the hinge. */
function GlazedDoorUnit({ unit, mats, frosted, bars }: { unit: OpeningUnit; mats: UnitMaterials; frosted: THREE.Material; bars: THREE.Material }) {
  const { width, height, wallThickness } = unit
  const depth = wallThickness * 0.8
  const leafW = width - MEMBER * 2 - 0.01
  const leafH = height - MEMBER - 0.01
  const { open, handlers } = useUnit(unit)
  const [stile, middle, head] = [0.15, 0.11, 0.13]
  const paneW = (leafW - stile * 2 - middle) / 2
  const paneH = leafH * 0.68
  const paneY = leafH / 2 - head - paneH / 2
  const foot = leafH - head - paneH
  const part = (key: string, size: [number, number, number], at: [number, number, number], material = mats.leaf) => (
    <mesh key={key} position={at} material={material} castShadow>
      <boxGeometry args={size} />
    </mesh>
  )
  return (
    <group position={[unit.x, unit.y, unit.z]} rotation={[0, -unit.angle, 0]} {...handlers} userData={cutTag(unit)}>
      {[-1, 1].map((side) => part(`jamb${side}`, [MEMBER, height, depth], [side * (width / 2 - MEMBER / 2), 0, 0], mats.frame))}
      {part('head', [width - MEMBER * 2, MEMBER, depth], [0, height / 2 - MEMBER / 2, 0], mats.frame)}
      <Hinged open={open} hinge={[leafW / 2, 0, 0]} angle={1.45}>
        <group position={[0, -MEMBER / 2, 0]}>
          {[-1, 1].map((edge) => part(`stile${edge}`, [stile, leafH, 0.045], [edge * (leafW / 2 - stile / 2), 0, 0]))}
          {part('middle', [middle, paneH, 0.045], [0, paneY, 0])}
          {part('top', [leafW - stile * 2, head, 0.045], [0, leafH / 2 - head / 2, 0])}
          {part('foot', [leafW - stile * 2, foot, 0.045], [0, -leafH / 2 + foot / 2, 0])}
          {[-1, 1].map((side) => {
            const x = side * (middle / 2 + paneW / 2)
            return (
              <group key={side} position={[x, paneY, 0]}>
                {part('pane', [paneW, paneH, 0.014], [0, 0, 0], frosted)}
                {part('bar', [0.008, paneH, 0.018], [0, 0, 0], bars)}
                {[-0.3, -0.1, 0.1, 0.3].map((t) => part(`bar${t}`, [paneW, 0.008, 0.018], [0, t * paneH, 0], bars))}
                {[-1, 1].map((face) => part(`panel${face}`, [paneW, foot * 0.62, 0.012], [0, -paneH / 2 - foot * 0.52, face * 0.026]))}
              </group>
            )
          })}
          {[-1, 1].map((face) => (
            <mesh key={face} position={[-leafW / 2 + 0.07, -0.08, face * 0.055]} material={bars} castShadow>
              <sphereGeometry args={[0.032, 16, 12]} />
            </mesh>
          ))}
        </group>
      </Hinged>
      {part('threshold', [width, 0.03, wallThickness + 0.06], [0, -height / 2 + 0.015, 0], mats.trim)}
    </group>
  )
}

/**
 * Every window and door in the building. The four materials are built once
 * here and shared, rather than per unit.
 */
export function OpeningsView({
  units,
  frame,
  curtains,
  night = false,
  rakes,
}: {
  units: OpeningUnit[]
  /** Heads of the windows that run up into a gable, by unit. */
  rakes?: Map<string, Rake>
  frame: FrameMaterial
  curtains?: boolean
  /** Lamps on inside: the glazing and the sheers glow. */
  night?: boolean
}) {
  const timber = useSolid(DOOR_SURFACE.wood)
  const slim = useSolid({ color: '#6B5544', roughness: 0.65, metalness: 0 })
  const metal = useSolid({ color: '#2E3134', roughness: 0.4, metalness: 0.5 })
  const bars = useSolid({ color: '#5E6A68', roughness: 0.6, metalness: 0.2 })
  const frosted = useSolid(
    { color: '#C3D3CD', roughness: 0.55, metalness: 0.05 },
    { transparent: true, opacity: 0.9, emissive: '#FFC68A', emissiveIntensity: night ? 0.4 : 0 },
  )
  const mats: UnitMaterials = {
    frame: useSolid(FRAME_SURFACE[frame]),
    leaf: useSolid(DOOR_SURFACE[frame]),
    // Pale sills belong to a rendered wall, not to upright boards.
    trim: useSolid(units.some((unit) => unit.loft) ? FRAME_SURFACE[frame] : TRIM_SURFACE),
    // Sheer: lit from both sides and seen against the glass, so it needs
    // some transparency or it reads as a painted board.
    curtain: useSolid(
      { color: '#F3EFE6', roughness: 0.95, metalness: 0 },
      {
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        emissive: '#FFD6A3',
        emissiveIntensity: night ? 0.62 : 0,
      },
    ),
    glass: useSolid(
      {
        color: GLASS_SURFACE.color,
        roughness: GLASS_SURFACE.roughness,
        metalness: GLASS_SURFACE.metalness,
      },
      {
        transparent: true,
        opacity: GLASS_SURFACE.opacity,
        // Glazing is mostly its reflection. A transparent material's
        // specular highlight is scaled by its alpha, so at this opacity the
        // sky barely registers without pushing the environment back up.
        envMapIntensity: 1.8,
        emissive: '#FFC68A',
        emissiveIntensity: night ? 0.2 : 0,
      },
    ),
  }

  return (
    <>
      {units.map((unit) => {
        if (unit.raked && unit.loft) return <GableGlazing key={unit.id} unit={unit} mats={mats} head={rakes?.get(unit.id)} />
        if (unit.raked) return <RakedWindow key={unit.id} unit={unit} mats={mats} head={rakes?.get(unit.id)} />
        if (unit.kind === 'window') {
          return <WindowUnit key={unit.id} unit={unit} mats={{ ...mats, ...(unit.timber && { frame: slim }), ...(unit.frosted && { glass: frosted }) }} curtains={curtains && unit.exterior && !unit.frosted} />
        }
        if (unit.sliding) {
          return (
            <SlidingDoorUnit key={unit.id} unit={unit} mats={mats} curtains={curtains} />
          )
        }
        if (unit.leaf) return <MaterialDoorUnit key={unit.id} unit={unit} mats={mats} metal={metal} night={night} />
        if (unit.glazed) return <GlazedDoorUnit key={unit.id} unit={unit} mats={mats} frosted={frosted} bars={bars} />
        if (unit.frosted) return <FrostedDoorUnit key={unit.id} unit={unit} mats={mats} frosted={frosted} />
        if (unit.double) return <DoubleDoorUnit key={unit.id} unit={unit} mats={mats} frosted={frosted} />
        if (unit.garage) return <GarageDoorUnit key={unit.id} unit={unit} mats={mats} />
        return <DoorUnit key={unit.id} unit={unit} mats={unit.timber ? { ...mats, leaf: timber } : mats} />
      })}
    </>
  )
}
