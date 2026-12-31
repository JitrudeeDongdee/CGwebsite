import type { FixtureKind } from '../drawing/types'
import { fixturePlace, templateFloors, PLAN_TEMPLATES, type PlanTemplate } from '../drawing/templates'
import type { Product } from './types'

/**
 * What the shop would call each piece. A product is matched by its Thai name,
 * so one added in the back office shows up on its piece by itself: a product
 * named "โซฟา 3 ที่นั่ง" is offered on every sofa. The longest word in the name
 * decides, so "โซฟานอกบ้าน" goes to the terrace and not to the living room;
 * pieces to be offered the same product need the same word. A piece that is
 * missing here is not something the shop sells (a wall, a hedge, stairs). Of
 * two that fit a product equally well, the first is the one shown.
 */
const WORDS: Partial<Record<FixtureKind, string[]>> = {
  sofa: ['โซฟา'],
  sofaL: ['โซฟา'],
  coffeeTable: ['โต๊ะกลาง'],
  diningSet: ['โต๊ะอาหาร', 'โต๊ะกินข้าว'],
  diningRound: ['โต๊ะอาหาร', 'โต๊ะกินข้าว'],
  table: ['โต๊ะอาหาร', 'โต๊ะกินข้าว', 'โต๊ะ'],
  chair: ['เก้าอี้'],
  armchair: ['เก้าอี้นวม', 'อาร์มแชร์'],
  desk: ['โต๊ะทำงาน'],
  shelf: ['ชั้นวาง', 'ชั้นหนังสือ'],
  lowShelf: ['ชั้นหนังสือเตี้ย', 'ชั้นวางของเตี้ย'],
  bedDouble: ['เตียงนอน', 'เตียงคู่'],
  bedSingle: ['เตียงนอน', 'เตียงเดี่ยว'],
  wardrobe: ['ตู้เสื้อผ้า'],
  closet: ['ตู้เสื้อผ้า'],
  nightstand: ['โต๊ะข้างเตียง', 'ตู้ข้างเตียง'],
  kitchen: ['ชุดครัว', 'ครัวบิลต์อิน'],
  counter: ['ชุดครัว', 'ครัวบิลต์อิน'],
  island: ['ชุดครัว', 'ครัวบิลต์อิน', 'เกาะครัว'],
  vanity: ['อ่างล้างหน้า'],
  vanityScreen: ['อ่างล้างหน้า'],
  sink: ['อ่างล้างหน้า'],
  toilet: ['โถสุขภัณฑ์', 'โถส้วม', 'ชักโครก'],
  shower: ['ฝักบัว', 'ตู้อาบน้ำ'],
  showerOpen: ['ฝักบัว'],
  bathtub: ['อ่างอาบน้ำ'],
  plantPot: ['ไม้กระถาง', 'กระถางต้นไม้'],
  rug: ['พรม'],
  floorLamp: ['โคมไฟตั้งพื้น', 'โคมไฟ'],
  tv: ['ทีวี', 'โทรทัศน์'],
  fridge: ['ตู้เย็น'],
  acUnit: ['เครื่องปรับอากาศ', 'แอร์'],
  solar: ['โซล่าเซลล์', 'โซลาร์เซลล์', 'โซลาร์'],
  lounger: ['เตียงอาบแดด'],
  tatami: ['เสื่อทาทามิ', 'ทาทามิ'],
  floorTable: ['โต๊ะนั่งพื้น', 'โต๊ะญี่ปุ่น'],
  shoeCabinet: ['ตู้รองเท้า', 'ชั้นวางรองเท้า'],
  washer: ['เครื่องซักผ้า'],
  deckBench: ['ชานไม้'],
  woodStove: ['เตาผิง', 'เตาฟืน'],
  firewood: ['ชั้นวางฟืน', 'ที่วางฟืน'],
  wallArt: ['ภาพแขวนผนัง', 'กรอบรูป'],
  deckChair: ['เก้าอี้ชานบ้าน'],
  roundTables: ['โต๊ะกลาง', 'โต๊ะกลางกลม'],
  sideTable: ['โต๊ะข้างโซฟา'],
  litShelf: ['ชั้นหนังสือบิลต์อิน', 'ชั้นโชว์'],
  mediaWall: ['ผนังทีวี', 'ชั้นวางทีวี'],
  closetIsland: ['ตู้ลิ้นชัก'],
  bench: ['ม้านั่งปลายเตียง'],
  pendant: ['โคมไฟแขวน'],
  dressingTable: ['โต๊ะเครื่องแป้ง'],
  ovalTub: ['อ่างอาบน้ำ', 'อ่างอาบน้ำลอยตัว'],
  officeChair: ['เก้าอี้ทำงาน', 'เก้าอี้สำนักงาน'],
  outdoorSofa: ['โซฟานอกบ้าน', 'โซฟาสนาม'],
  outdoorChair: ['เก้าอี้นอกบ้าน', 'เก้าอี้นั่งเล่นนอกบ้าน', 'เก้าอี้สนาม'],
  outdoorDining: ['โต๊ะอาหารนอกบ้าน', 'โต๊ะสนาม'],
  outdoorTable: ['โต๊ะเตี้ยนอกบ้าน', 'โต๊ะกลางนอกบ้าน', 'โต๊ะนอกบ้าน', 'โต๊ะสนาม'],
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

/** The pieces a product stands for: "โต๊ะอาหาร" is a dining table, not just any table. */
function kindsOf(product: Product): FixtureKind[] {
  if (!isPiece(product)) return []
  const fits = (Object.entries(WORDS) as [FixtureKind, string[]][])
    .map(([kind, words]) => ({
      kind,
      fit: Math.max(0, ...words.filter((word) => product.name.th.includes(word)).map((word) => word.length)),
    }))
    .filter(({ fit }) => fit > 0)
  const best = Math.max(...fits.map(({ fit }) => fit))
  return fits.filter(({ fit }) => fit === best).map(({ kind }) => kind)
}

export interface HouseWithPiece {
  template: PlanTemplate
  kind: FixtureKind
}

/** Every sample house with this product in it. */
export function housesWith(product: Product): HouseWithPiece[] {
  const kinds = kindsOf(product)
  return PLAN_TEMPLATES.flatMap((template) => {
    const floors = templateFloors(template)
    const kind = kinds.find((one) => fixturePlace(floors, one))
    return kind ? [{ template, kind }] : []
  })
}

/** Products to offer on a piece, best sellers first. */
export function productsFor(kind: FixtureKind, products: Product[]): Product[] {
  return products
    .filter((product) => kindsOf(product).includes(kind))
    .sort((a, b) => Number(b.bestSeller ?? false) - Number(a.bestSeller ?? false))
    .slice(0, 4)
}
