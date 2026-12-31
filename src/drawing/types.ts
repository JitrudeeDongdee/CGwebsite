export interface Point {
  x: number
  y: number
}

export interface DrawNode extends Point {
  id: string
}

/**
 * What one wall is finished in, overriding the whole-house choice.
 *
 * Inside and outside are separate, because they always are: the render this
 * was built from is charcoal cladding outside with timber accent panels, and
 * a room is painted on its own. A field left out falls back to the house
 * default, so a plan that sets nothing behaves exactly as before.
 */
export interface WallFinish {
  /** A `WallMaterial` from `materials.ts`; kept as a string so `drawing/types` stays dependency-free. */
  material?: string
  /** Outside face. */
  color?: string
  /** The room side, painted separately from the elevation. */
  insideColor?: string
  /** The foot of the outside face, to `DADO_HEIGHT`, where a wall is two colours. */
  lowerColor?: string
}

export interface DrawWall {
  id: string
  a: string
  b: string
  /** Per-wall finish; unset means the house default. */
  finish?: WallFinish
  /**
   * Wall thickness in metres, measured across the centreline that `a`/`b`
   * define. Optional so existing plans keep working; renderers fall back to
   * DEFAULT_WALL_THICKNESS.
   */
  thickness?: number
}

export type OpeningKind = 'door' | 'window'

/**
 * A door or window. Bound to a wall by distance along it rather than by
 * world position, so it stays put when the wall is moved or stretched.
 */
export interface DrawOpening {
  id: string
  wallId: string
  /** Centre of the opening, in metres from the wall's `a` end. */
  offset: number
  /** Clear width in metres. */
  width: number
  kind: OpeningKind
  /** A window that runs to the floor rather than sitting on a 0.9 m sill. */
  tall?: boolean
  /**
   * A sliding glazed door — two big panes on a track, as the reference
   * render's long elevation has. Still a `door` for counting and pricing,
   * because that is what it is; only how it is BUILT differs.
   */
  sliding?: boolean
  /**
   * Glazed wall to wall: the width is resolved against the wall it lands on
   * rather than stored, so it still spans after the wall is stretched.
   */
  fullWall?: boolean
  /**
   * A plain hole punched through the wall — no frame, no leaf, no glass.
   * A pass-through, or an opening between two rooms.
   */
  open?: boolean
  /** A pair of hinged leaves glazed in frosted panes. */
  double?: boolean
  /** One wide hinged leaf with two tall frosted panes side by side. */
  glazed?: boolean
  /** For a wet room. A door is one frosted pane in a slim metal frame; a window has frosted glass and no curtain. */
  frosted?: boolean
  /** A garage door: one wide panelled leaf that lifts. */
  garage?: boolean
  /** Head height above the floor, where it is not the standard one. */
  height?: number
  /** A window's sill above the floor, where it is not the standard one. */
  sill?: number
  /** A window running up into the gable above it, its head following the roof. */
  raked?: boolean
  /** The leaf in its own finish: a timber front door in a house with metal frames. */
  timber?: boolean
  /** A hinged door's own material, in place of the one that goes with the house's frames. */
  leaf?: DoorLeaf
}

export const DOOR_LEAVES = ['teak', 'oak', 'slats', 'white', 'upvc', 'steel', 'aluminium', 'smoked', 'reeded'] as const
export type DoorLeaf = (typeof DOOR_LEAVES)[number]

/** Everything about an opening beyond its kind, width and place. */
export type OpeningFlags = Pick<
  DrawOpening,
  'tall' | 'sliding' | 'fullWall' | 'open' | 'garage' | 'height' | 'sill' | 'raked' | 'timber' | 'double' | 'glazed' | 'frosted' | 'leaf'
>

