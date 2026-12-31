import {
  ROOF_FINISH,
  WALL_FINISH,
  type FrameMaterial,
  type RoofMaterial,
  type WallMaterial,
} from './materials'
import type { EavesDepth, RoofPitch, RoofShape } from './roof'

/**
 * Everything that makes a house read as one style rather than another:
 * the roof's form and the finishes on it.
 *
 * Only primitives from `drawing/` — the 3D options type itself lives in
 * `scene3d/`, which `drawing/` does not import from.
 */
export interface HouseFinish {
  roof?: RoofShape
  pitch?: RoofPitch
  eaves?: EavesDepth
  roofMaterial?: RoofMaterial
  roofColor?: string
  wall?: WallMaterial
  wallColor?: string
  /** A gable end in its own finish — a timber gable above dark walls. */
  gableWall?: WallMaterial
  gableColor?: string
  frame?: FrameMaterial
  /** How far the house stands off the ground, and whether it has sheers. */
  raise?: 'none' | 'low' | 'high'
  curtains?: boolean
  /** What the house stands in: chippings all round, or grass up to its walls. */
  yard?: 'gravel' | 'lawn'
}

/** What a plan with no finish of its own wears: on its card, and once opened. */
export const DEFAULT_FINISH = {
  roof: 'gable',
  pitch: 'medium',
  eaves: 'normal',
  roofMaterial: 'tile',
  roofColor: ROOF_FINISH.tile.defaultColor,
  wall: 'plaster',
  wallColor: WALL_FINISH.plaster.defaultColor,
  gableWall: undefined,
  gableColor: undefined,
  frame: 'aluminium',
} as const satisfies HouseFinish

/**
 * The style a house reads as, for its name: i18n key `houseStyle.<this>`.
 *
 * Worked out from the finish rather than written on each plan, so a plan
 * somebody saved or dropped in gets one too, and it cannot disagree with the
 * house that opens.
 */
export function styleOf(finish?: HouseFinish): 'modern' | 'nordic' | 'thai' | 'cabin' | 'japanese' | 'tropical' {
  const look = { ...DEFAULT_FINISH, ...finish }
  if (look.roof === 'flat' || look.roof === 'shed') return 'modern'
  if (look.roof === 'crossGable') return 'japanese'
  // Hipped under dark frames; with pale ones it is the ordinary Thai house.
  if (look.roof === 'hip') return look.frame === 'black' ? 'tropical' : 'thai'
  if (look.roof === 'loft' || look.eaves === 'flush') return 'nordic'
  if (look.wall === 'wood' || look.wall === 'woodUpright') return 'cabin'
  // A gable under tiles is the ordinary Thai house; under metal, a modern one.
  return look.roofMaterial === 'metal' ? 'modern' : 'thai'
}

export const JAPANESE: HouseFinish = {
  roof: 'crossGable',
  pitch: 'medium',
  eaves: 'deep',
  roofMaterial: 'tile',
  roofColor: '#4A5055',
  wall: 'plaster',
  wallColor: '#F4F1EA',
  gableWall: undefined,
  gableColor: undefined,
  frame: 'aluminium',
}

/** After the owner's pictures: upright timber under a steep black roof. */
export const TIMBER_LOFT: HouseFinish = {
  roof: 'loft',
  pitch: 'alpine',
  eaves: 'normal',
  roofMaterial: 'metal',
  roofColor: '#4A5055',
  wall: 'woodUpright',
  wallColor: '#C9A27A',
  gableWall: undefined,
  gableColor: undefined,
  frame: 'black',
}

/** Low dark hips far out over cream walls, timber underneath, thin black frames. */
export const TROPICAL: HouseFinish = {
  roof: 'hip',
  pitch: 'medium',
  eaves: 'deep',
  roofMaterial: 'shingle',
  roofColor: '#5A5E63',
  wall: 'plaster',
  wallColor: '#EFE3CD',
  gableWall: 'wood',
  gableColor: '#5E432F',
  frame: 'black',
}

