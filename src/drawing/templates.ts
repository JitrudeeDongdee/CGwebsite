import type {
  DrawFixture,
  DrawingState,
  DrawNode,
  DrawOpening,
  DrawRoomLabel,
  DrawWall,
  FixtureKind,
  OpeningKind,
  WallFinish,
} from './types'
import { fixtureSpec } from './fixtures'
import { JAPANESE, SMALL_PORCH, SMALL_PORCH_NARROW, SMALL_PORCH_WIDE, TIMBER_LOFT, TROPICAL, type HouseFinish } from './houseStyle'
import { distanceToSegment } from './geometry'

export interface PlanTemplate {
  id: string
  /** i18n key for the display name. */
  nameKey: string
  /** Overall footprint in metres, shown on the card. */
  width: number
  depth: number
  /** Rooms the layout is meant to produce — asserted by the template tests. */
  expectedRooms: number
  /** Doors + windows the layout should place — asserted by the tests too. */
  expectedOpenings: number
  /** Applied to the 3D view when this plan is loaded, where it has one. */
  finish?: HouseFinish
  build: () => DrawingState
  /** The storey above, drawn to the same origin. */
  buildUpper?: () => DrawingState
}

/** Every storey of a sample plan, ground floor first. */
export function templateFloors(template: PlanTemplate): DrawingState[] {
  return template.buildUpper ? [template.build(), template.buildUpper()] : [template.build()]
}

/** The first piece of this kind in a house, and the storey it stands on. */
export function fixturePlace(floors: DrawingState[], kind: string): { level: number; fixture: DrawFixture } | null {
  for (const [level, { fixtures }] of floors.entries()) {
    const fixture = fixtures.find((one) => one.kind === kind)
    if (fixture) return { level, fixture }
  }
  return null
}

/** A door or window authored by the point on the wall it sits at. */
interface OpeningSpec {
  x: number
  y: number
  width: number
  kind: OpeningKind
  /** Glazed to the floor, as the reference cabin's long elevations are. */
  tall?: boolean
  /** Two glazed panes on a track. */
  sliding?: boolean
  /** Glazed wall to wall, resolved against the wall it lands on. */
  fullWall?: boolean
  garage?: boolean
  height?: number
  sill?: number
  /** Runs on up into the gable above. */
  raked?: boolean
  /** A timber leaf, whatever the frames are. */
  timber?: boolean
  /** A pair of glazed leaves. */
  double?: boolean
  /** One wide leaf with two tall panes. */
  glazed?: boolean
  /** For a wet room: a glass door in a slim metal frame, or a window with no curtain. */
  frosted?: boolean
  /** A hole with nothing in it. */
  open?: boolean
}

interface Spec {
  width: number
  depth: number
  /**
   * Outer walls, for a shape that is not the plain width x depth rectangle.
   * Same coordinates as the partitions, so storeys of different outlines line
   * up when they share a width and depth.
   */
  outline?: [number, number, number, number][]
  /** Interior partitions as [x1, y1, x2, y2] in footprint-local metres. */
  partitions: [number, number, number, number][]
  /** Doors and windows, positioned in footprint-local metres. */
  openings?: OpeningSpec[]
  /**
   * One end left out of the shell, for a bay that is roofed but not walled —
   * a covered porch. Leaving the wall out (rather than putting a wide opening
   * in it) keeps the bay out of the room list, so its floor is not counted as
   * living area or priced as one; the roof still spans it, because the roof
   * follows the corner NODES, which are still there.
   */
  openEnd?: 'left' | 'right'
  /**
   * Furniture and columns beyond the automatic junction columns. `width` and
   * `depth` override the catalogue size for a piece that is built to fit —
   * a kitchen run along a short wall, say.
   */
  furniture?: {
    kind: FixtureKind
    x: number
    y: number
    rotation?: number
    width?: number
    depth?: number
  }[]
  /** Walls finished unlike the rest of the house, each named by a point on it. */
  finishes?: { x: number; y: number; finish: WallFinish }[]
  /** Room names, stamped at a point inside the room they name. */
  labels?: { x: number; y: number; nameKey: string }[]
}

type Segment = [number, number, number, number]

const EPSILON = 1e-6

function isBetween(value: number, a: number, b: number): boolean {
  return value > Math.min(a, b) + EPSILON && value < Math.max(a, b) - EPSILON
}

/** Whether `p` lies on segment `s`, strictly between its endpoints. */
function pointSplitsSegment(px: number, py: number, [x1, y1, x2, y2]: Segment): boolean {
  const cross = (px - x1) * (y2 - y1) - (py - y1) * (x2 - x1)
  if (Math.abs(cross) > EPSILON) return false
  return isBetween(px, x1, x2) || isBetween(py, y1, y2)
}

/**
 * Splits segments wherever another segment's endpoint lands in the middle of
 * them. Without this a partition that meets the middle of another wall just
 * stops next to it, sharing no corner, and the two never enclose a room.
 *
 * Only endpoint-on-segment junctions are handled — templates are authored
 * data, so partitions are written to meet at endpoints rather than cross.
 */
function planarize(segments: Segment[]): Segment[] {
  const points: [number, number][] = []
  for (const [x1, y1, x2, y2] of segments) {
    points.push([x1, y1], [x2, y2])
  }

  const result: Segment[] = []

  for (const segment of segments) {
    const [x1, y1, x2, y2] = segment
    const cuts = points.filter(([px, py]) => pointSplitsSegment(px, py, segment))

    if (cuts.length === 0) {
      result.push(segment)
      continue
    }

    // Order the cut points along the segment, then emit the pieces.
    const along = ([px, py]: [number, number]) => (x2 - x1) * (px - x1) + (y2 - y1) * (py - y1)
    const ordered = [...cuts].sort((p, q) => along(p) - along(q))

    let [cx, cy] = [x1, y1]
    for (const [px, py] of ordered) {
      if (Math.abs(px - cx) > EPSILON || Math.abs(py - cy) > EPSILON) {
        result.push([cx, cy, px, py])
      }
      ;[cx, cy] = [px, py]
    }
    if (Math.abs(x2 - cx) > EPSILON || Math.abs(y2 - cy) > EPSILON) {
      result.push([cx, cy, x2, y2])
    }
  }

  return result
}

function buildFromSpec({
  width,
  depth,
  outline,
  partitions,
  openEnd,
  openings = [],
  furniture = [],
  finishes = [],
  labels = [],
}: Spec): DrawingState {
  const halfW = width / 2
  const halfD = depth / 2

  // Footprint centred on the origin so a loaded plan sits mid-view.
  const shell: Segment[] = [
    [-halfW, -halfD, halfW, -halfD],
    [halfW, -halfD, halfW, halfD],
    [halfW, halfD, -halfW, halfD],
    [-halfW, halfD, -halfW, -halfD],
  ]
  if (openEnd === 'left') shell.splice(3, 1)
  if (openEnd === 'right') shell.splice(1, 1)

  const centred = ([x1, y1, x2, y2]: Segment): Segment => [
    x1 - halfW,
    y1 - halfD,
    x2 - halfW,
    y2 - halfD,
  ]
  const segments = planarize([
    ...(outline ? outline.map(centred) : shell),
    ...partitions.map(centred),
  ])

  const nodes: Record<string, DrawNode> = {}
  const byPosition = new Map<string, string>()
  const walls: DrawWall[] = []
  let nodeSeq = 0

  const nodeAt = (x: number, y: number): string => {
    const key = `${x.toFixed(3)}:${y.toFixed(3)}`
    const existing = byPosition.get(key)
    if (existing) return existing
    const id = `tpl_node_${nodeSeq++}`
    byPosition.set(key, id)
    nodes[id] = { id, x, y }
    return id
  }

  segments.forEach(([x1, y1, x2, y2], index) => {
    const a = nodeAt(x1, y1)
    const b = nodeAt(x2, y2)
    if (a !== b) walls.push({ id: `tpl_wall_${index}`, a, b })
  })

  for (const { x, y, finish } of finishes) {
    const point = { x: x - halfW, y: y - halfD }
    const wall = walls.find((one) => distanceToSegment(point, nodes[one.a], nodes[one.b]) < 1e-6)
    if (wall) wall.finish = finish
  }

  // Openings are authored as a point on a wall rather than a wall id,
  // because the ids only exist after planarization has split the walls.
  const placed: DrawOpening[] = []
  openings.forEach((spec, index) => {
    const point = { x: spec.x - halfW, y: spec.y - halfD }

    const host = walls.find(
      (wall) => distanceToSegment(point, nodes[wall.a], nodes[wall.b]) < 1e-6,
    )
    if (!host) return

    const a = nodes[host.a]
    const b = nodes[host.b]
    const wallLength = Math.hypot(b.x - a.x, b.y - a.y)
    if (wallLength <= spec.width) return

    const offset = Math.hypot(point.x - a.x, point.y - a.y)
    const half = spec.width / 2
    placed.push({
      id: `tpl_opening_${index}`,
      wallId: host.id,
      offset: Math.min(Math.max(offset, half), wallLength - half),
      width: spec.width,
      kind: spec.kind,
      ...(spec.tall ? { tall: true } : {}),
      ...(spec.sliding ? { sliding: true } : {}),
      ...(spec.fullWall ? { fullWall: true } : {}),
      ...(spec.garage ? { garage: true } : {}),
      ...(spec.height ? { height: spec.height } : {}),
      ...(spec.sill !== undefined ? { sill: spec.sill } : {}),
      ...(spec.raked ? { raked: true } : {}),
      ...(spec.timber ? { timber: true } : {}),
      ...(spec.double ? { double: true } : {}),
      ...(spec.glazed ? { glazed: true } : {}),
      ...(spec.frosted ? { frosted: true } : {}),
      ...(spec.open ? { open: true } : {}),
    })
  })

  // Junction columns are added by loadPlan's column sync, so templates only
  // declare their loose furniture here.
  const fixtures: DrawFixture[] = []

  furniture.forEach((item, index) => {
    const spec = fixtureSpec(item.kind)
    fixtures.push({
      id: `tpl_furniture_${index}`,
      kind: item.kind,
      x: item.x - halfW,
      y: item.y - halfD,
      rotation: item.rotation ?? 0,
      width: item.width ?? spec.width,
      depth: item.depth ?? spec.depth,
    })
  })

  // Names carry i18n keys; the renderer translates them, so a plan loaded in
  // Thai and switched to English relabels itself.
  const roomLabels: DrawRoomLabel[] = labels.map((label, index) => ({
    id: `tpl_label_${index}`,
    x: label.x - halfW,
    y: label.y - halfD,
    name: label.nameKey,
  }))

  return { nodes, walls, openings: placed, fixtures, roomLabels }
}

/**
 * Small prefab / knock-down house footprints — the scale this tool is aimed
 * at, so a customer starts from something realistic and edits it rather than
 * drawing from nothing.
 */
