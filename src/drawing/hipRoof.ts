import { sidesOf, visible, without, type Flat, type Side } from './crossRoof'
import { isBalcony } from './fixtures'
import { pointInPolygon } from './rooms'
import type { DrawFixture, Point } from './types'
import type { RoofBounds } from './roof'

/**
 * A hipped roof over a storey that is not a plain box: an L, a T, a U.
 *
 * The outline is covered with the largest rectangles that fit in it, each gets
 * a hipped roof of the same pitch, and each roof is trimmed wherever another
 * stands higher. With one pitch and one eaves height, the valleys and the
 * smaller hips fall out of that by themselves.
 */

const NEAR = 0.05

/** The eaves shelter a balcony up to this deep; a deeper one gets the roof out over it. */
const SHELTERED = 1.2

type V3 = [number, number, number]

/** The rectangles to roof, or null where one over the whole storey will do. */
export function hipParts(
  outline: Point[] | null,
  fixtures: DrawFixture[],
  /** The storey below: a terrace on top of it stays open to the sky. */
  below?: Point[] | null,
): RoofBounds[] | null {
  if (!outline) return null
  const upright = outline.every((p, i) => {
    const q = outline[(i + 1) % outline.length]
    return Math.abs(p.x - q.x) < 1e-3 || Math.abs(p.y - q.y) < 1e-3
  })
  if (!upright) return null

  const over = fixtures
    .filter((f) => isBalcony(f.kind) && f.kind !== 'canopy' && f.kind !== 'veranda' && f.kind !== 'porch' && f.depth > SHELTERED && !(below && pointInPolygon(f, below)))
    .map((f): RoofBounds => {
      const turned = Math.abs(Math.sin(f.rotation)) > 0.7
      const [w, d] = turned ? [f.depth / 2, f.width / 2] : [f.width / 2, f.depth / 2]
      return { minX: f.x - w, maxX: f.x + w, minZ: f.y - d, maxZ: f.y + d }
    })

  /** Lines nearer than a wall's thickness are the same line: the first wins. */
  const lines = (values: number[]) =>
    values.reduce<number[]>((kept, v) => (kept.some((k) => Math.abs(k - v) < 0.3) ? kept : [...kept, v]), []).sort((a, b) => a - b)
  const xs = lines([...outline.map((p) => p.x), ...over.flatMap((o) => [o.minX, o.maxX])])
  const zs = lines([...outline.map((p) => p.y), ...over.flatMap((o) => [o.minZ, o.maxZ])])

  const roofed = xs.slice(1).map((x, i) =>
    zs.slice(1).map((z, j) => {
      const mid = { x: (xs[i] + x) / 2, y: (zs[j] + z) / 2 }
      return (
        pointInPolygon(mid, outline) ||
        over.some((o) => mid.x > o.minX && mid.x < o.maxX && mid.y > o.minZ && mid.y < o.maxZ)
      )
    }),
  )
  const cells = roofed.flat()
  if (cells.length === 0 || cells.every(Boolean)) return null

  const full = (i0: number, i1: number, j0: number, j1: number) =>
    i0 >= 0 && j0 >= 0 && i1 < xs.length && j1 < zs.length &&
    roofed.slice(i0, i1).every((column) => column.slice(j0, j1).every(Boolean))
  const parts: RoofBounds[] = []
  for (let i0 = 0; i0 < xs.length; i0++) {
    for (let i1 = i0 + 1; i1 < xs.length; i1++) {
      for (let j0 = 0; j0 < zs.length; j0++) {
        for (let j1 = j0 + 1; j1 < zs.length; j1++) {
          if (!full(i0, i1, j0, j1)) continue
          // Only the ones that cannot grow any way.
          if (full(i0 - 1, i1, j0, j1) || full(i0, i1 + 1, j0, j1) || full(i0, i1, j0 - 1, j1) || full(i0, i1, j0, j1 + 1)) continue
          parts.push({ minX: xs[i0], maxX: xs[i1], minZ: zs[j0], maxZ: zs[j1] })
        }
      }
    }
  }
  return parts
}

export interface HipRoof {
  slopes: { along: 'x' | 'z'; points: V3[] }[]
  edges: [V3, V3][]
  apex: number
}

export function hipRoof(
  parts: RoofBounds[],
  { eaves, slope, overhang }: { eaves: number; slope: number; overhang: number },
): HipRoof {
  const made = parts.map(({ minX, maxX, minZ, maxZ }) => {
    const [x0, x1, z0, z1] = [minX - overhang, maxX + overhang, minZ - overhang, maxZ + overhang]
    const whole: Flat[] = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
    // How far in from each wall, in the order of the edges of `whole`.
    const heights: Side[] = [
      (_, z) => eaves + slope * (z - minZ),
      (x) => eaves + slope * (maxX - x),
      (_, z) => eaves + slope * (maxZ - z),
      (x) => eaves + slope * (x - minX),
    ]
    return { whole, heights, top: eaves + (slope * Math.min(maxX - minX, maxZ - minZ)) / 2 }
  })

  const slopes: HipRoof['slopes'] = []
  const edges: HipRoof['edges'] = []
  made.forEach(({ whole, heights }, index) => {
    heights.forEach((height, side) => {
      const at = ([x, z]: Flat): V3 => [x, height(x, z), z]
      /** Where each other roof stands higher. Two on one plane: the earlier keeps it. */
      const hidden = made.flatMap((other, k) => {
        if (k === index) return []
        const give = k < index ? 1e-6 : -1e-6
        return [[
          ...sidesOf(other.whole).map<Side>((inside) => (u, v) => inside(u, v) + 1e-6),
          ...other.heights.map<Side>((theirs) => (u, v) => theirs(u, v) - height(u, v) + give),
        ]]
      })

      // This side is where its own plane is the lowest of the four.
      const above = heights.filter((_, i) => i !== side).map<Side>((other) => (u, v) => height(u, v) - other(u, v))
      let pieces = [whole]
      for (const cut of above) pieces = pieces.flatMap((piece) => without(piece, [cut]))
      for (const region of hidden) pieces = pieces.flatMap((piece) => without(piece, region))
      for (const piece of pieces) slopes.push({ along: side % 2 === 0 ? 'x' : 'z', points: piece.map(at) })

      let runs: [Flat, Flat][] = [[whole[side], whole[(side + 1) % 4]]]
      for (const region of hidden) runs = runs.flatMap(([a, b]) => visible(a, b, region))
      for (const [a, b] of runs) if (Math.hypot(a[0] - b[0], a[1] - b[1]) > NEAR) edges.push([at(a), at(b)])
    })
  })
  return { slopes, edges, apex: Math.max(...made.map((one) => one.top)) }
}
