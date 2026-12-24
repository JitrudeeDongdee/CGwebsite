import type { SurfacePattern } from '../drawing/materials'

/**
 * Patterns that have a photographed version, in `public/textures/`:
 * `<pattern>.webp` for the colour, `<pattern>-bump.webp` for the relief.
 *
 * All from Poly Haven (polyhaven.com), which publishes under CC0: free for
 * commercial use, no credit required. Made by `scripts/make-textures.py`,
 * which also takes the photo's own colour out, so the colour a customer picks
 * still decides what they see. ⚠️ Only add files with a licence like that one.
 *
 * `size` is how much real surface one photo covers, in metres.
 */
export const PHOTO_SURFACES: Partial<Record<SurfacePattern, { size: number }>> = {
  plaster: { size: 2 },
  concrete: { size: 3 },
  brick: { size: 1.35 },
  woodLap: { size: 2 },
  stone: { size: 2 },
  roofTile: { size: 2.4 },
  roofShingle: { size: 2.2 },
  grass: { size: 3 },
  gravel: { size: 1.6 },
  cobble: { size: 2 },
  paving: { size: 1.8 },
}
