import type { FixtureKind } from '../drawing/types'
import type { Product } from './types'

/**
 * What the shop would call each piece. A product is matched by its Thai name,
 * so one added in the back office shows up on its piece by itself: a product
 * named "โซฟา 3 ที่นั่ง" is offered on every sofa. A piece that is missing here
 * is not something the shop sells (a wall, a hedge, stairs).
 */
const WORDS: Partial<Record<FixtureKind, string[]>> = {
  sofa: ['โซฟา'],
  sofaL: ['โซฟา'],
  coffeeTable: ['โต๊ะกลาง'],
  table: ['โต๊ะ'],
  diningRound: ['โต๊ะอาหาร', 'โต๊ะกินข้าว'],
  diningSet: ['โต๊ะอาหาร', 'โต๊ะกินข้าว'],
  chair: ['เก้าอี้'],
  bedSingle: ['เตียงนอน', 'เตียงเดี่ยว'],
  bedDouble: ['เตียงนอน', 'เตียงคู่'],
  wardrobe: ['ตู้เสื้อผ้า'],
  nightstand: ['โต๊ะข้างเตียง', 'ตู้ข้างเตียง'],
  kitchen: ['ชุดครัว', 'ครัวบิลต์อิน'],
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

/** Products to offer on a piece, best sellers first. */
export function productsFor(kind: FixtureKind, products: Product[]): Product[] {
  const words = WORDS[kind] ?? []
  return products
    .filter(
      ({ category, name }) =>
        (category === 'furniture' || category === 'electronics') &&
        !SERVICE.test(name.th) &&
        words.some((word) => name.th.includes(word)),
    )
    .sort((a, b) => Number(b.bestSeller ?? false) - Number(a.bestSeller ?? false))
    .slice(0, 4)
}