export const PLAN_TEMPLATES: PlanTemplate[] = [
  {
    /**
     * After a photo-like render the owner supplied: a white two-storey box
     * house, the left half framed and pushed forward over a glazed living
     * room, the right half lower over a garage. Only the FRONT was shown, so
     * the 10 m width is scaled off it and the depth and rooms are ours.
     * The front is the bottom of the sheet, which is the side 3D opens on.
     */
    id: 'modern-two-storey-10x9',
    nameKey: 'templates.modernTwoStorey',
    width: 10,
    depth: 9,
    // Ground: living, bathroom, store, garage. Upstairs has five more.
    expectedRooms: 4,
    expectedOpenings: 14,
    finish: {
      roof: 'flat',
      pitch: 'low',
      eaves: 'deep',
      roofMaterial: 'gravel',
      roofColor: '#9A968F',
      wall: 'paint',
      wallColor: '#FBFAF7',
      gableWall: undefined,
      gableColor: undefined,
      frame: 'black',
      raise: 'none',
      curtains: true,
      yard: 'lawn',
    },
    build: () =>
      buildFromSpec({
        width: 10,
        depth: 9,
        outline: [
          [0, 0, 10, 0],
          [10, 0, 10, 9],
          [6.5, 9, 0, 9],
          [0, 9, 0, 0],
        ],
        partitions: [
          [6.5, 0, 6.5, 9], // house from the garage side
          [6.5, 1.5, 10, 1.5], // bathroom from the store
          [6.5, 3, 10, 3], // store from the garage
          [6.5, 8, 10, 8], // garage front, a metre back under the floor above
        ],
        openings: [
          { x: 2.6, y: 9, width: 4.6, kind: 'door', sliding: true, tall: true, height: 2.4 },
          { x: 5.75, y: 9, width: 1, kind: 'door', height: 2.4 }, // front door
          { x: 5.15, y: 0, width: 2.2, kind: 'door', sliding: true, tall: true, height: 2.4 }, // to the terrace
          { x: 3, y: 0, width: 0.6, kind: 'window', tall: true, height: 2.4 }, // stairs
          { x: 8.25, y: 8, width: 2.8, kind: 'door', garage: true, height: 2.2 },
          { x: 6.5, y: 0.75, width: 0.7, kind: 'door' }, // bathroom
          { x: 6.5, y: 2.25, width: 0.8, kind: 'door' }, // store
          { x: 6.5, y: 3.7, width: 0.8, kind: 'door' }, // garage
          { x: 10, y: 0.75, width: 0.6, kind: 'window' },
          { x: 10, y: 4.6, width: 0.6, kind: 'window', tall: true, height: 2.4 }, // garage
          { x: 10, y: 6.4, width: 0.6, kind: 'window', tall: true, height: 2.4 },
          { x: 1, y: 0, width: 1, kind: 'window' }, // kitchen
          { x: 0, y: 4, width: 0.6, kind: 'window', tall: true, height: 2.4 }, // dining
          { x: 0, y: 5.4, width: 0.6, kind: 'window', tall: true, height: 2.4 },
        ],
        furniture: [
          // Indoors after the owner's furnished floor plan, fitted to these walls.
          { kind: 'rug', x: 2.2, y: 7.45, rotation: Math.PI / 2, width: 2.8, depth: 2.2 },
          { kind: 'tv', x: 0.35, y: 7.2, rotation: -Math.PI / 2, width: 1.8 },
          { kind: 'coffeeTable', x: 2, y: 7.6, rotation: Math.PI / 2, width: 1.1 },
          { kind: 'sofaL', x: 3.85, y: 7.4, rotation: Math.PI / 2 },
          { kind: 'armchair', x: 1.15, y: 6.1 },
          { kind: 'armchair', x: 2.1, y: 6.1 },
          { kind: 'plantPot', x: 0.5, y: 8.5 },
          { kind: 'plantPot', x: 0.45, y: 4.75 },
          { kind: 'floorLamp', x: 2.75, y: 5.9 },
          { kind: 'diningSet', x: 4.4, y: 4.65, rotation: Math.PI / 2 },
          { kind: 'island', x: 2, y: 4.2 },
          { kind: 'kitchen', x: 0.42, y: 1.4, rotation: -Math.PI / 2, width: 2.6 },
          { kind: 'counter', x: 1.35, y: 0.42, width: 1.2 },
          { kind: 'fridge', x: 0.45, y: 3.05, rotation: -Math.PI / 2 },
          { kind: 'closet', x: 6.15, y: 6.6, rotation: Math.PI / 2, width: 1.6, depth: 0.45 },
          { kind: 'plantPot', x: 6.1, y: 7.75, width: 0.5, depth: 0.5 },
          { kind: 'stairU', x: 3, y: 1.45 },
          { kind: 'toilet', x: 7.45, y: 0.5 },
          { kind: 'vanity', x: 8.3, y: 0.36 },
          { kind: 'shower', x: 9.4, y: 0.6, rotation: Math.PI / 2 },
          { kind: 'shelf', x: 8.2, y: 1.78, width: 1.8 },
          { kind: 'shelf', x: 9.68, y: 2.25, rotation: Math.PI / 2, width: 1.2 },
          { kind: 'shelf', x: 8.3, y: 3.28, width: 1.8 },
          { kind: 'shelf', x: 9.68, y: 5.5, rotation: Math.PI / 2 },
          // The front: a terrace under the frame, stones to the door, a bed.
          { kind: 'patio', x: 3.1, y: 9.7, width: 7.2, depth: 1.2 },
          { kind: 'steppingStones', x: 5.75, y: 12.9, width: 1.3, depth: 5 },
          { kind: 'planterBed', x: 1.9, y: 11.2, width: 5, depth: 1 },
          { kind: 'gardenLight', x: 4.8, y: 11.4 },
          { kind: 'gardenLight', x: 4.8, y: 14 },
          { kind: 'planterBed', x: 10.75, y: 5.6, width: 6, depth: 0.9, rotation: Math.PI / 2 },
          { kind: 'planterBed', x: -1.3, y: 5.2, width: 6, depth: 0.9, rotation: Math.PI / 2 },
          { kind: 'tree', x: -2.6, y: 12.2, width: 2.6, depth: 2.6 },
          { kind: 'tree', x: 12.2, y: 0.6, width: 2.2, depth: 2.2 },
          // The back: terrace, then the pool, closed in by a hedge.
          { kind: 'patio', x: 3.75, y: -2.25, width: 10.5, depth: 4.3 },
          { kind: 'pool', x: 2.5, y: -6.4, width: 8, depth: 3.8 },
          { kind: 'patio', x: 8.2, y: -6.4, width: 3.2, depth: 3.8 },
          { kind: 'outdoorSofa', x: 0.8, y: -1, rotation: Math.PI },
          { kind: 'outdoorTable', x: 0.8, y: -2.3 },
          { kind: 'outdoorChair', x: -0.6, y: -2.4, rotation: -Math.PI / 2 },
          { kind: 'outdoorChair', x: 2.2, y: -2.4, rotation: Math.PI / 2 },
          { kind: 'outdoorDining', x: 5.6, y: -2.6 },
          { kind: 'bbq', x: 8, y: -0.6, rotation: Math.PI },
          { kind: 'lounger', x: 8.2, y: -5.4, rotation: Math.PI / 2 },
          { kind: 'outdoorTable', x: 8.8, y: -6.4, width: 0.45, depth: 0.45 },
          { kind: 'lounger', x: 8.2, y: -7.4, rotation: Math.PI / 2 },
          { kind: 'hedge', x: 3.6, y: -9.2, width: 14 },
          { kind: 'hedge', x: -3.1, y: -4.2, width: 9.2, rotation: Math.PI / 2 },
          { kind: 'fencePanel', x: 11.1, y: -4.4, width: 10.8, rotation: Math.PI / 2 },
          { kind: 'grassClump', x: 10.4, y: -5.2 },
          { kind: 'grassClump', x: 10.4, y: -6.2 },
          { kind: 'shrub', x: 10.4, y: -7.1 },
          { kind: 'grassClump', x: 10.4, y: -3.4 },
          { kind: 'shrub', x: 10.3, y: -2.4 },
          { kind: 'tree', x: 10, y: -8.3 },
          { kind: 'tree', x: -2.6, y: 1.4, width: 1.8, depth: 1.8 },
          { kind: 'gardenLight', x: -2.3, y: -4 },
          { kind: 'gardenLight', x: -2.3, y: -8 },
          { kind: 'gardenLight', x: 6, y: -8.7 },
        ],
        labels: [
          { x: 5.2, y: 1.7, nameKey: 'rooms.living' },
          { x: 8, y: 1, nameKey: 'rooms.bathroom' },
          { x: 8, y: 2.35, nameKey: 'rooms.store' },
          { x: 8.2, y: 5.5, nameKey: 'rooms.garage' },
        ],
      }),
    buildUpper: () =>
      buildFromSpec({
        width: 10,
        depth: 9,
        // Half a metre wider on the left, over the ground floor's wall.
        outline: [
          [-0.5, 0, 10, 0],
          [10, 0, 10, 9],
          [10, 9, -0.5, 9],
          [-0.5, 9, -0.5, 0],
        ],
        partitions: [
          [-0.5, 4, 6.5, 4], // bedrooms from the landing
          [3.5, 4, 3.5, 9], // bedroom 1 from bedroom 2
          [6.5, 0, 6.5, 9], // the right half
          [6.5, 2.5, 10, 2.5], // bathroom, over the one below
        ],
        openings: [
          { x: 1.5, y: 9, width: 3.2, kind: 'door', sliding: true, tall: true, height: 2.4 },
          { x: 5, y: 9, width: 2.2, kind: 'door', sliding: true, tall: true, height: 2.4 },
          { x: 8.25, y: 9, width: 3, kind: 'door', sliding: true, tall: true, height: 2.4 },
          { x: 2.8, y: 4, width: 0.8, kind: 'door' }, // bedroom 1
          { x: 4.2, y: 4, width: 0.8, kind: 'door' }, // bedroom 2
          { x: 6.5, y: 3.3, width: 0.8, kind: 'door' }, // bedroom 3
          { x: 6.5, y: 1.25, width: 0.7, kind: 'door' }, // bathroom
          { x: 10, y: 1.25, width: 0.6, kind: 'window' },
          { x: 10, y: 7.6, width: 1.2, kind: 'window' },
          { x: -0.5, y: 1.5, width: 1.2, kind: 'window' },
          { x: -0.5, y: 5.2, width: 0.6, kind: 'window', tall: true, height: 2.4 },
          { x: -0.5, y: 7.6, width: 0.6, kind: 'window', tall: true, height: 2.4 },
          { x: 3, y: 0, width: 0.6, kind: 'window', tall: true, height: 2.4 }, // stairs
          { x: 5.15, y: 0, width: 2.2, kind: 'door', sliding: true, tall: true, height: 2.4 },
        ],
        furniture: [
          { kind: 'balconyFrame', x: 3, y: 9.65, width: 7.2, depth: 1.1 },
          { kind: 'balcony', x: 8.35, y: 9.65, width: 3.5, depth: 1.1 },
          { kind: 'balcony', x: 5.1, y: -0.65, width: 3.2, depth: 1.1, rotation: Math.PI },
          // On the roof, wherever they are drawn.
          // After the owner's aerial photo: rows of panels on both halves, the
          // plant between them where the parapet hides it from the street.
          { kind: 'solar', x: 2.9, y: 8.2, width: 4.8, depth: 1.2 },
          { kind: 'solar', x: 2.9, y: 6.5, width: 4.8, depth: 1.2 },
          { kind: 'solar', x: 2, y: 2, width: 3.6, depth: 1.2 },
          { kind: 'solar', x: 8.6, y: 7.9, width: 3, depth: 1.2 },
          { kind: 'solar', x: 8.6, y: 6.2, width: 3, depth: 1.2 },
          { kind: 'acUnit', x: 5.7, y: 4.3, width: 0.8, depth: 0.8 },
          { kind: 'acUnit', x: 7.6, y: 3.9, width: 1.2, depth: 0.85 },
          // Bedroom 1, over the living room.
          { kind: 'rug', x: 1.1, y: 6.4, rotation: Math.PI / 2, width: 2.8, depth: 2 },
          { kind: 'bedDouble', x: 0.62, y: 6.4, rotation: -Math.PI / 2 },
          { kind: 'nightstand', x: -0.18, y: 5.3, rotation: -Math.PI / 2 },
          { kind: 'nightstand', x: -0.18, y: 7.5, rotation: -Math.PI / 2 },
          { kind: 'closet', x: 0.85, y: 4.38, width: 2.4 },
          { kind: 'tv', x: 3.2, y: 6.2, rotation: Math.PI / 2, width: 1.5, depth: 0.35 },
          { kind: 'armchair', x: 2.95, y: 8.2, rotation: Math.PI / 2 },
          { kind: 'coffeeTable', x: 2.2, y: 8.5, width: 0.45, depth: 0.45 },
          { kind: 'plantPot', x: -0.05, y: 8.5, width: 0.5, depth: 0.5 },
          // Bedroom 2.
          { kind: 'rug', x: 5, y: 6.6, rotation: Math.PI / 2, width: 2.4, depth: 1.8 },
          { kind: 'bedDouble', x: 5.4, y: 6.6, rotation: Math.PI / 2 },
          { kind: 'nightstand', x: 6.18, y: 5.52, rotation: Math.PI / 2 },
          { kind: 'nightstand', x: 6.18, y: 7.68, rotation: Math.PI / 2 },
          { kind: 'closet', x: 5.55, y: 4.38, width: 1.6 },
          { kind: 'desk', x: 4.1, y: 8, rotation: -Math.PI / 2 },
          // Bedroom 3.
          { kind: 'rug', x: 8.5, y: 5.8, rotation: Math.PI / 2, width: 2.6, depth: 2 },
          { kind: 'bedDouble', x: 8.9, y: 5.8, rotation: Math.PI / 2 },
          { kind: 'nightstand', x: 9.68, y: 4.72, rotation: Math.PI / 2 },
          { kind: 'nightstand', x: 9.68, y: 6.88, rotation: Math.PI / 2 },
          { kind: 'wardrobe', x: 9.6, y: 3.5, rotation: Math.PI / 2, width: 1.6 },
          { kind: 'tv', x: 6.8, y: 5.6, rotation: -Math.PI / 2, width: 1.4, depth: 0.35 },
          { kind: 'desk', x: 7.1, y: 7.8, rotation: -Math.PI / 2 },
          { kind: 'plantPot', x: 9.55, y: 8.5, width: 0.5, depth: 0.5 },
          // Bathroom.
          { kind: 'toilet', x: 7.15, y: 0.5 },
          { kind: 'vanity', x: 8.1, y: 0.36, width: 1.2 },
          { kind: 'shower', x: 9.4, y: 0.6, rotation: Math.PI / 2 },
          { kind: 'bathtub', x: 8.95, y: 2.02, rotation: Math.PI },
          // The landing: somewhere to work, and books.
          { kind: 'desk', x: 0.15, y: 1.5, rotation: -Math.PI / 2 },
          { kind: 'shelf', x: 0.5, y: 3.72, rotation: Math.PI, width: 1.6, depth: 0.35 },
          { kind: 'armchair', x: 0.1, y: 2.95, rotation: -Math.PI / 2, width: 0.75, depth: 0.75 },
          { kind: 'plantPot', x: 6.1, y: 2.35, width: 0.5, depth: 0.5 },
        ],
        labels: [
          { x: 1.1, y: 8.2, nameKey: 'rooms.bedroom1' },
          { x: 5.4, y: 8.2, nameKey: 'rooms.bedroom2' },
          { x: 8.5, y: 7.8, nameKey: 'rooms.bedroom3' },
          { x: 7.6, y: 1.5, nameKey: 'rooms.bathroom' },
          { x: 5.2, y: 3.2, nameKey: 'rooms.landing' },
        ],
      }),
  },
  {
    /**
     * After two pictures the owner supplied: the front of a Japanese house,
     * and a sheet with its back, sides and both floors. None gives a
     * measurement, so the sizes are scaled off the front door and rounded.
     * Its two sources disagree about the back; the veranda is where the rear
     * view has it, off the kitchen, and the wet rooms are behind the other half.
     */
    id: 'japanese-two-storey-10x8',
    nameKey: 'templates.japaneseTwoStorey',
    width: 10,
    depth: 8.5,
    expectedRooms: 7,
    expectedOpenings: 16,
    finish: { ...JAPANESE, raise: 'none', curtains: true, yard: 'lawn' },
    build: () =>
      buildFromSpec({
        width: 10,
        depth: 8.5,
        outline: [
          [0, 0, 10, 0],
          [10, 0, 10, 8.5],
          [10, 8.5, 2.4, 8.5],
          [2.4, 8.5, 2.4, 7.3], // the porch, set back under the floor above
          [2.4, 7.3, 0, 7.3],
          [0, 7.3, 0, 8.5],
          [0, 8.5, -1, 8.5], // the timber-clad store beside it
          [-1, 8.5, -1, 6],
          [-1, 6, 0, 6],
          [0, 6, 0, 0],
        ],
        partitions: [
          [0, 6, 0, 7.3],
          [0, 2.3, 2.4, 2.3], // hall from the dining end
          [2.4, 2.3, 2.4, 7.3],
          [6.4, 0, 6.4, 8.5], // the right half
          [6.4, 3.4, 10, 3.4],
          [8.6, 2, 10, 2], // the toilet's own room, in the corner of the bathroom
          [8.6, 2, 8.6, 3.4],
          [6.4, 4.9, 10, 4.9], // store from the tatami room
        ],
        openings: [
          { x: 1.35, y: 7.3, width: 1.1, kind: 'door', height: 2.3, timber: true }, // front door
          { x: 4.5, y: 8.5, width: 1.2, kind: 'window', sill: 0.5, height: 2.2 },
          { x: 7.85, y: 8.5, width: 2.1, kind: 'window', sill: 0.6, height: 2.2 },
          { x: 1.6, y: 0, width: 1.8, kind: 'door', sliding: true, tall: true, height: 2.2 }, // to the veranda
          { x: 4.5, y: 0, width: 2.6, kind: 'door', sliding: true, tall: true, height: 2.2 },
          { x: 7.4, y: 0, width: 1.1, kind: 'window', sill: 1.3, height: 2, frosted: true },
          { x: 10, y: 1, width: 0.7, kind: 'window', sill: 1.3, height: 2, frosted: true },
          { x: 10, y: 2.85, width: 0.5, kind: 'window', sill: 1.3, height: 2, frosted: true },
          { x: 10, y: 6.8, width: 1.1, kind: 'window' },
          { x: 0, y: 3.4, width: 0.6, kind: 'window', sill: 1.2, height: 2.1 }, // stairs
          { x: 0, y: 6.65, width: 0.7, kind: 'door' }, // shoe store
          { x: 2.4, y: 6.6, width: 0.9, kind: 'door' }, // hall to living
          { x: 6.4, y: 2.95, width: 0.7, kind: 'door', frosted: true }, // bathroom
          { x: 8.6, y: 2.39, width: 0.65, kind: 'door', frosted: true }, // toilet
          { x: 6.4, y: 4.2, width: 0.8, kind: 'door' }, // store
          { x: 6.4, y: 6.4, width: 1.8, kind: 'door', sliding: true, tall: true, height: 2.1 }, // tatami room
        ],
        finishes: [
          { x: -0.5, y: 8.5, finish: { material: 'wood', color: '#C8A67C' } },
          { x: -1, y: 7, finish: { material: 'wood', color: '#C8A67C' } },
          { x: -0.5, y: 6, finish: { material: 'wood', color: '#C8A67C' } },
          { x: 0, y: 8, finish: { material: 'wood', color: '#C8A67C' } },
        ],
        furniture: [
          { kind: 'canopy', x: 4.65, y: 9.05, width: 11.7, depth: 0.9 },
          { kind: 'veranda', x: 3.1, y: -1.4, width: 6.2, depth: 2.6, rotation: Math.PI },
          { kind: 'stairStraight', x: 0.6, y: 4.25 },
          { kind: 'shoeCabinet', x: 2.16, y: 5.3, rotation: Math.PI / 2, width: 1.4 },
          { kind: 'shelf', x: -0.8, y: 7.3, rotation: -Math.PI / 2, width: 1.8, depth: 0.3 },
          // Living, at the front.
          { kind: 'rug', x: 4, y: 5.6, rotation: Math.PI / 2, width: 3, depth: 2 },
          { kind: 'tv', x: 2.7, y: 5, rotation: -Math.PI / 2, width: 1.6 },
          { kind: 'coffeeTable', x: 3.9, y: 5.2, rotation: Math.PI / 2 },
          { kind: 'sofa', x: 5, y: 5.2, rotation: Math.PI / 2 },
          { kind: 'sofa', x: 4.4, y: 7.9, rotation: Math.PI },
          { kind: 'armchair', x: 5.85, y: 7.75, rotation: Math.PI * 0.75 },
          { kind: 'plantPot', x: 2.85, y: 8.05 },
          { kind: 'floorLamp', x: 2.75, y: 3.9 },
          // Dining and kitchen, off the veranda.
          { kind: 'diningSet', x: 1.75, y: 1.2, width: 1.6, depth: 1.8 },
          { kind: 'island', x: 4.35, y: 2.4, width: 1.9 },
          { kind: 'fridge', x: 6, y: 0.5, rotation: Math.PI / 2 },
          { kind: 'kitchen', x: 6, y: 1.7, rotation: Math.PI / 2, width: 1.7 },
          // Wet rooms.
          // One room: laundry by the door, two basins against a low wall with the
          // shower behind it, the bath under the window.
          { kind: 'washer', x: 8.05, y: 3.03, rotation: Math.PI },
          { kind: 'shelf', x: 7.44, y: 3.17, rotation: Math.PI, width: 0.58, depth: 0.35 },
          { kind: 'vanityScreen', x: 7.16, y: 1.44, width: 1.4, depth: 0.58 },
          { kind: 'showerOpen', x: 7.12, y: 0.63, rotation: -Math.PI / 2, width: 1.02, depth: 1.33 },
          { kind: 'ovalTub', x: 9.42, y: 1.02, rotation: Math.PI / 2 },
          { kind: 'plantPot', x: 8.6, y: 0.42, width: 0.45, depth: 0.45 },
          { kind: 'sideTable', x: 8.72, y: 1.62, width: 0.36, depth: 0.36 },
          { kind: 'toilet', x: 9.54, y: 2.82, rotation: Math.PI / 2 },
          { kind: 'shelf', x: 8.6, y: 3.7, width: 2.2 },
          // Tatami room.
          { kind: 'desk', x: 9.35, y: 6.8, rotation: Math.PI / 2 },
          { kind: 'tatami', x: 8.18, y: 6.95, width: 3.4, depth: 2.9 },
          { kind: 'floorTable', x: 7.75, y: 6.95, width: 1.2, depth: 1.4 },
          { kind: 'closet', x: 8.3, y: 5.2, width: 2.6 },
          { kind: 'plantPot', x: 9.6, y: 8.1, width: 0.45, depth: 0.45 },
          // The veranda.
          { kind: 'outdoorChair', x: 5.6, y: -1.2, rotation: Math.PI / 2 },
          { kind: 'outdoorTable', x: 4.7, y: -1.2, width: 0.6, depth: 0.6 },
          { kind: 'outdoorChair', x: 3.8, y: -1.2, rotation: -Math.PI / 2 },
          { kind: 'outdoorDining', x: 1.5, y: -1.4, width: 1.6, depth: 1.8 },
          // The front.
          { kind: 'patio', x: 1.2, y: 8.7, width: 2.4, depth: 2.8 },
          { kind: 'patio', x: -2.8, y: 10.4, width: 3, depth: 5.6 },
          { kind: 'steppingStones', x: 1.2, y: 11.6, width: 1.6, depth: 3 },
          { kind: 'deckBench', x: 5.3, y: 9.85, width: 4.2, depth: 1.3 }, // slats to the house, as in the photo
          { kind: 'tree', x: 3.5, y: 11.3, width: 1.5, depth: 1.5 },
          { kind: 'grassClump', x: 4.9, y: 11 },
          { kind: 'planterBed', x: 8.75, y: 10, width: 2.2, depth: 0.9 },
          { kind: 'shrub', x: 9.7, y: 11.1 },
          { kind: 'grassClump', x: 6.3, y: 11.1, width: 0.6, depth: 0.6 },
          { kind: 'shrub', x: 8.7, y: 11.2, width: 0.6, depth: 0.6 },
          { kind: 'gardenLight', x: 2.5, y: 10.8 },
          { kind: 'gardenLight', x: 7.6, y: 11.2 },
          { kind: 'steppingStones', x: 11, y: 4, width: 0.9, depth: 12 },
          { kind: 'hedge', x: 12, y: 8, width: 8, rotation: Math.PI / 2 },
          { kind: 'hedge', x: -4.8, y: 8, width: 9, rotation: Math.PI / 2 },
          { kind: 'acUnit', x: 10.35, y: 4.2, rotation: -Math.PI / 2 },
          // The back garden.
          { kind: 'fencePanel', x: 3.6, y: -8, width: 16.8 },
          { kind: 'fencePanel', x: 12, y: -2, width: 12, rotation: Math.PI / 2 },
          { kind: 'fencePanel', x: -4.8, y: -2.2, width: 11.6, rotation: Math.PI / 2 },
          { kind: 'steppingStones', x: 1.2, y: -4.9, width: 0.9, depth: 4 },
          { kind: 'tree', x: 7.4, y: -2.4, width: 1.8, depth: 1.8 },
          { kind: 'tree', x: -2.6, y: -3, width: 2, depth: 2 },
          { kind: 'tree', x: 10.4, y: -6.4 },
          { kind: 'shrub', x: 8.6, y: -1.9 },
          { kind: 'shrub', x: 7.2, y: -3.6 },
          { kind: 'grassClump', x: 8.4, y: -3 },
          { kind: 'planterBed', x: 5, y: -7.4, width: 6 },
          { kind: 'gardenLight', x: 0.2, y: -3.6 },
          { kind: 'gardenLight', x: 2.2, y: -6.4 },
        ],
        labels: [
          { x: 1.6, y: 3, nameKey: 'rooms.entrance' },
          { x: 4.4, y: 4.2, nameKey: 'rooms.living' },
          { x: 7.6, y: 2.2, nameKey: 'rooms.bathLaundry' },
          { x: 9.1, y: 2.4, nameKey: 'rooms.toilet' },
          { x: 8.4, y: 4.3, nameKey: 'rooms.store' },
          { x: 8.2, y: 7.6, nameKey: 'rooms.tatami' },
          { x: -0.5, y: 7.3, nameKey: 'rooms.store' },
        ],
      }),
    buildUpper: () =>
      buildFromSpec({
        width: 10,
        depth: 8.5,
        outline: [
          [0, 0, 10, 0],
          [10, 0, 10, 6.4],
          [10, 6.4, 6, 6.4], // set back behind the balcony
          [6, 6.4, 6, 8.5],
          [6, 8.5, 0, 8.5],
          [0, 8.5, 0, 0],
        ],
        partitions: [
          [2.4, 4.6, 2.4, 8.5], // bedroom 1 from the study under the gable
          [2.4, 4.6, 6, 4.6],
          [6, 0, 6, 6.4],
          [6, 3.2, 10, 3.2],
          [2.4, 0, 2.4, 2.4], // bathroom
          [2.4, 2.4, 6, 2.4],
          [3.3, 0, 3.3, 1.4], // the toilet's own room in its corner
          [2.4, 1.4, 3.3, 1.4],
        ],
        openings: [
          { x: 1.5, y: 8.5, width: 1.5, kind: 'window', sill: 0.5, raked: true },
          { x: 6, y: 7.4, width: 1.4, kind: 'door', sliding: true, tall: true, height: 2.1 }, // bedroom 1 to the balcony
          { x: 8, y: 6.4, width: 2.4, kind: 'door', sliding: true, tall: true, height: 2.1 },
          { x: 1.3, y: 0, width: 1.5, kind: 'window' },
          { x: 2.85, y: 0, width: 0.45, kind: 'window', sill: 1.3, height: 2, frosted: true },
          { x: 4.9, y: 0, width: 0.9, kind: 'window', sill: 1.3, height: 2, frosted: true },
          { x: 8.4, y: 0, width: 1.6, kind: 'window' },
          { x: 10, y: 1.6, width: 0.9, kind: 'window' },
          { x: 10, y: 4.6, width: 0.9, kind: 'window' },
          { x: 0, y: 7.3, width: 0.9, kind: 'window' },
          { x: 3.1, y: 4.6, width: 0.8, kind: 'door' }, // bedroom 1
          { x: 6, y: 4, width: 0.8, kind: 'door' }, // tatami room
          { x: 6, y: 2.8, width: 0.7, kind: 'door' }, // bedroom 2
          { x: 2.9, y: 2.4, width: 0.7, kind: 'door', frosted: true }, // bathroom
          { x: 2.85, y: 1.4, width: 0.6, kind: 'door', frosted: true }, // toilet
        ],
        furniture: [
          { kind: 'balconyWood', x: 8.15, y: 7.85, width: 4.1, depth: 2.7 },
          { kind: 'skylight', x: 7.6, y: 4.6 },
          // The study under the tall window, open to the stairs.
          { kind: 'desk', x: 1.3, y: 7.7, rotation: Math.PI, width: 1.4 },
          { kind: 'shelf', x: 2.15, y: 5.6, rotation: Math.PI / 2, width: 1.6, depth: 0.35 },
          { kind: 'plantPot', x: 0.4, y: 0.5 },
          { kind: 'armchair', x: 1.8, y: 0.6 },
          { kind: 'closet', x: 4, y: 4.3, rotation: Math.PI, width: 1.6, depth: 0.45 },
          // Bedroom 1.
          { kind: 'rug', x: 4, y: 6.7, rotation: 0, width: 2.6, depth: 2 },
          { kind: 'bedDouble', x: 4, y: 7.35, rotation: Math.PI },
          { kind: 'nightstand', x: 2.9, y: 8.2, rotation: Math.PI },
          { kind: 'nightstand', x: 5.1, y: 8.2, rotation: Math.PI },
          { kind: 'wardrobe', x: 4.9, y: 4.98, width: 1.8 },
          // Tatami room, on to the balcony.
          { kind: 'tatami', x: 7.98, y: 5.02, width: 3.8, depth: 2.6 },
          { kind: 'floorTable', x: 8, y: 5, width: 1.4 },
          { kind: 'tv', x: 9.7, y: 5.7, rotation: Math.PI / 2, width: 1.1, depth: 0.35 },
          { kind: 'plantPot', x: 6.45, y: 5.95, width: 0.5, depth: 0.5 },
          { kind: 'shelf', x: 8.2, y: 3.5, width: 1.8, depth: 0.35 },
          // Bedroom 2.
          { kind: 'bedDouble', x: 8.4, y: 1.3 },
          { kind: 'nightstand', x: 7.3, y: 0.35 },
          { kind: 'nightstand', x: 9.5, y: 0.35 },
          { kind: 'closet', x: 6.38, y: 1.2, rotation: -Math.PI / 2, width: 1.8 },
          { kind: 'plantPot', x: 9.6, y: 2.8, width: 0.45, depth: 0.45 },
          // Bathroom, as the one downstairs: shower behind the basins' low wall, bath across from it.
          { kind: 'vanityScreen', x: 3.93, y: 1.33, width: 1.15, depth: 0.54 },
          { kind: 'showerOpen', x: 3.93, y: 0.58, rotation: -Math.PI / 2, width: 0.95, depth: 1.15 },
          { kind: 'ovalTub', x: 5.57, y: 1, rotation: Math.PI / 2, width: 1.7, depth: 0.74 },
          { kind: 'plantPot', x: 5.68, y: 2.1, width: 0.42, depth: 0.42 },
          { kind: 'sideTable', x: 5.2, y: 2.13, width: 0.32, depth: 0.32 },
          { kind: 'toilet', x: 2.87, y: 0.46 },
        ],
        labels: [
          { x: 3.2, y: 3.4, nameKey: 'rooms.landing' },
          { x: 3.2, y: 5.9, nameKey: 'rooms.bedroom1' },
          { x: 7.4, y: 5.6, nameKey: 'rooms.tatami' },
          { x: 7.6, y: 2.8, nameKey: 'rooms.bedroom2' },
          { x: 4.3, y: 2, nameKey: 'rooms.bathroom' },
          { x: 2.87, y: 1.05, nameKey: 'rooms.toilet' },
        ],
      }),
  },
  {
    /**
     * After two pictures the owner supplied: a photo of the front, and a sheet
     * with the back, a side and both floors. None gives a measurement, so the
     * sizes are scaled off the back door and rounded.
     * The sheet's rear view is the other way round from its own floor plan;
     * the plan was followed, so the wide window is over the kitchen sink.
     */
    id: 'timber-loft-7x9',
    nameKey: 'templates.timberLoft',
    width: 7.5,
    depth: 9.5,
    expectedRooms: 3,
    expectedOpenings: 13,
    finish: { ...TIMBER_LOFT, raise: 'none', curtains: false, yard: 'gravel' },
    build: () =>
      buildFromSpec({
        width: 7.5,
        depth: 9.5,
        partitions: [
          [0, 2.85, 3.9, 2.85], // bathroom and back hall from the stairs
          [2.6, 0, 2.6, 2.85],
          [3.9, 0, 3.9, 2.85], // back hall from the kitchen
        ],
        openings: [
          { x: 2.6, y: 9.5, width: 2.3, kind: 'door', sliding: true, tall: true, height: 2.55 },
          { x: 4.9, y: 9.5, width: 2.3, kind: 'door', sliding: true, tall: true, height: 2.55 },
          { x: 0, y: 4.5, width: 0.9, kind: 'door' }, // side door
          { x: 0, y: 8.4, width: 0.6, kind: 'window', sill: 0.3, height: 2.2 },
          { x: 0, y: 1.7, width: 0.6, kind: 'window', sill: 1.1, height: 2.1 }, // bathroom
          { x: 1.35, y: 0, width: 0.6, kind: 'window', sill: 1.1, height: 2.1 },
          { x: 3.25, y: 0, width: 0.9, kind: 'door' }, // back door
          { x: 5.7, y: 0, width: 1.5, kind: 'window', sill: 1.05, height: 2.1 }, // over the sink
          { x: 7.5, y: 7.6, width: 1.5, kind: 'window' },
          { x: 7.5, y: 4.9, width: 0.7, kind: 'window' },
          { x: 7.5, y: 3.1, width: 0.6, kind: 'window' },
          { x: 2.6, y: 1.7, width: 0.7, kind: 'door', timber: true }, // bathroom
          { x: 3.9, y: 1.75, width: 0.8, kind: 'door', timber: true }, // back hall
        ],
        furniture: [
          { kind: 'stairStraight', x: 2.1, y: 3.36, rotation: Math.PI / 2 },
          // Living, open to the ridge, behind the big window.
          { kind: 'rug', x: 3.3, y: 7.5, rotation: Math.PI / 2, width: 3, depth: 2.4 },
          { kind: 'coffeeTable', x: 3, y: 7.5, rotation: Math.PI / 2, width: 1.1 },
          { kind: 'sofaL', x: 4.75, y: 7.4, rotation: Math.PI / 2 },
          // Its flue comes up under the chimney.
          { kind: 'woodStove', x: 1.13, y: 6.9, rotation: -Math.PI / 2 },
          { kind: 'firewood', x: 0.32, y: 5.95, rotation: -Math.PI / 2 },
          { kind: 'wallArt', x: 0.15, y: 7.65, rotation: -Math.PI / 2, width: 0.7 },
          { kind: 'plantPot', x: 0.5, y: 9.05 },
          { kind: 'plantPot', x: 7.05, y: 9.05, width: 0.5, depth: 0.5 },
          { kind: 'floorLamp', x: 5.95, y: 8.9 },
          { kind: 'diningSet', x: 5.7, y: 4.8 },
          // Kitchen, round the back corner.
          { kind: 'fridge', x: 4.3, y: 0.45 },
          { kind: 'counter', x: 5.71, y: 0.42, width: 2.1 },
          { kind: 'kitchen', x: 7.09, y: 1.4, rotation: Math.PI / 2, width: 2.5 },
          { kind: 'island', x: 5.45, y: 2.4, width: 1.8 },
          // Bathroom.
          { kind: 'shower', x: 0.58, y: 0.58, rotation: -Math.PI / 2 },
          { kind: 'toilet', x: 1.5, y: 0.47 },
          { kind: 'vanity', x: 1, y: 2.53, rotation: Math.PI },
          { kind: 'washer', x: 3.25, y: 2.45, rotation: Math.PI },
          // The deck at the front.
          { kind: 'deck', x: 4, y: 11.25, width: 8.6, depth: 3.3 },
          { kind: 'outdoorDining', x: 6, y: 11.2 },
          { kind: 'deckChair', x: 1.5, y: 11, rotation: -0.35 },
          { kind: 'deckChair', x: 2.9, y: 11, rotation: 0.35 },
          { kind: 'plantPot', x: 0.5, y: 10 },
          { kind: 'plantPot', x: 7.2, y: 10, width: 0.5, depth: 0.5 },
          // The back.
          { kind: 'deck', x: 4.6, y: -0.95, width: 5, depth: 1.7 },
          { kind: 'firewood', x: 5.7, y: -0.32, rotation: Math.PI, width: 1.8 },
          { kind: 'steppingStones', x: 3.25, y: -3.3, width: 1.1, depth: 3 },
          { kind: 'steppingStones', x: -1.8, y: 4.5, width: 1, depth: 3.2, rotation: Math.PI / 2 },
          { kind: 'shrub', x: 1, y: -0.9 },
          { kind: 'shrub', x: 7.8, y: -1 },
          { kind: 'shrub', x: -0.8, y: 6.6, width: 0.7, depth: 0.7 },
          { kind: 'shrub', x: -0.8, y: 2.6, width: 0.7, depth: 0.7 },
          { kind: 'grassClump', x: -1, y: 12 },
          { kind: 'grassClump', x: 9.2, y: 12.4 },
          { kind: 'shrub', x: 9.4, y: 10.6 },
          // Trees behind, clear of the views round the house.
          { kind: 'tree', x: -4.6, y: -5, width: 2.8, depth: 2.8 },
          { kind: 'tree', x: -1, y: -8.6, width: 3.2, depth: 3.2 },
          { kind: 'tree', x: 6.6, y: -9, width: 3.4, depth: 3.4 },
          { kind: 'tree', x: 11.4, y: -5.4, width: 2.8, depth: 2.8 },
        ],
        labels: [
          { x: 2.4, y: 5.4, nameKey: 'rooms.living' },
          { x: 1.35, y: 1.6, nameKey: 'rooms.bathroom' },
          { x: 3.25, y: 1.4, nameKey: 'rooms.entrance' },
        ],
      }),
    buildUpper: () =>
      buildFromSpec({
        width: 7.5,
        depth: 9.5,
        partitions: [],
        openings: [
          { x: 3.75, y: 9.5, width: 4.6, kind: 'window', sill: 0.15, raked: true },
          { x: 2.75, y: 0, width: 0.8, kind: 'window', sill: 0.85, height: 2.15 },
          { x: 4.75, y: 0, width: 0.8, kind: 'window', sill: 0.85, height: 2.15 },
        ],
        furniture: [
          { kind: 'floorVoid', x: 3.75, y: 7.45, width: 7.3, depth: 3.9 }, // open to the living room
          { kind: 'chimney', x: 1, y: 6.9 },
          { kind: 'skylight', x: 1.5, y: 1.9 },
          { kind: 'rug', x: 3.75, y: 1.5, width: 3, depth: 2 },
          { kind: 'bedDouble', x: 3.75, y: 1.12 },
          { kind: 'nightstand', x: 2.6, y: 0.32 },
          { kind: 'nightstand', x: 4.9, y: 0.32 },
          { kind: 'lowShelf', x: 0.95, y: 1.4, rotation: -Math.PI / 2, width: 2.2 },
          { kind: 'wallArt', x: 3.75, y: 0.15, width: 1.1 },
          { kind: 'desk', x: 6.05, y: 2.2, rotation: Math.PI / 2 },
          { kind: 'armchair', x: 5.6, y: 4.5, rotation: Math.PI * 0.75 },
          { kind: 'plantPot', x: 2, y: 4.9, width: 0.45, depth: 0.45 },
        ],
        labels: [{ x: 3.75, y: 4.4, nameKey: 'rooms.loft' }],
      }),
  },
  {
    id: 'tropical-pool-14x13',
    nameKey: 'templates.tropicalPool',
    width: 13.8,
    depth: 13.4,
    expectedRooms: 4,
    expectedOpenings: 33,
    finish: { ...TROPICAL, raise: 'none', curtains: true, yard: 'lawn' },
    build: () =>
      buildFromSpec({
        width: 13.8,
        depth: 13.4,
        // A long house with its stairs in a bay by the way in, and a living
        // room of one storey running out beside the pool.
        outline: [
          [0, 1.8, 5, 1.8],
          [5, 1.8, 5, 0],
          [5, 0, 8.2, 0],
          [8.2, 0, 8.2, 1.8],
          [8.2, 1.8, 13.8, 1.8],
          [13.8, 1.8, 13.8, 13.4],
          [13.8, 13.4, 8.7, 13.4],
          [8.7, 13.4, 8.7, 9.6],
          [8.7, 9.6, 0, 9.6],
          [0, 9.6, 0, 1.8],
        ],
        partitions: [
          [4.6, 1.8, 4.6, 9.6],
          [0, 4.4, 4.6, 4.4],
          [2.6, 1.8, 2.6, 4.4],
        ],
        openings: [
          { x: 7.6, y: 0, width: 0.95, kind: 'door', height: 2.4, timber: true }, // front door, beside the stairs
          { x: 6.05, y: 0, width: 1.2, kind: 'window', sill: 1.4, height: 2.4 },
          { x: 10.3, y: 1.8, width: 1.8, kind: 'window', sill: 1.05 },
          { x: 12.9, y: 1.8, width: 0.8, kind: 'door' }, // kitchen to the cars
          { x: 13.8, y: 6.6, width: 1.6, kind: 'window', sill: 0.6 },
          { x: 13.8, y: 12.75, width: 0.7, kind: 'window', tall: true },
          { x: 6.6, y: 9.6, width: 3.4, kind: 'door', sliding: true, tall: true, height: 2.4 },
          { x: 8.7, y: 11.6, width: 3, kind: 'door', sliding: true, tall: true, height: 2.4 },
          { x: 11.25, y: 13.4, width: 4, kind: 'door', sliding: true, tall: true, height: 2.4 },
          { x: 2.3, y: 9.6, width: 2.4, kind: 'door', sliding: true, tall: true, height: 2.4 },
          { x: 4.6, y: 5.5, width: 0.9, kind: 'door' }, // bedroom
          { x: 1.3, y: 4.4, width: 0.8, kind: 'door' }, // its bathroom
          { x: 4.6, y: 3.4, width: 0.8, kind: 'door' }, // washroom
          { x: 1.6, y: 1.8, width: 0.6, kind: 'window', sill: 1.4 },
          { x: 3.1, y: 1.8, width: 0.5, kind: 'window', sill: 1.4 },
          { x: 0, y: 8.8, width: 0.7, kind: 'window' },
        ],
        finishes: [
          { x: 6, y: 0, finish: { material: 'wood', color: '#A9774C' } },
          { x: 5, y: 1, finish: { material: 'wood', color: '#A9774C' } },
          { x: 8.2, y: 1, finish: { material: 'wood', color: '#A9774C' } },
          { x: 10, y: 13.4, finish: { material: 'wood', color: '#A9774C' } },
        ],
        furniture: [
          // Hall, dining and kitchen, one room with the living room.
          { kind: 'stairU', x: 6.05, y: 1.4 },
          { kind: 'shoeCabinet', x: 4.86, y: 4.35, rotation: -Math.PI / 2, width: 0.8 },
          { kind: 'diningSet', x: 6.8, y: 7.3, width: 2.4 },
          { kind: 'pendant', x: 6.8, y: 7.3, width: 1.8 },
          { kind: 'pendant', x: 10.9, y: 4.5, width: 1.6 },
          { kind: 'litShelf', x: 4.87, y: 7.5, rotation: -Math.PI / 2 },
          { kind: 'plantPot', x: 5.05, y: 9.2 },
          { kind: 'plantPot', x: 8.3, y: 9.2 },
          { kind: 'fridge', x: 8.75, y: 2.25 },
          { kind: 'counter', x: 10.3, y: 2.2, width: 2.4 },
          { kind: 'kitchen', x: 13.45, y: 4.2, rotation: Math.PI / 2, width: 2.4 },
          { kind: 'island', x: 10.9, y: 4.5, width: 2.2, depth: 1.1 },
          // Living.
          { kind: 'rug', x: 11.6, y: 10.9, rotation: Math.PI / 2, width: 3.4, depth: 2.6 },
          { kind: 'sofaL', x: 10.3, y: 10.9, rotation: -Math.PI / 2 },
          { kind: 'roundTables', x: 11.8, y: 10.9, rotation: Math.PI / 2 },
          { kind: 'mediaWall', x: 13.48, y: 10.7, rotation: Math.PI / 2 },
          { kind: 'armchair', x: 11.7, y: 8.7 },
          { kind: 'floorLamp', x: 9.3, y: 9.95 },
          { kind: 'plantPot', x: 13.3, y: 13 },
          // Bedroom downstairs, with its bathroom, and the washroom.
          { kind: 'rug', x: 2, y: 6.95, width: 2.8, depth: 2.6 },
          { kind: 'bedDouble', x: 1.15, y: 6.95, rotation: -Math.PI / 2 },
          { kind: 'nightstand', x: 0.35, y: 5.8, rotation: -Math.PI / 2 },
          { kind: 'nightstand', x: 0.35, y: 8.1, rotation: -Math.PI / 2 },
          { kind: 'wardrobe', x: 3.1, y: 4.76, width: 1.8 },
          { kind: 'tv', x: 4.28, y: 7.4, rotation: Math.PI / 2, width: 1.4 },
          { kind: 'shower', x: 0.6, y: 2.4 },
          { kind: 'toilet', x: 1.6, y: 2.25 },
          { kind: 'vanity', x: 2.3, y: 3.2, rotation: Math.PI / 2, width: 0.9 },
          { kind: 'toilet', x: 3.1, y: 2.25 },
          { kind: 'vanity', x: 4, y: 2.1, width: 0.8 },
          { kind: 'washer', x: 2.98, y: 3.95, rotation: -Math.PI / 2 },
          // Veranda, deck and pool, in the bend.
          { kind: 'veranda', x: 3.9, y: 10.92, width: 7.2, depth: 2.4 },
          { kind: 'outdoorSofa', x: 2.2, y: 10.4 },
          { kind: 'outdoorTable', x: 2.2, y: 11.3 },
          { kind: 'outdoorDining', x: 5.7, y: 10.95 },
          { kind: 'deck', x: 4.2, y: 14.95, width: 8.8, depth: 5.6 },
          { kind: 'pool', x: 4.1, y: 15.75, width: 7.4, depth: 3.4 },
          { kind: 'lounger', x: 2.6, y: 13.05, rotation: Math.PI / 2 },
          { kind: 'lounger', x: 5.2, y: 13.05, rotation: Math.PI / 2 },
          { kind: 'canopy', x: 11.05, y: 13.9, width: 6.3, depth: 0.8 },
          { kind: 'canopy', x: 8.3, y: 11.65, rotation: Math.PI / 2, width: 3.7, depth: 0.8 },
          { kind: 'patio', x: 11.25, y: 14.4, width: 5.2, depth: 1.9 },
          { kind: 'patio', x: 8.05, y: 10.92, width: 1.1, depth: 2.4 },
          // Three dogs: one running round the lawn, one asking to join in, one watching.
          { kind: 'dogRunning', x: 12.7, y: 18.35 },
          { kind: 'dogPlaying', x: 11.6, y: 16.4, rotation: -Math.PI / 10 },
          { kind: 'dogBlack', x: 12.9, y: 15.8, rotation: -Math.PI / 3 },
          // Way in, and room for two cars.
          { kind: 'canopy', x: 7.6, y: -0.7, rotation: Math.PI, width: 2.4, depth: 1.2 },
          { kind: 'patio', x: 7.6, y: -0.9, width: 2, depth: 1.6 },
          { kind: 'steppingStones', x: 7.6, y: -3.5, width: 1.3, depth: 3.4 },
          { kind: 'patio', x: 11.6, y: -2.3, width: 5.2, depth: 5.4 },
          // The garden.
          { kind: 'hedge', x: -1.9, y: 6, rotation: Math.PI / 2, width: 22 },
          { kind: 'hedge', x: 15.9, y: 6, rotation: Math.PI / 2, width: 22 },
          { kind: 'hedge', x: 2.2, y: -5.2, width: 8 },
          { kind: 'planterBed', x: 3, y: 1.2, width: 3.2, depth: 0.8 },
          { kind: 'planterBed', x: 9.95, y: 16.2, width: 1.9 },
          { kind: 'patio', x: 12.4, y: 16.05, width: 2.9, depth: 1.4 },
          { kind: 'shrub', x: 9.4, y: 17.4 },
          { kind: 'shrub', x: 8.6, y: 18.4 },
          { kind: 'grassClump', x: 9.2, y: 15.6 },
          { kind: 'grassClump', x: 14.3, y: 14.6 },
          { kind: 'grassClump', x: 10.4, y: 17.5 },
          { kind: 'tree', x: 1.6, y: -3.2, width: 2.4, depth: 2.4 },
          { kind: 'palm', x: -0.9, y: 13.2 },
          { kind: 'palm', x: -0.8, y: 18.4 },
          { kind: 'palm', x: 5.4, y: 19 },
          { kind: 'palm', x: 5, y: -2.4 },
          { kind: 'flowerClump', x: 10.6, y: 17.1 },
          { kind: 'flowerClump', x: 9.3, y: 16.9 },
          { kind: 'flowerClump', x: 0.7, y: 0.6 },
          { kind: 'flowerClump', x: 5.7, y: -0.7 },
          { kind: 'acUnit', x: 14.15, y: 7.8, rotation: -Math.PI / 2 },
          { kind: 'gardenLight', x: 6.7, y: -2.6 },
          { kind: 'gardenLight', x: 8.5, y: -4.4 },
          { kind: 'gardenLight', x: 9, y: 14.9 },
          { kind: 'gardenLight', x: 14.4, y: 15.9 },
        ],
        labels: [
          { x: 9.8, y: 6.6, nameKey: 'rooms.livingKitchen' },
          { x: 2.6, y: 6, nameKey: 'rooms.bedroom1' },
          { x: 1.3, y: 3, nameKey: 'rooms.bathroom' },
          { x: 3.6, y: 3, nameKey: 'rooms.washroom' },
        ],
      }),
    buildUpper: () =>
      buildFromSpec({
        width: 13.8,
        depth: 13.4,
        outline: [
          [0, 1.8, 5, 1.8],
          [5, 1.8, 5, 0],
          [5, 0, 8.2, 0],
          [8.2, 0, 8.2, 1.8],
          [8.2, 1.8, 13.8, 1.8],
          [13.8, 1.8, 13.8, 9.6],
          [13.8, 9.6, 0, 9.6],
          [0, 9.6, 0, 1.8],
        ],
        partitions: [
          [4.6, 1.8, 4.6, 9.6],
          [0, 4.9, 4.6, 4.9],
          [0, 6.5, 4.6, 6.5],
          [8.7, 1.8, 8.7, 9.6],
          [8.7, 5, 13.8, 5],
          [10.9, 1.8, 10.9, 5],
        ],
        openings: [
          { x: 6.05, y: 0, width: 1.4, kind: 'window', sill: 0.5, height: 2.4 },
          { x: 7.6, y: 0, width: 0.6, kind: 'window', sill: 0.5, height: 2.4 },
          { x: 6.65, y: 9.6, width: 3, kind: 'window', sill: 0.4, height: 2.4 },
          { x: 8.7, y: 5.6, width: 0.9, kind: 'door' }, // main bedroom
          { x: 9.9, y: 5, width: 0.8, kind: 'door' }, // its closet
          { x: 10.9, y: 3.5, width: 0.8, kind: 'door' }, // its bathroom
          { x: 11.25, y: 9.6, width: 3.4, kind: 'door', sliding: true, tall: true, height: 2.4 }, // terrace
          { x: 13.8, y: 5.5, width: 0.5, kind: 'window' },
          { x: 9.8, y: 1.8, width: 0.6, kind: 'window', sill: 1.4 },
          { x: 12.75, y: 1.8, width: 1, kind: 'window', sill: 1.2 },
          { x: 13.8, y: 3.2, width: 0.5, kind: 'window', sill: 1.4 },
          { x: 4.6, y: 4.2, width: 0.85, kind: 'door' }, // bedroom 2
          { x: 4.6, y: 5.8, width: 0.75, kind: 'door' }, // bathroom
          { x: 4.6, y: 7.1, width: 0.85, kind: 'door' }, // bedroom 3
          { x: 2.1, y: 1.8, width: 1.6, kind: 'window' },
          { x: 2.3, y: 9.6, width: 2.2, kind: 'window', sill: 0.4, height: 2.4 },
          { x: 0, y: 5.7, width: 0.6, kind: 'window', sill: 1.4 },
        ],
        finishes: [
          { x: 6, y: 0, finish: { material: 'wood', color: '#A9774C' } },
          { x: 5, y: 1, finish: { material: 'wood', color: '#A9774C' } },
          { x: 8.2, y: 1, finish: { material: 'wood', color: '#A9774C' } },
          { x: 6.65, y: 9.6, finish: { material: 'wood', color: '#A9774C' } },
        ],
        furniture: [
          // Open terrace on the roof of the living room.
          { kind: 'balconyRail', x: 11.25, y: 11.55, width: 5.3, depth: 3.9 },
          // Family lounge.
          { kind: 'rug', x: 6.4, y: 7.1, rotation: Math.PI / 2, width: 2.8, depth: 2.2 },
          { kind: 'sofa', x: 5.15, y: 7.1, rotation: -Math.PI / 2 },
          { kind: 'coffeeTable', x: 6.5, y: 7.1, rotation: Math.PI / 2, width: 1, depth: 0.6 },
          { kind: 'tv', x: 8.38, y: 7.2, rotation: Math.PI / 2, width: 1.6 },
          { kind: 'plantPot', x: 5.1, y: 9.05, width: 0.45, depth: 0.45 },
          { kind: 'plantPot', x: 8.2, y: 9.05, width: 0.45, depth: 0.45 },
          { kind: 'desk', x: 8.15, y: 3.4, rotation: Math.PI / 2 },
          { kind: 'sideTable', x: 5.05, y: 8.4 },
          // Main bedroom, its closet and bathroom.
          { kind: 'rug', x: 11.8, y: 7.4, width: 2.8, depth: 2.8 },
          { kind: 'bedDouble', x: 12.65, y: 7.4, rotation: Math.PI / 2, width: 1.8 },
          { kind: 'nightstand', x: 13.45, y: 6.2, rotation: Math.PI / 2 },
          { kind: 'nightstand', x: 13.45, y: 8.6, rotation: Math.PI / 2 },
          { kind: 'tv', x: 9.08, y: 7.6, rotation: -Math.PI / 2, width: 1.6 },
          { kind: 'bench', x: 11.35, y: 7.4, rotation: Math.PI / 2 },
          { kind: 'dressingTable', x: 12.1, y: 5.5 },
          { kind: 'plantPot', x: 9.25, y: 9.05, width: 0.45, depth: 0.45 },
          { kind: 'closet', x: 9.04, y: 3.4, rotation: -Math.PI / 2, width: 2.8 },
          { kind: 'toilet', x: 11.3, y: 2.25 },
          { kind: 'bathtub', x: 12.75, y: 2.3, width: 1.7 },
          { kind: 'shower', x: 13.25, y: 4.45, rotation: Math.PI / 2 },
          { kind: 'vanity', x: 11.9, y: 4.68, rotation: Math.PI, width: 1.2 },
          // Bedrooms 2 and 3 and the bathroom between them.
          { kind: 'rug', x: 2, y: 3.35, width: 2.6, depth: 2.2 },
          { kind: 'bedDouble', x: 1.15, y: 3.35, rotation: -Math.PI / 2 },
          { kind: 'nightstand', x: 0.35, y: 2.25, rotation: -Math.PI / 2 },
          { kind: 'nightstand', x: 0.35, y: 4.45, rotation: -Math.PI / 2 },
          { kind: 'wardrobe', x: 2.9, y: 4.55, rotation: Math.PI, width: 1.4 },
          { kind: 'desk', x: 3.8, y: 2.4, width: 1.2 },
          { kind: 'rug', x: 2, y: 8.05, width: 2.6, depth: 2.2 },
          { kind: 'bedDouble', x: 1.15, y: 8.05, rotation: -Math.PI / 2 },
          { kind: 'nightstand', x: 0.35, y: 6.95, rotation: -Math.PI / 2 },
          { kind: 'nightstand', x: 0.35, y: 9.15, rotation: -Math.PI / 2 },
          { kind: 'wardrobe', x: 2.9, y: 6.86, width: 1.4 },
          { kind: 'desk', x: 4, y: 8.75, rotation: Math.PI / 2, width: 1.2 },
          { kind: 'bathtub', x: 0.5, y: 5.7, rotation: -Math.PI / 2, width: 1.45 },
          { kind: 'toilet', x: 1.8, y: 5.35 },
          { kind: 'vanity', x: 2.9, y: 5.2, width: 1 },
        ],
        labels: [
          { x: 6.6, y: 5, nameKey: 'rooms.family' },
          { x: 10.6, y: 6, nameKey: 'rooms.master' },
          { x: 9.9, y: 3.4, nameKey: 'rooms.walkIn' },
          { x: 12.3, y: 3.4, nameKey: 'rooms.masterBath' },
          { x: 2.8, y: 3.4, nameKey: 'rooms.bedroom2' },
          { x: 2.8, y: 8, nameKey: 'rooms.bedroom3' },
          { x: 3, y: 6, nameKey: 'rooms.bathroom' },
        ],
      }),
  },
  {
    /**
     * After a photo the owner sent of a small house seen from the front only.
     * The width is scaled off its door; the depth, the other sides and the
     * rooms are our own.
     */
    id: 'small-porch-4x6',
    nameKey: 'templates.smallPorch',
    width: 4.3,
    depth: 6,
    expectedRooms: 3,
    expectedOpenings: 7,
    finish: { ...SMALL_PORCH, raise: 'none', curtains: false, yard: 'lawn' },
    build: () => {
      const finish = { color: '#F4F1EA', lowerColor: '#A9B7C7' }
      return buildFromSpec({
        width: 4.3,
        depth: 6,
        partitions: [
          [0, 2.9, 4.3, 2.9], // living room from the back
          [1.5, 0, 1.5, 2.9], // bathroom from the bedroom
        ],
        openings: [
          { x: 0.95, y: 6, width: 1.2, kind: 'door', glazed: true, height: 2.05 },
          { x: 1.92, y: 6, width: 0.54, kind: 'window', sill: 0.3, height: 2.05, timber: true },
          { x: 0, y: 1.5, width: 0.5, kind: 'window', sill: 1.4, height: 2.05 }, // bathroom
          { x: 3.1, y: 0, width: 1.32, kind: 'window' }, // bedroom
          { x: 4.3, y: 5.2, width: 1, kind: 'window' }, // living room
          { x: 1.05, y: 2.9, width: 0.7, kind: 'door' },
          { x: 1.97, y: 2.9, width: 0.8, kind: 'door' },
        ],
        finishes: [
          { x: 3, y: 6, finish },
          { x: 0.5, y: 0, finish },
          { x: 3, y: 0, finish },
          { x: 0, y: 1, finish },
          { x: 0, y: 4, finish },
          { x: 4.3, y: 1, finish },
          { x: 4.3, y: 4, finish },
        ],
        furniture: [
          // Living room, with a short kitchen run in its back corner.
          { kind: 'rug', x: 2.65, y: 4.75, rotation: Math.PI / 2, width: 1.4, depth: 1.2 },
          { kind: 'sofa', x: 3.76, y: 5.18, rotation: Math.PI / 2, width: 1.36 },
          { kind: 'coffeeTable', x: 2.75, y: 4.72, rotation: Math.PI / 2, width: 0.65, depth: 0.45 },
          { kind: 'tv', x: 0.32, y: 4.15, rotation: -Math.PI / 2, width: 1.2 },
          { kind: 'fridge', x: 2.75, y: 3.29 },
          { kind: 'kitchen', x: 3.89, y: 3.73, rotation: Math.PI / 2, width: 1.5 },
          { kind: 'shoeCabinet', x: 2.72, y: 5.7, rotation: Math.PI, width: 1 },
          // Bedroom.
          { kind: 'bedDouble', x: 3.18, y: 0.93, rotation: Math.PI / 2 },
          { kind: 'nightstand', x: 3.98, y: 1.97, rotation: Math.PI / 2 },
          { kind: 'closet', x: 3.08, y: 2.56, rotation: Math.PI, width: 1.3 },
          // Bathroom.
          { kind: 'shower', x: 0.58, y: 0.58, rotation: -Math.PI / 2 },
          { kind: 'toilet', x: 0.47, y: 1.5, rotation: -Math.PI / 2 },
          { kind: 'vanity', x: 0.36, y: 2.33, rotation: -Math.PI / 2, width: 0.8 },
          // The front.
          { kind: 'porch', x: 2.15, y: 6.95, width: 4.4, depth: 1.7 },
          { kind: 'deckChair', x: 3.45, y: 6.85, rotation: -0.2 },
          { kind: 'plantPot', x: 2.7, y: 6.4, width: 0.4, depth: 0.4 },
          { kind: 'steppingStones', x: 2.3, y: 9.35, width: 1.1, depth: 3 },
          { kind: 'shrub', x: 0.6, y: 8.25, width: 0.7, depth: 0.7 },
          { kind: 'shrub', x: 3.5, y: 8.3, width: 0.8, depth: 0.8 },
          { kind: 'grassClump', x: 4.35, y: 8.3, width: 0.7, depth: 0.7 },
          { kind: 'shrub', x: -0.8, y: 5.2, width: 0.7, depth: 0.7 },
          { kind: 'tree', x: -2.6, y: -2.6, width: 3.4, depth: 3.4 },
          { kind: 'tree', x: 4.8, y: -4.2, width: 2.6, depth: 2.6 },
        ],
        labels: [
          { x: 2.1, y: 4, nameKey: 'rooms.living' },
          { x: 2, y: 2.2, nameKey: 'rooms.bedroom' },
          { x: 1.1, y: 1.8, nameKey: 'rooms.bathroom' },
        ],
      })
    },
  },
  {
    /** Our own design, after `small-porch-4x6`: a family of four, the long side to the front. */
    id: 'small-porch-8x6',
    nameKey: 'templates.smallPorchWide',
    width: 7.8,
    depth: 6,
    expectedRooms: 4,
    expectedOpenings: 11,
    finish: { ...SMALL_PORCH_WIDE, raise: 'none', curtains: false, yard: 'lawn' },
    build: () => {
      const finish = { color: '#F4F1EA', lowerColor: '#A8B8A0' }
      return buildFromSpec({
        width: 7.8,
        depth: 6,
        partitions: [
          [4.1, 6, 4.1, 0], // bedrooms from the living room, whose doors open into them
          [4.1, 3, 7.8, 3], // one bedroom from the other
          [0, 1.9, 2.2, 1.9], // bathroom, with the kitchen beside it
          [2.2, 0, 2.2, 1.9],
        ],
        openings: [
          { x: 2.2, y: 6, width: 1.2, kind: 'door', glazed: true, height: 2.05 },
          { x: 0.85, y: 6, width: 0.9, kind: 'window' },
          { x: 3.3, y: 6, width: 0.54, kind: 'window', sill: 0.3, height: 2.05, timber: true },
          { x: 5.95, y: 6, width: 1.8, kind: 'window' }, // bedroom 1
          { x: 7.8, y: 1.52, width: 0.8, kind: 'window' }, // bedroom 2, between the beds
          { x: 6.4, y: 0, width: 1.32, kind: 'window' },
          { x: 1.3, y: 0, width: 0.5, kind: 'window', sill: 1.4, height: 2.05 }, // bathroom
          { x: 0, y: 4.3, width: 1.4, kind: 'window' }, // living room
          { x: 1.12, y: 1.9, width: 0.7, kind: 'door' },
          { x: 4.1, y: 3.5, width: 0.8, kind: 'door' },
          { x: 4.1, y: 2.45, width: 0.8, kind: 'door' },
        ],
        finishes: [
          { x: 3, y: 6, finish },
          { x: 6, y: 6, finish },
          { x: 7.8, y: 1, finish },
          { x: 7.8, y: 4, finish },
          { x: 1, y: 0, finish },
          { x: 3, y: 0, finish },
          { x: 6, y: 0, finish },
          { x: 0, y: 1, finish },
          { x: 0, y: 4, finish },
        ],
        furniture: [
          // Kitchen in its own bay, a table for four, and the living room.
          { kind: 'kitchen', x: 3.15, y: 0.41, width: 1.78 },
          { kind: 'fridge', x: 1.86, y: 2.29 },
          { kind: 'diningSet', x: 2.8, y: 3, width: 1.2, depth: 1.6 },
          { kind: 'rug', x: 1.5, y: 4.3, rotation: Math.PI / 2, width: 1.8, depth: 1.2 },
          { kind: 'sofa', x: 0.55, y: 4.3, rotation: -Math.PI / 2, width: 1.7 },
          { kind: 'coffeeTable', x: 1.5, y: 4.25, rotation: Math.PI / 2, width: 0.8, depth: 0.45 },
          { kind: 'tv', x: 3.82, y: 4.75, rotation: Math.PI / 2, width: 1.3 },
          { kind: 'shoeCabinet', x: 0.85, y: 5.69, rotation: Math.PI, width: 1 },
          // Bathroom.
          { kind: 'shower', x: 0.58, y: 0.58, rotation: -Math.PI / 2 },
          { kind: 'toilet', x: 1.35, y: 0.47 },
          { kind: 'vanity', x: 1.88, y: 1.38, rotation: Math.PI / 2, width: 0.8 },
          { kind: 'washer', x: 0.42, y: 1.52, rotation: -Math.PI / 2 },
          // Bedroom 1.
          { kind: 'bedDouble', x: 6.68, y: 4.5, rotation: Math.PI / 2 },
          { kind: 'nightstand', x: 7.48, y: 3.45, rotation: Math.PI / 2 },
          { kind: 'nightstand', x: 7.48, y: 5.55, rotation: Math.PI / 2 },
          { kind: 'wardrobe', x: 4.47, y: 5.1, rotation: -Math.PI / 2, width: 1.3 },
          // Bedroom 2.
          { kind: 'bedSingle', x: 6.68, y: 0.62, rotation: Math.PI / 2 },
          { kind: 'bedSingle', x: 6.68, y: 2.43, rotation: Math.PI / 2 },
          { kind: 'nightstand', x: 7.48, y: 1.52, rotation: Math.PI / 2 },
          { kind: 'wardrobe', x: 4.85, y: 0.41, width: 1.3 },
          // The porch, on the living room's half only.
          { kind: 'porch', x: 2.05, y: 6.95, width: 4.1, depth: 1.7 },
          { kind: 'outdoorChair', x: 0.75, y: 6.75, rotation: -0.25 },
          { kind: 'outdoorChair', x: 3.45, y: 6.8, rotation: 0.25 },
          { kind: 'plantPot', x: 0.3, y: 7.42, width: 0.35, depth: 0.35 },
          // Planting under the bedroom window, and the garden.
          { kind: 'planterBed', x: 6.05, y: 6.6, width: 3, depth: 0.8 },
          { kind: 'flowerClump', x: 5.2, y: 7.5, width: 0.7, depth: 0.7 },
          { kind: 'flowerClump', x: 6.9, y: 7.5, width: 0.7, depth: 0.7 },
          { kind: 'steppingStones', x: 2.2, y: 9.35, width: 1.1, depth: 3 },
          { kind: 'shrub', x: 0.7, y: 8.3, width: 0.7, depth: 0.7 },
          { kind: 'grassClump', x: 3.8, y: 8.4, width: 0.7, depth: 0.7 },
          { kind: 'shrub', x: 8.6, y: 5.4, width: 0.8, depth: 0.8 },
          { kind: 'tree', x: -2.8, y: 1, width: 3, depth: 3 },
          { kind: 'tree', x: 9.4, y: -3, width: 3.4, depth: 3.4 },
        ],
        labels: [
          { x: 2, y: 3.6, nameKey: 'rooms.livingKitchen' },
          { x: 5.2, y: 4.4, nameKey: 'rooms.bedroom1' },
          { x: 5.2, y: 1.6, nameKey: 'rooms.bedroom2' },
          { x: 1.2, y: 1.2, nameKey: 'rooms.bathroom' },
        ],
      })
    },
  },
  {
    /** Our own design, after `small-porch-4x6`: for a narrow plot, the short side to the front. */
    id: 'small-porch-4x9',
    nameKey: 'templates.smallPorchNarrow',
    width: 4,
    depth: 9,
    expectedRooms: 4,
    expectedOpenings: 12,
    finish: { ...SMALL_PORCH_NARROW, raise: 'none', curtains: false, yard: 'lawn' },
    build: () => {
      const finish = { color: '#F6F2EA', lowerColor: '#C9A98A' }
      return buildFromSpec({
        width: 4,
        depth: 9,
        partitions: [
          [4, 2.9, 0, 2.9], // bedroom, at the end of the passage
          [3, 2.9, 3, 6.1], // the passage, part of the living room
          [0, 4.4, 3, 4.4], // bathroom from the study
          [0, 6.1, 3, 6.1], // study from the living room
        ],
        openings: [
          { x: 2.1, y: 9, width: 1.2, kind: 'door', glazed: true, height: 2.05 },
          { x: 0.8, y: 9, width: 0.8, kind: 'window' },
          { x: 3.2, y: 9, width: 0.54, kind: 'window', sill: 0.3, height: 2.05, timber: true },
          { x: 0, y: 7.95, width: 1.32, kind: 'window' }, // living room
          { x: 0, y: 5.25, width: 0.9, kind: 'window' }, // study
          { x: 0, y: 3.65, width: 0.5, kind: 'window', sill: 1.4, height: 2.05 }, // bathroom
          { x: 4, y: 4.5, width: 0.8, kind: 'window' }, // passage
          { x: 4, y: 1.3, width: 1, kind: 'window' }, // bedroom
          { x: 2.3, y: 0, width: 1.32, kind: 'window', sill: 1.3, height: 2.05 },
          { x: 3.45, y: 2.9, width: 0.75, kind: 'door' },
          { x: 3, y: 3.85, width: 0.7, kind: 'door' },
          { x: 3, y: 5.05, width: 0.75, kind: 'door' },
        ],
        finishes: [
          { x: 3, y: 9, finish },
          { x: 1, y: 0, finish },
          { x: 0, y: 1, finish },
          { x: 0, y: 3.5, finish },
          { x: 0, y: 5, finish },
          { x: 0, y: 8, finish },
          { x: 4, y: 1, finish },
          { x: 4, y: 5, finish },
        ],
        furniture: [
          // Kitchen in one line along the study's wall, then the living room.
          { kind: 'fridge', x: 0.44, y: 6.49 },
          { kind: 'kitchen', x: 1.7, y: 6.46, width: 1.85 },
          { kind: 'sofa', x: 0.55, y: 7.95, rotation: -Math.PI / 2, width: 1.5 },
          { kind: 'sideTable', x: 1.27, y: 7.5, width: 0.42, depth: 0.42 },
          { kind: 'tv', x: 3.67, y: 7.8, rotation: Math.PI / 2, width: 1.2 },
          // Study.
          { kind: 'desk', x: 0.62, y: 5.25, rotation: -Math.PI / 2 },
          { kind: 'shelf', x: 2.2, y: 5.84, rotation: Math.PI, width: 1.2 },
          // Bathroom.
          { kind: 'shower', x: 0.58, y: 3.43, rotation: -Math.PI / 2 },
          { kind: 'toilet', x: 1.45, y: 3.32 },
          { kind: 'vanity', x: 2.4, y: 3.21, width: 0.8 },
          // Bedroom.
          { kind: 'bedDouble', x: 2.3, y: 1.12 },
          { kind: 'nightstand', x: 1.26, y: 0.33 },
          { kind: 'nightstand', x: 3.34, y: 0.33 },
          { kind: 'wardrobe', x: 0.42, y: 1.75, rotation: -Math.PI / 2, width: 1.3 },
          // The porch, deep enough to sit out on.
          { kind: 'porch', x: 2, y: 10.2, width: 4.1, depth: 2.2 },
          { kind: 'deckChair', x: 0.7, y: 10.1, rotation: 0.2 },
          { kind: 'deckChair', x: 3.35, y: 10.1, rotation: -0.2 },
          { kind: 'plantPot', x: 0.35, y: 9.35, width: 0.4, depth: 0.4 },
          { kind: 'plantPot', x: 3.65, y: 9.35, width: 0.4, depth: 0.4 },
          // The garden.
          { kind: 'steppingStones', x: 2.15, y: 12.85, width: 1.1, depth: 3 },
          { kind: 'grassClump', x: 0.5, y: 11.8, width: 0.7, depth: 0.7 },
          { kind: 'grassClump', x: 3.6, y: 11.8, width: 0.7, depth: 0.7 },
          { kind: 'planterBed', x: 4.6, y: 6.6, rotation: Math.PI / 2, width: 3, depth: 0.7 },
          { kind: 'shrub', x: -0.7, y: 8.2, width: 0.7, depth: 0.7 },
          { kind: 'tree', x: -2.6, y: 2, width: 3, depth: 3 },
          { kind: 'tree', x: 6.6, y: -1.5, width: 2.8, depth: 2.8 },
        ],
        labels: [
          { x: 2.2, y: 7.7, nameKey: 'rooms.living' },
          { x: 1.6, y: 5.2, nameKey: 'rooms.work' },
          { x: 1.7, y: 4, nameKey: 'rooms.bathroom' },
          { x: 2.1, y: 2.5, nameKey: 'rooms.bedroom' },
        ],
      })
    },
  },
]
