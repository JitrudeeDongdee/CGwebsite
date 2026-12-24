import type * as THREE from 'three'
import type { DrawFixture } from '../drawing/types'
import { LEVEL_HEIGHT, WALL_HEIGHT } from '../drawing/building3d'
import {
  STAIR_RISERS,
  stairPlan,
  type StairKind,
  type StairPoint,
} from '../drawing/stairs'

const RISER = LEVEL_HEIGHT / STAIR_RISERS
const RAIL_HEIGHT = 0.9
const TREAD = 0.05

type Vec3 = [number, number, number]

interface Finish {
  wood: THREE.Material
  steel: THREE.Material
}

/** A bar from one point to another, however it slopes. */
function Bar({
  from,
  to,
  thick,
  tall,
  material,
}: {
  from: Vec3
  to: Vec3
  thick: number
  tall: number
  material: THREE.Material
}) {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const dz = to[2] - from[2]
  const length = Math.hypot(dx, dy, dz)
  if (length < 1e-6) return null
  return (
    <mesh
      position={[(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2]}
      rotation={[-Math.asin(dy / length), Math.atan2(dx, dz), 0, 'YXZ']}
      material={material}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[thick, tall, length]} />
    </mesh>
  )
}

/** A handrail on posts between two points at foot level. */
function Rail({ from, to, wood, steel }: { from: Vec3; to: Vec3 } & Finish) {
  const run = Math.hypot(to[0] - from[0], to[2] - from[2])
  const bays = Math.max(1, Math.round(run / 0.55))
  const lift = (p: Vec3, by: number): Vec3 => [p[0], p[1] + by, p[2]]
  return (
    <>
      <Bar from={lift(from, RAIL_HEIGHT)} to={lift(to, RAIL_HEIGHT)} thick={0.05} tall={0.05} material={wood} />
      <Bar from={lift(from, RAIL_HEIGHT / 2)} to={lift(to, RAIL_HEIGHT / 2)} thick={0.02} tall={0.02} material={steel} />
      {Array.from({ length: bays + 1 }, (_, i) => {
        const t = i / bays
        const at = (k: 0 | 1 | 2) => from[k] + (to[k] - from[k]) * t
        return (
          <mesh key={i} position={[at(0), at(1) + RAIL_HEIGHT / 2, at(2)]} material={steel} castShadow>
            <boxGeometry args={[0.03, RAIL_HEIGHT, 0.03]} />
          </mesh>
        )
      })}
    </>
  )
}

/**
 * Open timber treads on steel stringers.
 *
 * `open` is whether there is a storey above to come out on. Without one the
 * top of the flight would stick up through the roof, so whatever does not fit
 * under the ceiling is left off.
 */
export function Stairs({
  fixture,
  open,
  wood,
  steel,
}: { fixture: DrawFixture; open: boolean } & Finish) {
  const { width: w, depth: d } = fixture
  const plan = stairPlan(fixture.kind as StairKind, w, d)
  const ceiling = open ? Infinity : WALL_HEIGHT
  // Pulled in from the edge, so nothing pokes out of the footprint.
  const inset = (p: StairPoint, drop = 0): Vec3 => [
    p.x - Math.sign(p.x) * 0.03,
    p.step * RISER - drop,
    p.y - Math.sign(p.y) * 0.03,
  ]

  return (
    <>
      {plan.treads
        .filter((tread) => tread.step * RISER <= ceiling)
        .map((tread) => (
          <mesh
            key={tread.step}
            position={[tread.x, tread.step * RISER - TREAD / 2, tread.y]}
            material={wood}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[tread.width, TREAD, tread.depth]} />
          </mesh>
        ))}
      {plan.stringers
        .filter(([, top]) => top.step * RISER <= ceiling)
        .map(([from, to], i) => (
          <Bar key={i} from={inset(from, 0.14)} to={inset(to, 0.14)} thick={0.04} tall={0.2} material={steel} />
        ))}
      {plan.rails
        .filter(([, top]) => top.step * RISER + RAIL_HEIGHT <= ceiling)
        .map(([from, to], i) => (
          <Rail key={i} from={inset(from)} to={inset(to)} wood={wood} steel={steel} />
        ))}
      {plan.treads
        .filter((tread) => tread.landing)
        .flatMap((tread) =>
          [-1, 1].flatMap((sx) =>
            [-1, 1].map((sy) => (
              <mesh
                key={`${sx}${sy}`}
                position={[
                  tread.x + sx * (tread.width / 2 - 0.05),
                  (tread.step * RISER - TREAD) / 2,
                  tread.y + sy * (tread.depth / 2 - 0.05),
                ]}
                material={steel}
                castShadow
              >
                <boxGeometry args={[0.06, tread.step * RISER - TREAD, 0.06]} />
              </mesh>
            )),
          ),
        )}
    </>
  )
}

/** The guard rail round the opening upstairs, left open where you step off. */
export function StairwellRail({ fixture, wood, steel }: { fixture: DrawFixture } & Finish) {
  const { outline, arrival } = stairPlan(fixture.kind as StairKind, fixture.width, fixture.depth)
  return (
    <>
      {outline.map((from, i) => {
        if (i === arrival) return null
        const to = outline[(i + 1) % outline.length]
        return <Rail key={i} from={[from.x, 0, from.y]} to={[to.x, 0, to.y]} wood={wood} steel={steel} />
      })}
    </>
  )
}
