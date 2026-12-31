import { FIXTURE_CATALOG, type FixtureSpec } from '../drawing/fixtures'
import type { FixtureKind } from '../drawing/types'

/** Where somebody decorating would look for a piece, in the order shown. */
export const ROOMS = ['living', 'bedroom', 'kitchen', 'bathroom', 'house'] as const
export const GARDEN_PLACES = ['garden', 'outdoor'] as const
export type Place = (typeof ROOMS)[number] | (typeof GARDEN_PLACES)[number]

/** The first room is where it is listed; the rest are where it also turns up. */
const PLACES: Partial<Record<FixtureKind, Place[]>> = {
  sofa: ['living'],
  sofaL: ['living'],
  coffeeTable: ['living'],
  tv: ['living', 'bedroom'],
  rug: ['living', 'bedroom'],
  floorLamp: ['living', 'bedroom'],
  plantPot: ['living', 'bedroom', 'kitchen', 'bathroom'],
  bedDouble: ['bedroom'],
  bedSingle: ['bedroom'],
  wardrobe: ['bedroom'],
  nightstand: ['bedroom'],
  kitchen: ['kitchen'],
  island: ['kitchen'],
  fridge: ['kitchen'],
  table: ['kitchen'],
  diningRound: ['kitchen'],
  diningSet: ['kitchen'],
  chair: ['kitchen', 'living', 'bedroom'],
  toilet: ['bathroom'],
  sink: ['bathroom'],
  shower: ['bathroom'],
  vanity: ['bathroom'],
  vanityScreen: ['bathroom'],
  showerOpen: ['bathroom'],
  bathtub: ['bathroom'],
  armchair: ['living', 'bedroom'],
  counter: ['kitchen'],
  desk: ['bedroom', 'living'],
  shelf: ['living', 'bedroom', 'house'],
  lowShelf: ['living', 'bedroom', 'house'],
  closet: ['bedroom'],
  tatami: ['living', 'bedroom'],
  floorTable: ['living'],
  shoeCabinet: ['house', 'living'],
  washer: ['bathroom', 'house'],
  woodStove: ['living', 'house'],
  firewood: ['living', 'house'],
  wallArt: ['living', 'bedroom'],
  roundTables: ['living'],
  sideTable: ['living', 'bedroom'],
  mediaWall: ['living', 'bedroom'],
  litShelf: ['living', 'bedroom'],
  officeChair: ['living', 'bedroom'],
  bench: ['bedroom', 'living'],
  dressingTable: ['bedroom'],
  closetIsland: ['bedroom'],
  pendant: ['kitchen', 'living'],
  ovalTub: ['bathroom'],
}

export function placesOf({ kind, group }: FixtureSpec): Place[] {
  if (group === 'garden' || group === 'outdoor') return [group]
  // Whatever is added later without a room is still listed somewhere.
  return PLACES[kind] ?? ['house']
}

