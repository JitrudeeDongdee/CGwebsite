import type { WallBox } from '../drawing/building3d'
import { WALL_FINISH, type SurfacePattern, type WallMaterial } from '../drawing/materials'

export interface HouseLook {
  wall: WallMaterial
  wallColor: string
  insideColor: string
}

/**
 * What a piece of wall wears. A painted wall wins over the house, field by
 * field. A wall between two rooms is painted on both sides: the cladding is
 * for outdoors.
 */
export function wallLook(
  { finish, exterior }: Pick<WallBox, 'finish' | 'exterior'>,
  look: HouseLook,
): { pattern: SurfacePattern; color: string; insideColor: string } {
  const insideColor = finish?.insideColor ?? look.insideColor
  const material = (finish?.material ?? (exterior ? look.wall : 'paint')) as WallMaterial
  return {
    pattern: (WALL_FINISH[material] ?? WALL_FINISH.paint).pattern,
    color: finish?.color ?? (exterior ? look.wallColor : insideColor),
    insideColor,
  }
}