export type FixtureKind =
  /** Not furniture: a region with no floor, cut out of the room it sits in. */
  | 'floorVoid'
  /** See `stairs.ts`. Placed on the lower floor; the one above is cut open. */
  | 'stairStraight'
  | 'stairL'
  | 'stairU'
  /** Hung on the outside of a wall. `balconyFrame` has a surround and a lid. */
  | 'balcony'
  | 'balconyFrame'
  /** A balcony with a timber rail in place of the glass. */
  | 'balconyWood'
  | 'balconyRail'
  /** A flat slab standing out over the ground floor, at its ceiling. */
  | 'canopy'
  /** A timber deck under a lean-to roof on posts, against a wall. */
  | 'veranda'
  /** A slab under a metal lean-to on two posts, with a low railing. */
  | 'porch'
  /** Let into the roof. */
  | 'skylight'
  /** Stands up through the roof. */
  | 'chimney'
  | 'column'
  | 'bedDouble'
  | 'bedSingle'
  | 'sofa'
  | 'table'
  | 'toilet'
  | 'sink'
  | 'kitchen'
  | 'sofaL'
  | 'coffeeTable'
  | 'diningRound'
  | 'chair'
  | 'fridge'
  | 'wardrobe'
  | 'nightstand'
  | 'shower'
  | 'tv'
  | 'campChair'
  | 'firePit'
  | 'pool'
  | 'patio'
  /** Timber boards laid flat, to put a table and chairs on. */
  | 'deck'
  | 'steppingStones'
  | 'hedge'
  | 'shrub'
  | 'grassClump'
  | 'planterBed'
  | 'tree'
  | 'gardenLight'
  | 'fencePanel'
  | 'lounger'
  | 'outdoorSofa'
  | 'outdoorChair'
  | 'outdoorTable'
  | 'outdoorDining'
  | 'bbq'
  | 'solar'
  | 'acUnit'
  | 'diningSet'
  | 'island'
  | 'rug'
  | 'plantPot'
  | 'floorLamp'
  | 'armchair'
  | 'counter'
  | 'vanity'
  | 'vanityScreen'
  | 'showerOpen'
  | 'bathtub'
  | 'desk'
  | 'shelf'
  /** Waist high: under a window or a sloping roof. */
  | 'lowShelf'
  | 'closet'
  /** Straw mats over a floor. */
  | 'tatami'
  /** A low table with cushions round it, for sitting on the floor. */
  | 'floorTable'
  | 'shoeCabinet'
  | 'washer'
  /** A low timber platform in the garden with a slatted back. */
  | 'deckBench'
  /** An iron stove on its hearth, with a flue up to the ceiling. */
  | 'woodStove'
  | 'firewood'
  /** Framed prints, hung on the wall behind them. */
  | 'wallArt'
  /** A low chair for a deck. */
  | 'deckChair'
  | 'palm'
  /** Broad leaves with red flower spikes. */
  | 'flowerClump'
  /** Two round coffee tables, the lower one tucked under the other. */
  | 'roundTables'
  | 'sideTable'
  /** A tall bookcase with a light under each shelf. */
  | 'litShelf'
  /** A timber wall with the TV on it, between lit shelves. */
  | 'mediaWall'
  /** Drawers in the middle of a walk-in closet. */
  | 'closetIsland'
  /** For the foot of a bed. */
  | 'bench'
  /** Lamps hanging from the ceiling, over a table or an island. */
  | 'pendant'
  /** With its mirror and stool. */
  | 'dressingTable'
  /** Standing free of the walls. */
  | 'ovalTub'
  | 'officeChair'
  /** Sitting up. One kind for each coat, so a saved plan keeps which is which. */
  | 'dogBrown'
  | 'dogBlack'
  | 'dogSpotted'
  /** Its size is the loop it runs, not the dog. */
  | 'dogRunning'
  /** Down in front, tail up. */
  | 'dogPlaying'

/**
 * A free-standing item placed on the plan — a structural column or a piece
 * of furniture. Unlike openings these aren't bound to a wall, so they carry
 * their own position and rotation.
 */
export interface DrawFixture {
  id: string
  kind: FixtureKind
  /**
   * Set on structural columns that belong to a wall junction. Their position
   * is kept in step with that corner, so moving or stretching walls carries
   * the columns along instead of leaving them behind.
   */
  nodeId?: string
  x: number
  y: number
  /** Radians, clockwise from the plan's x axis. */
  rotation: number
  width: number
  depth: number
  /** Covering or timber in another colour than the model's own, as chosen in the price menu. */
  tint?: string
}

/**
 * A room name, stored as a stamp at a point rather than attached to a room.
 * Rooms are derived from the walls, so they have no stable id to hang a name
 * on — but a point keeps pointing at the same room as long as the walls
 * around it still enclose it.
 */
export interface DrawRoomLabel {
  id: string
  x: number
  y: number
  name: string
}

export interface DrawingState {
  nodes: Record<string, DrawNode>
  walls: DrawWall[]
  openings: DrawOpening[]
  fixtures: DrawFixture[]
  roomLabels: DrawRoomLabel[]
}

export type SnapTarget =
  | { type: 'node'; nodeId: string; point: Point }
  | { type: 'wallMidpoint'; wallId: string; point: Point }
