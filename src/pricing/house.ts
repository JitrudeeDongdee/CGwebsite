import type { DrawingState } from '../drawing/types'
import { findRooms } from '../drawing/rooms'
import { estimatePrice } from './estimate'
import type { MaterialGrade, PriceConfig, PriceEstimate } from './types'

/** The estimate for a whole house, every storey of it, with nothing in it. */
export function estimateHouse(floors: DrawingState[], grade: MaterialGrade, config: PriceConfig): PriceEstimate | null {
  const area = floors.reduce((sum, state, level) => sum + (findRooms(state, floors[level - 1]).totalArea ?? 0), 0)
  const openings = floors.flatMap((state) => state.openings)
  return estimatePrice(area, grade, config, {
    door: openings.filter(({ kind }) => kind === 'door').length,
    window: openings.filter(({ kind }) => kind === 'window').length,
  })
}
