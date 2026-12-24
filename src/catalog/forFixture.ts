import type { FixtureKind } from '../drawing/types'
import { fixturePlace, templateFloors, PLAN_TEMPLATES, type PlanTemplate } from '../drawing/templates'
import type { Product } from './types'

/**
 * What the shop would call each piece. A product is matched by its Thai name,
 * so one added in the back office shows up on its piece by itself: a product
 * named "โซฟา 3 ที่นั่ง" is offered on every sofa. A piece that is missing here
 * is not something the shop sells (a wall, a hedge, stairs). Of two that fit a
 * product equally well, the first is the one shown.
 */
const WORDS: Partial<Record<FixtureKind, string[]>> = {
  sofa: ['โซฟา'],
  sofaL: ['โซฟา'],
  coffeeTable: ['โต๊ะกลาง'],
  table: ['โต๊ะ'],
  diningRound: ['โต๊ะอาหาร', 'โต๊ะกินข้าว'],
  diningSet: ['โต๊ะอาหาร', 'โต๊ะกินข้าว'],
  chair: ['เก้าอี้'],
  armchair: ['เก้าอี้นวม', 'อาร์มแชร์'],
  desk: ['โต๊ะทำงาน'],
  shelf: ['ชั้นวาง', 'ชั้นหนังสือ'],
  bedDouble: ['เตียงนอน', 'เตียงคู่'],
  bedSingle: ['เตียงนอน', 'เตียงเดี่ยว'],
  wardrobe: ['ตู้เสื้อผ้า'],
  closet: ['ตู้เสื้อผ้า'],
  nightstand: ['โต๊ะข้างเตียง', 'ตู้ข้างเตียง'],
  kitchen: ['ชุดครัว', 'ครัวบิลต์อิน'],
  counter: ['ชุดครัว'],
  island: ['ชุดครัว', 'เกาะครัว'],
  rug: ['พรม'],
  floorLamp: ['โคมไฟตั้งพื้น', 'โคมไฟ'],
  tv: ['ทีวี', 'โทรทัศน์'],
  fridge: ['ตู้เย็น'],
  acUnit: ['เครื่องปรับอากาศ', 'แอร์'],
  solar: ['โซล่าเซลล์', 'โซลาร์เซลล์', 'โซลาร์'],
  lounger: ['เตียงอาบแดด'],
  outdoorSofa: ['โซฟานอกบ้าน', 'โซฟาสนาม'],
  outdoorChair: ['เก้าอี้สนาม'],
  outdoorTable: ['โต๊ะสนาม'],
  outdoorDining: ['โต๊ะสนาม'],
  bbq: ['เตาบาร์บีคิว', 'เตาปิ้งย่าง'],
}

/** Work done on a thing is not the thing. */
const SERVICE = /^(บริการ|ค่าแรง|งาน|ซ่อม|รับ)/

export function isSold(kind: FixtureKind): boolean {
  return WORDS[kind] !== undefined
}

/** Something that can stand in a house, going by its shelf and its name. */
function isPiece({ category, name }: Product): boolean {
  return (category === 'furniture' || category === 'electronics') && !SERVICE.test(name.th)
}

export interface HouseWithPiece {
  template: PlanTemplate
  kind: FixtureKind
}

/**
 * Every sample house with this product in it.
 * "โต๊ะอาหาร" is a dining table, not just any table, so the longest name wins.
 */
export function housesWith(product: Product): HouseWithPiece[] {
  if (!isPiece(product)) return []
  const fits = (Object.entries(WORDS) as [FixtureKind, string[]][])
    .map(([kind, words]) => ({
      kind,
      fit: Math.max(0, ...words.filter((word) => product.name.th.includes(word)).map((word) => word.length)),
    }))
    .filter(({ fit }) => fit > 0)
  if (fits.length === 0) return []
  const best = Math.max(...fits.map(({ fit }) => fit))
  const kinds = fits.filter(({ fit }) => fit === best).map(({ kind }) => kind)
  return PLAN_TEMPLATES.flatMap((template) => {
    const floors = templateFloors(template)
    const kind = kinds.find((one) => fixturePlace(floors, one))
    return kind ? [{ template, kind }] : []
  })
}

/** Products to offer on a piece, best sellers first. */
export function productsFor(kind: FixtureKind, products: Product[]): Product[] {
  const words = WORDS[kind] ?? []
  return products
    .filter(
      (product) => isPiece(product) && words.some((word) => product.name.th.includes(word)),
    )
    .sort((a, b) => Number(b.bestSeller ?? false) - Number(a.bestSeller ?? false))
    .slice(0, 4)
}