/** What else people call it, in either language. */
const ALSO: Partial<Record<FixtureKind, string>> = {
  sofa: 'เก้าอี้ยาว เก้าอี้รับแขก couch',
  sofaL: 'โซฟาเข้ามุม โซฟารูปตัวL เก้าอี้รับแขก couch L-shaped',
  coffeeTable: 'โต๊ะกาแฟ โต๊ะรับแขก โต๊ะโซฟา',
  tv: 'โทรทัศน์ ทีวี จอ ตู้วางทีวี television',
  rug: 'พรมปูพื้น เสื่อ carpet',
  floorLamp: 'โคมไฟ ไฟ หลอดไฟ light',
  plantPot: 'ต้นไม้ กระถางต้นไม้ ต้นไม้ในบ้าน plant',
  bedDouble: 'เตียงนอน ที่นอน ฟูก เตียงใหญ่ bed',
  bedSingle: 'เตียงนอน ที่นอน ฟูก เตียงเล็ก bed',
  wardrobe: 'ตู้ผ้า closet cupboard',
  nightstand: 'โต๊ะข้างเตียง โต๊ะหัวเตียง ตู้หัวเตียง nightstand',
  kitchen: 'ครัว ชุดครัว เคาเตอร์ ซิงค์ อ่างล้างจาน เตา ตู้ครัว sink',
  island: 'ไอส์แลนด์ เคาน์เตอร์กลางครัว เคาเตอร์ บาร์ bar',
  fridge: 'ตู้แช่ refrigerator',
  table: 'โต๊ะกินข้าว โต๊ะทานข้าว desk',
  diningRound: 'โต๊ะกินข้าว โต๊ะอาหาร โต๊ะทานข้าว dining',
  diningSet: 'โต๊ะกินข้าว โต๊ะทานข้าว ชุดโต๊ะอาหาร',
  chair: 'ที่นั่ง seat',
  toilet: 'ส้วม ชักโครก สุขภัณฑ์ โถสุขภัณฑ์ wc',
  sink: 'อ่างล้างมือ ซิงค์ ก๊อกน้ำ sink washbasin',
  shower: 'ฝักบัว ห้องอาบน้ำ ที่อาบน้ำ ตู้อาบน้ำ',
  vanityScreen: 'อ่างล้างหน้าคู่ ฉากกั้น ผนังเตี้ย กระจก basin divider partition',
  showerOpen: 'ฝักบัว อาบน้ำ ไม่มีกระจก walk in shower wet room',
  vanity: 'อ่างล้างหน้า ตู้อ่างล้างหน้า กระจก ซิงค์ basin mirror',
  bathtub: 'อ่างน้ำ อ่างแช่ bath tub',
  armchair: 'โซฟาเดี่ยว เก้าอี้รับแขก อาร์มแชร์ เก้าอี้พักผ่อน',
  counter: 'เคาเตอร์ ซิงค์ อ่างล้างจาน ตู้ครัว ครัว sink',
  desk: 'โต๊ะคอม โต๊ะเขียนหนังสือ โต๊ะคอมพิวเตอร์ เก้าอี้ทำงาน computer',
  lowShelf: 'ชั้นวางของ ตู้หนังสือ ตู้เตี้ย low bookcase storage',
  shelf: 'ชั้นหนังสือ ตู้หนังสือ ชั้นเก็บของ bookcase rack storage',
  closet: 'ตู้เสื้อผ้า วอล์คอิน ราวแขวนเสื้อ ตู้ผ้า walk-in wardrobe',
  tatami: 'เสื่อญี่ปุ่น เสื่อ ห้องญี่ปุ่น พื้นเสื่อ straw mat japanese',
  floorTable: 'โต๊ะเตี้ย โต๊ะญี่ปุ่น เบาะรองนั่ง โคทัตสึ kotatsu chabudai japanese low table cushion',
  shoeCabinet: 'ชั้นวางรองเท้า ที่เก็บรองเท้า genkan shoe rack',
  washer: 'ซักผ้า เครื่องซักผ้าฝาหน้า washer laundry',
  deckBench: 'ระเบียงไม้ แคร่ ม้านั่ง ที่นั่งในสวน engawa timber deck bench',
  woodStove: 'เตาผิง เตาไฟ เตาฟืน ปล่องไฟ ปล่องควัน ไฟผิง fireplace log burner chimney',
  firewood: 'ฟืน กองฟืน ไม้ฟืน ที่เก็บฟืน log rack wood',
  wallArt: 'รูปภาพ กรอบรูป รูปติดผนัง ภาพวาด ของแต่งผนัง picture frame painting poster',
  deckChair: 'เก้าอี้สนาม เก้าอี้พักผ่อน เก้าอี้ระเบียง เก้าอี้เตี้ย lounge chair terrace',
  palm: 'ปาล์ม ต้นไม้ ต้นมะพร้าว palm tree tropical',
  flowerClump: 'ดอกไม้ ไม้ดอก พุทธรักษา ต้นไม้ flowers canna tropical',
  roundTables: 'โต๊ะกาแฟ โต๊ะรับแขก โต๊ะโซฟา โต๊ะหินอ่อน nesting tables marble',
  sideTable: 'โต๊ะเล็ก โต๊ะข้างโซฟา end table',
  litShelf: 'ตู้หนังสือ ชั้นวางของ ตู้โชว์ ชั้นมีไฟ bookcase display',
  mediaWall: 'ผนังไม้ ชั้นวางทีวี ตู้ทีวี โทรทัศน์ บิลต์อิน built-in television',
  closetIsland: 'วอล์คอิน ตู้ลิ้นชัก ห้องแต่งตัว walk-in drawers',
  bench: 'ม้านั่ง สตูลยาว เก้าอี้ปลายเตียง stool ottoman',
  pendant: 'โคมไฟเพดาน โคมไฟห้อย ไฟแขวน หลอดไฟ light ceiling lamp chandelier',
  dressingTable: 'โต๊ะแต่งตัว โต๊ะแต่งหน้า กระจก สตูล vanity makeup mirror stool',
  ovalTub: 'อ่างน้ำ อ่างแช่ bathtub bath freestanding',
  officeChair: 'เก้าอี้สำนักงาน เก้าอี้คอม เก้าอี้ล้อเลื่อน desk chair swivel',
  dogBrown: 'หมา สุนัข น้องหมา สัตว์เลี้ยง หมาไทย dog puppy pet',
  dogBlack: 'หมา สุนัข น้องหมา สัตว์เลี้ยง หมาไทย dog puppy pet',
  dogSpotted: 'หมา สุนัข น้องหมา สัตว์เลี้ยง หมาไทย dog puppy pet',
  dogRunning: 'หมา สุนัข น้องหมา สัตว์เลี้ยง หมาไทย dog puppy pet วิ่ง run',
  dogPlaying: 'หมา สุนัข น้องหมา สัตว์เลี้ยง หมาไทย dog puppy pet เล่น play',
  acUnit: 'แอร์ เครื่องปรับอากาศ คอมแอร์ คอยล์ร้อน air conditioner',
  solar: 'โซล่าเซลล์ โซล่า โซลาร์รูฟ solar cell',
  column: 'เสาบ้าน pillar post',
  balcony: 'ราวกันตก เฉลียง',
  balconyFrame: 'เฉลียง',
  balconyRail: 'ระเบียงเหล็ก ราวเหล็กดำ เฉลียง steel iron railing',
  balconyWood: 'ระเบียงไม้ ระแนงไม้ เฉลียง slatted deck',
  canopy: 'กันสาด ชายคา หลังคายื่น awning',
  veranda: 'ระเบียงไม้ ชานบ้าน ศาลา terrace deck porch',
  porch: 'ระเบียงหน้าบ้าน เฉลียง ชานบ้าน กันสาดเมทัลชีท porch terrace lean-to',
  skylight: 'หน้าต่างหลังคา สกายไลท์ roof window',
  chimney: 'ปล่องควัน ปล่องเตา flue stack',
  floorVoid: 'ช่องพื้น เจาะพื้น โถงสูง void hole',
  stairStraight: 'บันได stairs',
  stairL: 'บันได stairs',
  stairU: 'บันได บันไดยู stairs',
  pool: 'สระน้ำ',
  patio: 'ลานบ้าน พื้นกระเบื้อง ระเบียงไม้ เทอเรซ terrace paving',
  deck: 'ชานบ้าน ระเบียงไม้ เทอเรซ พื้นไม้นอกบ้าน decking terrace',
  steppingStones: 'ทางเดิน แผ่นหิน path',
  hedge: 'รั้วต้นไม้ พุ่มไม้ bush',
  shrub: 'พุ่มไม้ ต้นไม้ bush',
  grassClump: 'ต้นหญ้า grass',
  planterBed: 'แปลงดอกไม้ กระบะต้นไม้ flower bed',
  gardenLight: 'โคมไฟสวน ไฟทางเดิน ไฟสนาม lamp',
  fencePanel: 'กำแพง fence',
  lounger: 'เตียงริมสระ เก้าอี้ริมสระ',
  outdoorSofa: 'โซฟาสนาม',
  outdoorChair: 'เก้าอี้สนาม',
  outdoorTable: 'โต๊ะสนาม',
  outdoorDining: 'โต๊ะสนาม',
  bbq: 'เตาปิ้งย่าง เตาย่าง ปิ้งย่าง grill bbq',
  firePit: 'กองไฟ เตาไฟ',
  campChair: 'เก้าอี้สนาม เก้าอี้พับ',
}

