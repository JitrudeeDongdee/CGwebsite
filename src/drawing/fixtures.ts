import type { DrawFixture, FixtureKind, Point } from './types'

/**
 * What sort of thing a piece is. The menu lists them by room instead: see
 * `ui/pieceSearch.ts`.
 *
 * `furniture` and `electronics` are deliberately the SAME split the shop uses
 * on the rest of the site (`ProductCategory`), so a customer meets one idea of
 * what a sofa is and what a fridge is wherever they are. The other two have no
 * counterpart in the shop — nobody buys a structural column or a WC off the
 * products page — so they are the designer's own.
 */
export type FixtureGroup = 'furniture' | 'electronics' | 'sanitary' | 'structure' | 'outdoor' | 'garden' | 'stairs'

export interface FixtureSpec {
  kind: FixtureKind
  labelKey: string
  /** Metres, at zero rotation: width runs along x, depth along y. */
  width: number
  depth: number
  /** Columns are structural and draw solid; furniture draws as an outline. */
  solid: boolean
  group: FixtureGroup
  /** No longer offered in the menu, but a plan saved with one still shows it. */
  retired?: boolean
}

/** Real-world sizes so the plan stays to scale. */
export const FIXTURE_CATALOG: FixtureSpec[] = [
  { kind: 'column', labelKey: 'fixtures.column', width: 0.2, depth: 0.2, solid: true, group: 'structure' },
  { kind: 'bedDouble', labelKey: 'fixtures.bedDouble', width: 1.6, depth: 2.0, solid: false, group: 'furniture' },
  { kind: 'bedSingle', labelKey: 'fixtures.bedSingle', width: 1.0, depth: 2.0, solid: false, group: 'furniture', retired: true },
  { kind: 'sofa', labelKey: 'fixtures.sofa', width: 2.0, depth: 0.85, solid: false, group: 'furniture' },
  { kind: 'table', labelKey: 'fixtures.table', width: 1.4, depth: 0.8, solid: false, group: 'furniture' },
  // A built-in kitchen run is sold as furniture on the products page, so it
  // is filed as furniture here too rather than invented into its own group.
  { kind: 'kitchen', labelKey: 'fixtures.kitchen', width: 2.4, depth: 0.6, solid: false, group: 'furniture' },
  { kind: 'toilet', labelKey: 'fixtures.toilet', width: 0.4, depth: 0.7, solid: false, group: 'sanitary' },
  { kind: 'sink', labelKey: 'fixtures.sink', width: 0.5, depth: 0.45, solid: false, group: 'sanitary' },
  // Added 2026-11-12 for the 12 m cabin sample, which needed every one of
  // these. Sizes are the real article, as above.
  { kind: 'sofaL', labelKey: 'fixtures.sofaL', width: 2.6, depth: 1.7, solid: false, group: 'furniture' },
  { kind: 'coffeeTable', labelKey: 'fixtures.coffeeTable', width: 1, depth: 0.6, solid: false, group: 'furniture' },
  { kind: 'diningRound', labelKey: 'fixtures.diningRound', width: 1.4, depth: 1.4, solid: false, group: 'furniture', retired: true },
  { kind: 'chair', labelKey: 'fixtures.chair', width: 0.5, depth: 0.5, solid: false, group: 'furniture' },
  { kind: 'fridge', labelKey: 'fixtures.fridge', width: 0.6, depth: 0.65, solid: false, group: 'electronics' },
  { kind: 'wardrobe', labelKey: 'fixtures.wardrobe', width: 1, depth: 0.6, solid: false, group: 'furniture' },
  { kind: 'nightstand', labelKey: 'fixtures.nightstand', width: 0.45, depth: 0.4, solid: false, group: 'furniture' },
  { kind: 'shower', labelKey: 'fixtures.shower', width: 0.9, depth: 0.9, solid: false, group: 'sanitary' },
  { kind: 'tv', labelKey: 'fixtures.tv', width: 1.4, depth: 0.4, solid: false, group: 'electronics' },
  // The terrace in the reference render: folding chairs round a fire pit.
  { kind: 'campChair', labelKey: 'fixtures.campChair', width: 0.7, depth: 0.7, solid: false, group: 'outdoor', retired: true },
  { kind: 'firePit', labelKey: 'fixtures.firePit', width: 0.9, depth: 0.9, solid: false, group: 'outdoor', retired: true },
  // What stands round the owner's reference photos of a modern house.
  { kind: 'pool', labelKey: 'fixtures.pool', width: 8, depth: 4, solid: false, group: 'garden' },
  { kind: 'patio', labelKey: 'fixtures.patio', width: 4, depth: 3, solid: false, group: 'garden' },
  { kind: 'deck', labelKey: 'fixtures.deck', width: 4, depth: 2.4, solid: false, group: 'garden' },
  { kind: 'steppingStones', labelKey: 'fixtures.steppingStones', width: 1.1, depth: 4, solid: false, group: 'garden' },
  { kind: 'hedge', labelKey: 'fixtures.hedge', width: 3, depth: 0.7, solid: false, group: 'garden' },
  { kind: 'shrub', labelKey: 'fixtures.shrub', width: 0.8, depth: 0.8, solid: false, group: 'garden' },
  { kind: 'grassClump', labelKey: 'fixtures.grassClump', width: 0.9, depth: 0.9, solid: false, group: 'garden' },
  { kind: 'planterBed', labelKey: 'fixtures.planterBed', width: 3, depth: 0.9, solid: false, group: 'garden' },
  { kind: 'tree', labelKey: 'fixtures.tree', width: 2.4, depth: 2.4, solid: false, group: 'garden' },
  { kind: 'gardenLight', labelKey: 'fixtures.gardenLight', width: 0.25, depth: 0.25, solid: false, group: 'garden' },
  { kind: 'fencePanel', labelKey: 'fixtures.fencePanel', width: 2.4, depth: 0.12, solid: false, group: 'garden' },
  { kind: 'lounger', labelKey: 'fixtures.lounger', width: 0.7, depth: 1.95, solid: false, group: 'outdoor' },
  { kind: 'outdoorSofa', labelKey: 'fixtures.outdoorSofa', width: 2.1, depth: 0.85, solid: false, group: 'outdoor' },
  { kind: 'outdoorChair', labelKey: 'fixtures.outdoorChair', width: 0.8, depth: 0.8, solid: false, group: 'outdoor' },
  { kind: 'outdoorTable', labelKey: 'fixtures.outdoorTable', width: 1.2, depth: 0.65, solid: false, group: 'outdoor' },
  { kind: 'outdoorDining', labelKey: 'fixtures.outdoorDining', width: 2.2, depth: 1.9, solid: false, group: 'outdoor' },
  { kind: 'bbq', labelKey: 'fixtures.bbq', width: 1.4, depth: 0.6, solid: false, group: 'outdoor' },
  { kind: 'solar', labelKey: 'fixtures.solar', width: 3.4, depth: 1.75, solid: false, group: 'electronics' },
  { kind: 'acUnit', labelKey: 'fixtures.acUnit', width: 0.9, depth: 0.35, solid: false, group: 'electronics' },
  { kind: 'diningSet', labelKey: 'fixtures.diningSet', width: 2.2, depth: 1.9, solid: false, group: 'furniture' },
  { kind: 'island', labelKey: 'fixtures.island', width: 2, depth: 1.3, solid: false, group: 'furniture' },
  { kind: 'rug', labelKey: 'fixtures.rug', width: 2.6, depth: 1.8, solid: false, group: 'furniture' },
  { kind: 'plantPot', labelKey: 'fixtures.plantPot', width: 0.6, depth: 0.6, solid: false, group: 'furniture' },
  { kind: 'floorLamp', labelKey: 'fixtures.floorLamp', width: 0.45, depth: 0.45, solid: false, group: 'furniture' },
  // Indoors, after the furnished floor plan the owner sent.
  { kind: 'armchair', labelKey: 'fixtures.armchair', width: 0.8, depth: 0.8, solid: false, group: 'furniture' },
  { kind: 'counter', labelKey: 'fixtures.counter', width: 1.2, depth: 0.6, solid: false, group: 'furniture' },
  { kind: 'desk', labelKey: 'fixtures.desk', width: 1.2, depth: 1, solid: false, group: 'furniture' },
  { kind: 'shelf', labelKey: 'fixtures.shelf', width: 1.2, depth: 0.4, solid: false, group: 'furniture' },
  { kind: 'closet', labelKey: 'fixtures.closet', width: 1.6, depth: 0.55, solid: false, group: 'furniture' },
  { kind: 'vanityScreen', labelKey: 'fixtures.vanityScreen', width: 1.4, depth: 0.6, solid: false, group: 'sanitary' },
  { kind: 'showerOpen', labelKey: 'fixtures.showerOpen', width: 1, depth: 1.3, solid: false, group: 'sanitary' },
  { kind: 'vanity', labelKey: 'fixtures.vanity', width: 1, depth: 0.5, solid: false, group: 'sanitary' },
  { kind: 'bathtub', labelKey: 'fixtures.bathtub', width: 1.7, depth: 0.75, solid: false, group: 'sanitary' },
  // For the Japanese house. Tatami comes in mats of 0.9 x 1.8: four and a half of them here.
  { kind: 'tatami', labelKey: 'fixtures.tatami', width: 2.7, depth: 2.7, solid: false, group: 'furniture' },
  { kind: 'floorTable', labelKey: 'fixtures.floorTable', width: 1.6, depth: 1.5, solid: false, group: 'furniture' },
  { kind: 'shoeCabinet', labelKey: 'fixtures.shoeCabinet', width: 1, depth: 0.38, solid: false, group: 'furniture' },
  { kind: 'washer', labelKey: 'fixtures.washer', width: 0.6, depth: 0.6, solid: false, group: 'electronics' },
  { kind: 'deckBench', labelKey: 'fixtures.deckBench', width: 2.4, depth: 1.2, solid: false, group: 'outdoor' },
  { kind: 'woodStove', labelKey: 'fixtures.woodStove', width: 0.9, depth: 0.9, solid: false, group: 'furniture' },
  { kind: 'firewood', labelKey: 'fixtures.firewood', width: 0.6, depth: 0.35, solid: false, group: 'furniture' },
  { kind: 'lowShelf', labelKey: 'fixtures.lowShelf', width: 1.2, depth: 0.35, solid: false, group: 'furniture' },
  { kind: 'wallArt', labelKey: 'fixtures.wallArt', width: 1.2, depth: 0.1, solid: false, group: 'furniture' },
  { kind: 'deckChair', labelKey: 'fixtures.deckChair', width: 0.65, depth: 0.8, solid: false, group: 'outdoor' },
  { kind: 'palm', labelKey: 'fixtures.palm', width: 2.4, depth: 2.4, solid: false, group: 'garden' },
  { kind: 'flowerClump', labelKey: 'fixtures.flowerClump', width: 0.9, depth: 0.9, solid: false, group: 'garden' },
  { kind: 'roundTables', labelKey: 'fixtures.roundTables', width: 1.3, depth: 0.9, solid: false, group: 'furniture' },
  { kind: 'sideTable', labelKey: 'fixtures.sideTable', width: 0.45, depth: 0.45, solid: false, group: 'furniture' },
  { kind: 'litShelf', labelKey: 'fixtures.litShelf', width: 2.4, depth: 0.4, solid: false, group: 'furniture' },
  { kind: 'mediaWall', labelKey: 'fixtures.mediaWall', width: 3.2, depth: 0.4, solid: false, group: 'furniture' },
  { kind: 'closetIsland', labelKey: 'fixtures.closetIsland', width: 1.2, depth: 0.6, solid: false, group: 'furniture' },
  { kind: 'bench', labelKey: 'fixtures.bench', width: 1.3, depth: 0.45, solid: false, group: 'furniture' },
  { kind: 'pendant', labelKey: 'fixtures.pendant', width: 1.2, depth: 0.3, solid: false, group: 'electronics' },
  { kind: 'dressingTable', labelKey: 'fixtures.dressingTable', width: 1.1, depth: 0.85, solid: false, group: 'furniture' },
  { kind: 'ovalTub', labelKey: 'fixtures.ovalTub', width: 1.7, depth: 0.8, solid: false, group: 'sanitary' },
  { kind: 'officeChair', labelKey: 'fixtures.officeChair', width: 0.65, depth: 0.65, solid: false, group: 'furniture' },
  { kind: 'dogBrown', labelKey: 'fixtures.dogBrown', width: 0.4, depth: 0.68, solid: false, group: 'outdoor' },
  { kind: 'dogBlack', labelKey: 'fixtures.dogBlack', width: 0.42, depth: 0.72, solid: false, group: 'outdoor' },
  { kind: 'dogSpotted', labelKey: 'fixtures.dogSpotted', width: 0.38, depth: 0.64, solid: false, group: 'outdoor' },
  { kind: 'dogRunning', labelKey: 'fixtures.dogRunning', width: 3, depth: 2, solid: false, group: 'outdoor' },
  { kind: 'dogPlaying', labelKey: 'fixtures.dogPlaying', width: 0.42, depth: 0.86, solid: false, group: 'outdoor' },
  // Set against the outside of a wall, on the storey they open off.
  { kind: 'balcony', labelKey: 'fixtures.balcony', width: 3, depth: 1.2, solid: false, group: 'structure' },
  { kind: 'balconyFrame', labelKey: 'fixtures.balconyFrame', width: 4, depth: 1.2, solid: false, group: 'structure' },
  { kind: 'balconyWood', labelKey: 'fixtures.balconyWood', width: 3, depth: 1.5, solid: false, group: 'structure' },
  { kind: 'balconyRail', labelKey: 'fixtures.balconyRail', width: 3, depth: 1.5, solid: false, group: 'structure' },
  { kind: 'canopy', labelKey: 'fixtures.canopy', width: 4, depth: 0.8, solid: false, group: 'structure' },
  { kind: 'veranda', labelKey: 'fixtures.veranda', width: 5, depth: 2.6, solid: false, group: 'structure' },
  { kind: 'porch', labelKey: 'fixtures.porch', width: 4.4, depth: 1.7, solid: false, group: 'structure' },
  { kind: 'skylight', labelKey: 'fixtures.skylight', width: 0.8, depth: 0.7, solid: false, group: 'structure' },
  { kind: 'chimney', labelKey: 'fixtures.chimney', width: 0.55, depth: 0.55, solid: false, group: 'structure' },
  // 0.9 m wide with a 25 cm going, 16 risers to the next floor.
  { kind: 'stairStraight', labelKey: 'stairs.straight', width: 0.9, depth: 3.75, solid: false, group: 'stairs', retired: true },
  { kind: 'stairL', labelKey: 'stairs.l', width: 2.65, depth: 2.65, solid: false, group: 'stairs', retired: true },
  { kind: 'stairU', labelKey: 'stairs.u', width: 1.9, depth: 2.65, solid: false, group: 'stairs' },
  // Not furniture: an area with no floor, cut out of the room it sits in.
  { kind: 'floorVoid', labelKey: 'fixtures.floorVoid', width: 2, depth: 2, solid: false, group: 'structure' },
]

