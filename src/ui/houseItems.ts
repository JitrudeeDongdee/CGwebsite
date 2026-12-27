import type { FloorPlan } from '../drawing/building3d'
import { fixtureSpec, isOnRoof } from '../drawing/fixtures'
import { pointInPolygon } from '../drawing/rooms'
import type { DrawFixture, FixtureKind } from '../drawing/types'
import { isSold, productsFor } from '../catalog/forFixture'
import { variantPriceView } from '../catalog/pricing'
import type { Localized, Product } from '../catalog/types'
import type { HouseRoom } from './houseRooms'

/** The shelves of the price menu, in the order shown. */
export const ITEM_GROUPS = ['living', 'bedroom', 'bathroom', 'outside', 'other'] as const
export type ItemGroup = (typeof ITEM_GROUPS)[number]

/** One way of buying a piece: a product, or one of its variants. */
export interface Choice {
  id: string
  name: Localized
  price: number | null
  product: Product
  /** A photo of its own, for a variant that has one. */
  image?: string
  /** What the model turns when it is chosen. */
  tint?: string
}

/** A piece standing in the house that the shop could sell. */
export interface HouseItem {
  /** Storey and id: two storeys of a sample can share an id. */
  key: string
  level: number
  fixture: DrawFixture
  room: HouseRoom | null
}

/** Pieces of one kind on one shelf. */
export interface ItemTile {
  id: string
  group: ItemGroup
  kind: FixtureKind
  items: HouseItem[]
  /** Sold together at one price, however many pieces it is. */
  set: boolean
  /** The first is what stands in the house. Empty when the shop has none. */
  choices: Choice[]
}

/** Pieces that make up one thing to buy. */
const SETS: FixtureKind[] = ['kitchen', 'counter', 'island', 'solar']

/** Colours a variant can be named after, longest first within a look-alike. */
const COLOURS: [string, string][] = [
  ['ขาว', '#ECE8E0'],
  ['ครีม', '#E2D6BE'],
  ['เบจ', '#CDBB9F'],
  ['เทา', '#7D8388'],
  ['ดำ', '#26272A'],
  ['น้ำตาล', '#6E4A30'],
  ['น้ำเงิน', '#2E4A6B'],
  ['เขียว', '#5C6E55'],
  ['แดง', '#9A3B32'],
]

const colourIn = (name: string) => COLOURS.find(([word]) => name.includes(word))?.[1]

function choicesFor(kind: FixtureKind, products: Product[]): Choice[] {
  return productsFor(kind, products).flatMap((product) => {
    const variants = product.variants ?? []
    const own: Choice = {
      id: product.id,
      name: product.name,
      price: variantPriceView(product, null).current,
      product,
      tint: colourIn(product.name.th),
    }
    // A product priced only through its variants has no plain version to buy.
    return [
      ...(variants.length > 0 && product.priceFrom == null ? [] : [own]),
      ...variants.map((variant) => ({
        id: `${product.id}/${variant.id}`,
        name: variant.name,
        price: variantPriceView(product, variant).current,
        product,
        image: variant.images[0],
        tint: colourIn(variant.name.th),
      })),
    ]
  })
}

function groupOf(kind: FixtureKind, room: HouseRoom | null): ItemGroup {
  const { group } = fixtureSpec(kind)
  if (!room || group === 'outdoor' || group === 'garden') return 'outside'
  if (room.place === 'living' || room.place === 'kitchen') return 'living'
  if (room.place === 'bedroom' || room.place === 'bathroom') return room.place
  return 'other'
}

export function houseItems(floors: FloorPlan[], rooms: HouseRoom[], products: Product[], flatRoof: boolean): ItemTile[] {
  const tiles = new Map<string, ItemTile>()
  floors.forEach(({ state }, level) => {
    for (const fixture of state.fixtures) {
      const { kind } = fixture
      if (!isSold(kind)) continue
      const room = isOnRoof(kind, level === floors.length - 1, flatRoof)
        ? null
        : (rooms.find((one) => one.level === level && pointInPolygon(fixture, one.room.polygon)) ?? null)
      const group = groupOf(kind, room)
      const choices = choicesFor(kind, products)
      const id = `${group}:${choices[0]?.product.id ?? kind}`
      const tile = tiles.get(id) ?? { id, group, kind, items: [], set: SETS.includes(kind), choices }
      tile.items.push({ key: `${level}:${fixture.id}`, level, fixture, room })
      tiles.set(id, tile)
    }
  })
  return [...tiles.values()].sort((a, b) => ITEM_GROUPS.indexOf(a.group) - ITEM_GROUPS.indexOf(b.group))
}

/** What the customer has said about the pieces. */
export interface Wishes {
  /** False is the house with nothing in it. */
  furnished: boolean
  /** Keys of pieces not wanted. */
  out: ReadonlySet<string>
  /** Choice ids by piece, where it is not the first. */
  swaps: Readonly<Record<string, string>>
}

export const NO_WISHES: Wishes = { furnished: true, out: new Set(), swaps: {} }

export const chosen = (tile: ItemTile, item: HouseItem, { swaps }: Wishes): Choice | undefined =>
  tile.choices.find(({ id }) => id === swaps[item.key]) ?? tile.choices[0]

/** The pieces of a tile being bought; a set counts once. */
export function wanted(tile: ItemTile, wishes: Wishes): HouseItem[] {
  const items = tile.items.filter(({ key }) => !wishes.out.has(key))
  return tile.set ? items.slice(0, 1) : items
}

export const countOf = (tile: ItemTile) => (tile.set ? 1 : tile.items.length)

export interface ItemsTotal {
  count: number
  of: number
  price: number
  /** Wanted, but the shop has no price for them. */
  unpriced: number
}

export function totalOf(tiles: ItemTile[], wishes: Wishes): ItemsTotal {
  const total: ItemsTotal = { count: 0, of: 0, price: 0, unpriced: 0 }
  for (const tile of tiles) {
    total.of += countOf(tile)
    for (const item of wanted(tile, wishes)) {
      const price = chosen(tile, item, wishes)?.price
      total.count += 1
      if (price == null) total.unpriced += 1
      else total.price += price
    }
  }
  return total
}

/** The house with only what is wanted in it, in the colours chosen. */
export function asWished(floors: FloorPlan[], tiles: ItemTile[], wishes: Wishes): FloorPlan[] {
  if (wishes.furnished && wishes.out.size === 0 && Object.keys(wishes.swaps).length === 0) return floors
  const looks = new Map<string, string | undefined>()
  for (const tile of tiles) {
    for (const item of tile.items) {
      const swapped = wishes.swaps[item.key] !== undefined
      looks.set(item.key, swapped ? chosen(tile, item, wishes)?.tint : undefined)
    }
  }
  return floors.map((floor, level) => ({
    ...floor,
    state: {
      ...floor.state,
      fixtures: floor.state.fixtures.flatMap((fixture) => {
        const key = `${level}:${fixture.id}`
        if (!looks.has(key)) return [fixture]
        if (!wishes.furnished || wishes.out.has(key)) return []
        const tint = looks.get(key)
        return [tint ? { ...fixture, tint } : fixture]
      }),
    },
  }))
}