/** After a photo of the owner's: white planks under a red metal roof that hardly slopes. */
export const SMALL_PORCH: HouseFinish = {
  roof: 'shed',
  pitch: 'slight',
  eaves: 'deep',
  roofMaterial: 'metal',
  roofColor: '#8E3038',
  wall: 'plank',
  wallColor: '#F4F1EA',
  gableWall: undefined,
  gableColor: undefined,
  frame: 'white',
}

/** The same house in green, with its long side to the front. */
export const SMALL_PORCH_WIDE: HouseFinish = { ...SMALL_PORCH, roofColor: '#3F5B4C' }

/** The same again for a narrow plot, its low charcoal gable to the front. */
export const SMALL_PORCH_NARROW: HouseFinish = {
  ...SMALL_PORCH,
  roof: 'gable',
  pitch: 'low',
  eaves: 'normal',
  roofColor: '#3E444A',
  wallColor: '#F6F2EA',
}

export interface HouseStyle {
  id: string
  /** i18n key: `building3d.styles.<id>`. */
  labelKey: string
  finish: HouseFinish
}

/**
 * The house styles a customer picks between.
 *
 * ⚠️ A style is a SHAPE first and a colour second, which is why this arrived
 * with two changes to the roof itself: pitch had to become an angle (a fixed
 * rise gives a different roof on every width), and the eaves had to become a
 * choice including `flush`. Without those, "Nordic" could only ever be the
 * default roof in darker paint — which is what it was.
 */
export const HOUSE_STYLES: HouseStyle[] = [
  {
    // The archetype: a steep gable stopping dead at the wall face, black
    // timber, and the one warm note on the gable end.
    id: 'nordic',
    labelKey: 'building3d.styles.nordic',
    finish: {
      roof: 'gable',
      pitch: 'alpine',
      eaves: 'flush',
      roofMaterial: 'metal',
      roofColor: '#2F3336',
      wall: 'wood',
      wallColor: '#33373A',
      gableWall: 'wood',
      gableColor: '#B08152',
      frame: 'black',
    },
  },
  {
    id: 'nordicLight',
    labelKey: 'building3d.styles.nordicLight',
    finish: {
      roof: 'gable',
      pitch: 'steep',
      eaves: 'flush',
      roofMaterial: 'metal',
      roofColor: '#4A5055',
      wall: 'fibre',
      wallColor: '#F4F1EA',
      gableWall: 'wood',
      gableColor: '#B08152',
      frame: 'black',
    },
  },
  {
    id: 'modernBox',
    labelKey: 'building3d.styles.modernBox',
    finish: {
      roof: 'flat',
      pitch: 'low',
      eaves: 'deep',
      roofMaterial: 'deck',
      roofColor: '#AEABA4',
      wall: 'fibre',
      wallColor: '#C6C3BC',
      gableWall: undefined,
      gableColor: undefined,
      frame: 'black',
    },
  },
  {
    // Deep eaves because of the sun and the rain, not because of the look.
    id: 'thaiContemporary',
    labelKey: 'building3d.styles.thaiContemporary',
    finish: {
      roof: 'hip',
      pitch: 'medium',
      eaves: 'deep',
      roofMaterial: 'tile',
      roofColor: '#9E4A3A',
      wall: 'plaster',
      wallColor: '#F4F1EA',
      gableWall: undefined,
      gableColor: undefined,
      frame: 'aluminium',
    },
  },
  {
    // Two gables crossing under dark tiles, pale render, thin metal frames.
    id: 'japanese',
    labelKey: 'building3d.styles.japanese',
    finish: JAPANESE,
  },
  {
    id: 'tropical',
    labelKey: 'building3d.styles.tropical',
    finish: TROPICAL,
  },
  {
    id: 'cabin',
    labelKey: 'building3d.styles.cabin',
    finish: {
      roof: 'gable',
      pitch: 'steep',
      eaves: 'normal',
      roofMaterial: 'shingle',
      roofColor: '#4A4A48',
      wall: 'wood',
      wallColor: '#B08152',
      gableWall: undefined,
      gableColor: undefined,
      frame: 'wood',
    },
  },
]