/** Part of the house rather than something standing in it. */
export function isBalcony(kind: FixtureKind): boolean {
  return ['balcony', 'balconyFrame', 'balconyWood', 'balconyRail', 'canopy', 'veranda', 'porch'].includes(kind)
}

/** Chairs down each side of a dining table, and stools at an island. */
export const seatsAlong = (width: number) => Math.max(1, Math.round(width / 0.7))
export const stoolsAlong = (width: number) => Math.max(1, Math.round(width / 0.52))

/** Centres of `count` things sharing a length equally, about zero. */
export function spread(count: number, length: number): number[] {
  return Array.from({ length: count }, (_, i) => ((i + 0.5) / count - 0.5) * length)
}

/** Where things stand along a kitchen run, about its middle: one answer for the plan and the 3D. */
export function kitchenRun(width: number) {
  const oven = Math.min(0.6, width * 0.4)
  const hob = -width * 0.24
  const from = hob + oven / 2
  const fronts = Math.max(2, Math.round((width / 2 - from) / 0.5))
  const front = (width / 2 - from) / fronts
  // Drawers stand next to the oven, the sink over the doors after them.
  const doors = from + front
  const sink = { x: (doors + width / 2) / 2, w: Math.min(0.56, width / 2 - doors - 0.08) }
  return { oven, hob, from, front, doors, doorCount: fronts - 1, sink }
}

