import type { SurfacePattern } from '../drawing/materials'

/**
 * Patterns that have a photographed version, in `public/textures/`:
 * `<pattern>.webp` for the colour, `<pattern>-normal.webp` for the relief.
 *
 * All from Poly Haven (polyhaven.com), which publishes under CC0: free for
 * commercial use, no credit required. Made by `scripts/make-textures.py`,
 * which also takes the photo's own colour out, so the colour a customer picks
 * still decides what they see. ⚠️ Only add files with a licence like that one.
 *
 * `size` is how much real surface one photo covers, in metres; `relief` is how
 * strongly its bumps catch the light, 1 being as photographed.
 * `turned` borrows another pattern's photo, a quarter turn round.
 */
export const PHOTO_SURFACES: Partial<Record<SurfacePattern, { size: number; relief: number; turned?: SurfacePattern }>> = {
  paint: { size: 2.4, relief: 0.5 },
  plaster: { size: 2, relief: 0.9 },
  concrete: { size: 3, relief: 1 },
  brick: { size: 1.35, relief: 1.2 },
  woodLap: { size: 2, relief: 1.2 },
  woodUpright: { size: 2, relief: 1.2, turned: 'woodLap' },
  stone: { size: 2, relief: 1.2 },
  roofTile: { size: 2.4, relief: 1.2 },
  roofShingle: { size: 2.2, relief: 1.2 },
  roofFlat: { size: 3, relief: 0.6 },
  grass: { size: 3, relief: 1 },
  gravel: { size: 1.6, relief: 1 },
  cobble: { size: 2, relief: 1 },
  paving: { size: 1.8, relief: 1 },
  floorWood: { size: 2, relief: 0.5 },
}
