import type { FloorPlan } from '../drawing/building3d'
import type { FixtureKind } from '../drawing/types'
import { pointInPolygon, type Room } from '../drawing/rooms'
import { ROOMS, type Place } from './pieceSearch'

/** One room of the house, as somewhere to go and look. */
export interface HouseRoom {
  /** Steady while the house is edited. */
  key: string
  level: number
  /** An i18n key, a name the customer typed, or null when it has none. */
  name: string | null
  /** Its number on its storey, for a room with no name. */
  n: number
  room: Room
  /** What is usually put in it; null when nothing in the menu says. */
  place: Place | null
}

const BY_NAME: Record<string, Place> = {
  'rooms.living': 'living',
  'rooms.studio': 'living',
  'rooms.tatami': 'living',
  'rooms.bedroom': 'bedroom',
  'rooms.bedroom1': 'bedroom',
  'rooms.bedroom2': 'bedroom',
  'rooms.bedroom3': 'bedroom',
  'rooms.kitchen': 'kitchen',
  'rooms.bathroom': 'bathroom',
  'rooms.toilet': 'bathroom',
  'rooms.washroom': 'bathroom',
  'rooms.bathLaundry': 'bathroom',
  'rooms.entrance': 'house',
  'rooms.landing': 'house',
  'rooms.family': 'living',
  'rooms.reading': 'living',
  'rooms.work': 'living',
  'rooms.dining': 'kitchen',
  'rooms.livingKitchen': 'living',
  'rooms.master': 'bedroom',
  'rooms.walkIn': 'bedroom',
  'rooms.masterBath': 'bathroom',
}

/** What gives a room away when its name does not, most telling first. */
const BY_PIECE: [Place, FixtureKind[]][] = [
  ['bathroom', ['toilet', 'shower', 'showerOpen', 'bathtub', 'ovalTub']],
  ['bedroom', ['bedDouble', 'bedSingle', 'wardrobe', 'closet']],
  ['kitchen', ['kitchen', 'counter', 'fridge']],
  ['living', ['sofa', 'sofaL', 'tv', 'mediaWall', 'floorTable']],
]

/** Every room, storey by storey, the ones people ask about first. */
export function houseRooms(floors: FloorPlan[]): HouseRoom[] {
  return floors.flatMap(({ state, rooms }, level) => {
    const found = ((rooms ?? []) as Room[]).map((room, i): HouseRoom => {
      const name = state.roomLabels.find((label) => pointInPolygon(label, room.polygon))?.name ?? null
      const kinds = new Set(state.fixtures.filter((f) => pointInPolygon(f, room.polygon)).map((f) => f.kind))
      const place =
        (name && BY_NAME[name]) || BY_PIECE.find(([, tell]) => tell.some((kind) => kinds.has(kind)))?.[0] || null
      return { key: `${level}:${[...room.nodeIds].sort().join()}`, level, name, n: i + 1, room, place }
    })
    const rank = ({ place }: HouseRoom) => (place ? ROOMS.indexOf(place as (typeof ROOMS)[number]) : ROOMS.length)
    return found.sort((a, b) => rank(a) - rank(b) || b.room.area - a.room.area)
  })
}

/** Where going inside starts: the living room, or else the largest room. */
export function firstRoom(rooms: HouseRoom[]): HouseRoom | undefined {
  return (
    rooms.find((one) => one.place === 'living') ??
    [...rooms].sort((a, b) => a.level - b.level || b.room.area - a.room.area)[0]
  )
}