/** The bowl in a counter with nothing else on it. */
export const counterSink = (width: number) => Math.min(0.56, width * 0.5)

/** Framed prints side by side on a stretch of wall. */
export const framesAlong = (width: number) => Math.max(1, Math.round(width / 0.65))

/** Lamps hanging in a row. */
export const lampsAlong = (width: number) => Math.max(1, Math.round(width / 0.42))

/** The two tops of a pair of round tables: middle and radius. The first stands higher. */
export function roundPair(width: number, depth: number) {
  const [r1, r2] = [Math.min(depth * 0.47, width * 0.33), Math.min(depth * 0.35, width * 0.24)]
  return [
    { x: -width / 2 + r1, y: -depth / 2 + r1, r: r1 },
    { x: width / 2 - r2, y: depth / 2 - r2, r: r2 },
  ]
}

/** Logs heaped in a rack of this width: middles and radii seen from the front. */
export function firewoodStack(width: number) {
  const r = 0.05
  const inside = width - 0.06
  const across = Math.max(1, Math.floor(inside / (r * 2)))
  const step = inside / across
  const rows = 6
  const logs = Array.from({ length: rows }, (_, row) =>
    spread(across - (row % 2), inside - (row % 2) * step).map((x, i) => {
      // No two alike, and the same every time.
      const odd = Math.abs(Math.sin(row * 12.9 + i * 78.2)) % 1
      return { x, y: r + row * r * 1.76, r: r * (0.84 + odd * 0.16), out: (odd - 0.5) * 0.03 }
    }),
  ).flat()
  return { high: 0.72, logs }
}

