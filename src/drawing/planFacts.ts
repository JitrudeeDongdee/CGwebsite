import type { DrawingState, FixtureKind } from './types'
import { findRooms, pointInPolygon } from './rooms'

/** Who a bed sleeps. */
const SLEEPS: Partial<Record<FixtureKind, number>> = { bedSingle: 1, bedDouble: 2 }

export interface PlanFacts {
  /** Rooms with a bed and no kitchen in them; a studio has none. */
  bedrooms: number
  /** One a single bed, two a double. 0 when the plan has no beds drawn. */
  people: number
  storeys: number
}

/** What a customer asks about a house, read off the plan itself. */
export function planFacts(floors: DrawingState[]): PlanFacts {
  let bedrooms = 0
  let people = 0
  floors.forEach((state, level) => {
    const beds = state.fixtures.filter((f) => SLEEPS[f.kind])
    const kitchens = state.fixtures.filter((f) => f.kind === 'kitchen')
    for (const bed of beds) people += SLEEPS[bed.kind] ?? 0
    for (const room of findRooms(state, floors[level - 1]).rooms) {
      const has = (list: typeof beds) => list.some((f) => pointInPolygon(f, room.polygon))
      if (has(beds) && !has(kitchens)) bedrooms += 1
    }
  })
  return { bedrooms, people, storeys: floors.length }
}
