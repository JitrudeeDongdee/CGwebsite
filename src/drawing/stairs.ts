import type { DrawFixture, DrawingState, FixtureKind, Point } from './types'

/**
 * Stairs, as pure geometry. The plan symbol, the 3D model and the opening in
 * the floor above are all derived from here, so they cannot disagree.
 *
 * Local frame as for every fixture: centred, in metres, -y at the back. Each
 * flight starts at the front (+y), on the left.
 */

export const STAIR_KINDS = ['stairStraight', 'stairL', 'stairU'] as const satisfies readonly FixtureKind[]
export type StairKind = (typeof STAIR_KINDS)[number]

export function isStair(kind: FixtureKind): kind is StairKind {
  return (STAIR_KINDS as readonly FixtureKind[]).includes(kind)
}

/** Risers from one floor to the next; the last one lands on the upper floor. */
export const STAIR_RISERS = 16
const TREADS = STAIR_RISERS - 1
/** Treads in each flight of a stair that turns; the landing is the one between. */
const HALF = (TREADS - 1) / 2

/** A point at a height, counted in risers above the lower floor. */
export interface StairPoint extends Point {
  step: number
}

export interface StairTread {
  x: number
  y: number
  width: number
  depth: number
  step: number
  landing?: boolean
}

export interface StairPlan {
  treads: StairTread[]
  /** Both edges of every flight and landing: where a handrail runs. */
  rails: [StairPoint, StairPoint][]
  /** The sloping edges only: where a stringer runs. */
  stringers: [StairPoint, StairPoint][]
  /** Walking line, bottom to top. */
  path: Point[]
  /** The opening it needs in the floor above. */
  outline: Point[]
  /** Which edge of `outline` (from this corner to the next) you step off at. */
  arrival: number
}

export function stairPlan(kind: StairKind, w: number, d: number): StairPlan {
  const l = -w / 2
  const r = w / 2
  const back = -d / 2
  const front = d / 2

  if (kind === 'stairStraight') {
    const going = d / TREADS
    const edge = (x: number): [StairPoint, StairPoint] => [
      { x, y: front - going / 2, step: 1 },
      { x, y: back + going / 2, step: TREADS },
    ]
    const sides = [edge(l), edge(r)]
    return {
      treads: Array.from({ length: TREADS }, (_, i) => ({
        x: 0,
        y: front - (i + 0.5) * going,
        width: w,
        depth: going,
        step: i + 1,
      })),
      rails: sides,
      stringers: sides,
      path: [{ x: 0, y: front }, { x: 0, y: back }],
      outline: [{ x: l, y: back }, { x: r, y: back }, { x: r, y: front }, { x: l, y: front }],
      arrival: 0,
    }
  }

  const turnsBack = kind === 'stairU'
  // Two flights side by side with a small well between, or one round a corner.
  const flight = turnsBack ? (w - 0.1) / 2 : Math.min(w, d) * 0.34
  const mid = HALF + 1
  const inner = l + flight
  const shelf = back + flight // the landing's front edge
  const going = (front - shelf) / HALF

  const up = (x: number): [StairPoint, StairPoint] => [
    { x, y: front - going / 2, step: 1 },
    { x, y: shelf, step: mid },
  ]
  const first: StairTread[] = Array.from({ length: HALF }, (_, i) => ({
    x: l + flight / 2,
    y: front - (i + 0.5) * going,
    width: flight,
    depth: going,
    step: i + 1,
  }))

  if (turnsBack) {
    const down = (x: number): [StairPoint, StairPoint] => [
      { x, y: shelf, step: mid },
      { x, y: front - going / 2, step: TREADS },
    ]
    const sides = [up(l), up(inner), down(r - flight), down(r)]
    return {
      treads: [
        ...first,
        { x: 0, y: back + flight / 2, width: w, depth: flight, step: mid, landing: true },
        ...first.map((tread, i) => ({
          ...tread,
          x: r - flight / 2,
          y: shelf + (i + 0.5) * going,
          step: mid + 1 + i,
        })),
      ],
      rails: [
        ...sides,
        [{ x: l, y: shelf, step: mid }, { x: l, y: back, step: mid }],
        [{ x: l, y: back, step: mid }, { x: r, y: back, step: mid }],
        [{ x: r, y: back, step: mid }, { x: r, y: shelf, step: mid }],
      ],
      stringers: sides,
      path: [
        { x: l + flight / 2, y: front },
        { x: l + flight / 2, y: back + flight / 2 },
        { x: r - flight / 2, y: back + flight / 2 },
        { x: r - flight / 2, y: front },
      ],
      outline: [
        { x: r, y: front },
        { x: r - flight, y: front },
        { x: l, y: front },
        { x: l, y: back },
        { x: r, y: back },
      ],
      arrival: 0,
    }
  }

  const across = (r - inner) / HALF
  const over = (y: number): [StairPoint, StairPoint] => [
    { x: inner, y, step: mid },
    { x: r - across / 2, y, step: TREADS },
  ]
  const sides = [up(l), up(inner), over(back), over(shelf)]
  return {
    treads: [
      ...first,
      { x: l + flight / 2, y: back + flight / 2, width: flight, depth: flight, step: mid, landing: true },
      ...Array.from({ length: HALF }, (_, i) => ({
        x: inner + (i + 0.5) * across,
        y: back + flight / 2,
        width: across,
        depth: flight,
        step: mid + 1 + i,
      })),
    ],
    rails: [
      ...sides,
      [{ x: l, y: shelf, step: mid }, { x: l, y: back, step: mid }],
      [{ x: l, y: back, step: mid }, { x: inner, y: back, step: mid }],
    ],
    stringers: sides,
    path: [
      { x: l + flight / 2, y: front },
      { x: l + flight / 2, y: back + flight / 2 },
      { x: r, y: back + flight / 2 },
    ],
    outline: [
      { x: r, y: back },
      { x: r, y: shelf },
      { x: inner, y: shelf },
      { x: inner, y: front },
      { x: l, y: front },
      { x: l, y: back },
    ],
    arrival: 0,
  }
}

/** The hole a floor void, or a stair on the floor below, leaves in a floor. */
export function holeOutline(fixture: DrawFixture): Point[] {
  const { width: w, depth: d } = fixture
  const local = isStair(fixture.kind)
    ? stairPlan(fixture.kind, w, d).outline
    : [
        { x: -w / 2, y: -d / 2 },
        { x: w / 2, y: -d / 2 },
        { x: w / 2, y: d / 2 },
        { x: -w / 2, y: d / 2 },
      ]
  const cos = Math.cos(fixture.rotation)
  const sin = Math.sin(fixture.rotation)
  return local.map((p) => ({
    x: fixture.x + p.x * cos - p.y * sin,
    y: fixture.y + p.x * sin + p.y * cos,
  }))
}

/** Everything cut out of a storey's floor: its own voids, and stairs coming up. */
export function floorHoles(state?: DrawingState | null, below?: DrawingState | null): DrawFixture[] {
  return [
    ...(state?.fixtures.filter((f) => f.kind === 'floorVoid') ?? []),
    ...(below?.fixtures.filter((f) => isStair(f.kind)) ?? []),
  ]
}