/** Posts along the front of a veranda, one at each end. */
export const verandaPosts = (width: number) => Math.max(2, Math.round(width / 3) + 1)

/** The railing along the front of a porch, either side of the way in: [middle, length]. */
export function porchRails(width: number): [number, number][] {
  const [from, to] = [-width * 0.125, width * 0.2]
  const edge = width / 2 - 0.1
  return ([[-edge, from], [to, edge]] as const).filter(([a, b]) => b - a > 0.15).map(([a, b]) => [(a + b) / 2, b - a])
}

/** Slabs laid across a path, 60 cm apart: a stride. */
export function stoneRun(depth: number): { count: number; pitch: number; slab: number } {
  const count = Math.max(1, Math.round(depth / 0.6))
  const pitch = depth / count
  return { count, pitch, slab: pitch * 0.72 }
}

/** Cushions down each long side of a low table. */
export const cushionsAlong = (width: number) => Math.max(1, Math.round((width * 0.75) / 0.6))

export interface Mat {
  x: number
  y: number
  w: number
  d: number
}

/**
 * Tatami laid over an area, in half-mat squares of about 90 cm. A square of
 * three by three is laid the traditional way, four mats turning round a half
 * one; anything else in rows with the joints staggered.
 */
export function tatamiMats(width: number, depth: number): Mat[] {
  const across = Math.max(1, Math.round(width / 0.9))
  const down = Math.max(1, Math.round(depth / 0.9))
  const cells: [number, number, number, number][] = []
  if (across === 3 && down === 3) {
    cells.push([0, 0, 2, 1], [2, 0, 1, 2], [1, 2, 2, 1], [0, 1, 1, 2], [1, 1, 1, 1])
  } else if (across === 1) {
    for (let y = 0; y < down; y += 2) cells.push([0, y, 1, Math.min(2, down - y)])
  } else {
    for (let y = 0; y < down; y++) {
      let x = 0
      if (y % 2) cells.push([x++, y, 1, 1])
      for (; x < across; x += 2) cells.push([x, y, Math.min(2, across - x), 1])
    }
  }
  const [cw, cd] = [width / across, depth / down]
  return cells.map(([x, y, w, d]) => ({
    x: -width / 2 + (x + w / 2) * cw,
    y: -depth / 2 + (y + d / 2) * cd,
    w: w * cw,
    d: d * cd,
  }))
}