const squash = (text: string) => text.toLowerCase().replace(/[\s-]+/g, '')

/**
 * Pieces from every menu that match what was typed. Every word has to be found
 * somewhere; a piece CALLED that comes before one that only answers to it, and
 * the rest of the room it stands in comes last.
 */
export function searchPieces(
  text: string,
  /** Its names in both languages. */
  names: (spec: FixtureSpec) => string[],
  roomNames: (place: Place) => string[],
): FixtureSpec[] {
  const words = text.trim().split(/\s+/).map(squash).filter(Boolean)
  if (words.length === 0) return []
  const rank = (spec: FixtureSpec) => {
    const named = names(spec)
    const called = named.map(squash)
    const parts = named.flatMap((name) => name.split(/\s+/).map(squash))
    const also = squash(ALSO[spec.kind] ?? '')
    const rooms = squash(placesOf(spec).flatMap(roomNames).join(' '))
    let worst = 0
    for (const word of words) {
      // "bed" is a bed before it is a bedside table.
      const found = [
        parts.includes(word),
        called.some((name) => name.startsWith(word)),
        called.some((name) => name.includes(word)),
        also.includes(word),
        rooms.includes(word),
      ]
      const score = found.indexOf(true) + 1
      if (score === 0) return 0
      worst = Math.max(worst, score)
    }
    return worst
  }
  return FIXTURE_CATALOG.filter((spec) => !spec.retired)
    .map((spec) => ({ spec, at: rank(spec) }))
    .filter(({ at }) => at > 0)
    .sort((a, b) => a.at - b.at)
    .map(({ spec }) => spec)
}