/** Panels of about 1.13 x 1.75 m. */
export function solarGrid(width: number, depth: number): { across: number; down: number } {
  return {
    across: Math.max(1, Math.round(width / 1.13)),
    down: Math.max(1, Math.round(depth / 1.75)),
  }
}

/**
 * Lies flat, with other things standing on it: drawn first, picked last.
 * Solar panels too: they are on the roof, over the rooms of the storey below.
 */
export function isGroundCover(kind: FixtureKind): boolean {
  return kind === 'patio' || kind === 'deck' || kind === 'rug' || kind === 'tatami' || kind === 'steppingStones' || kind === 'solar'
}

export function fixtureSpec(kind: FixtureKind): FixtureSpec {
  return FIXTURE_CATALOG.find((item) => item.kind === kind) ?? FIXTURE_CATALOG[0]
}

/**
 * Nearest fixture whose footprint contains the point, for click targeting.
 * Tested in the fixture's own rotated frame so a turned sofa still hits. A
 * patio or rug only answers where nothing stands on it.
 */
export function findFixtureAt(fixtures: DrawFixture[], point: Point): DrawFixture | null {
  let cover: DrawFixture | null = null
  // Later fixtures draw on top, so hit-test them first.
  for (let i = fixtures.length - 1; i >= 0; i--) {
    const fixture = fixtures[i]
    const dx = point.x - fixture.x
    const dy = point.y - fixture.y
    const cos = Math.cos(-fixture.rotation)
    const sin = Math.sin(-fixture.rotation)
    const localX = dx * cos - dy * sin
    const localY = dx * sin + dy * cos

    if (
      Math.abs(localX) <= fixture.width / 2 &&
      Math.abs(localY) <= fixture.depth / 2
    ) {
      if (!isGroundCover(fixture.kind)) return fixture
      cover ??= fixture
    }
  }
  return cover
}

/** Panels stand on the roof, and so does an air-con unit on the top storey if the roof is flat. */
export function isOnRoof(kind: FixtureKind, topStorey: boolean, flat: boolean): boolean {
  return kind === 'solar' || ((kind === 'skylight' || kind === 'chimney') && topStorey) || (kind === 'acUnit' && flat && topStorey)
}
