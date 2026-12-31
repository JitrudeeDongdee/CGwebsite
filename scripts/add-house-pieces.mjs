/**
 * Adds the pieces in the sample houses that the shop has no product
 * for yet, with no price. They go in as drafts unless `--publish` is given.
 *
 *   node scripts/add-house-pieces.mjs --photos=<folder>           lists what it would add
 *   node scripts/add-house-pieces.mjs --photos=<folder> --write   adds it (--publish to show it on the site)
 *
 * `photos` holds the owner's chosen pictures, named "04-โซฟา.jpg" and so on.
 * A slug that already exists is left alone and needs no picture, so a re-run never undoes an edit.
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { downscaleJpeg } from './lib/image.mjs'
import { uploadCatalogImage } from './lib/storage.mjs'

/** photo number, slug, Thai name, English name, category (furniture unless said) */
const PIECES = [
  ['04', 'sofa', 'โซฟา', 'Sofa'],
  ['05', 'coffee-table', 'โต๊ะกลาง', 'Coffee table'],
  ['06', 'dining-set-6', 'ชุดโต๊ะอาหาร 6 ที่นั่ง', '6-seat dining set'],
  ['07', 'desk', 'โต๊ะทำงาน', 'Desk'],
  ['09', 'nightstand', 'ตู้ข้างเตียง', 'Bedside table'],
  ['10', 'rug', 'พรม', 'Rug'],
  ['11', 'floor-lamp', 'โคมไฟตั้งพื้น', 'Floor lamp'],
  ['12', 'potted-plant', 'ไม้กระถาง', 'Potted plant'],
  ['16', 'tv', 'ทีวี', 'TV', 'electronics'],
  ['17', 'toilet', 'โถสุขภัณฑ์', 'Toilet'],
  ['18', 'wash-basin', 'อ่างล้างหน้า', 'Wash basin'],
  ['19', 'shower', 'ฝักบัวอาบน้ำ', 'Shower'],
  ['20', 'sun-lounger', 'เตียงอาบแดด', 'Sun lounger'],
  ['21', 'outdoor-sofa', 'โซฟานอกบ้าน', 'Outdoor sofa'],
  ['22', 'outdoor-chair', 'เก้าอี้นั่งเล่นนอกบ้าน', 'Outdoor lounge chair'],
  ['23', 'outdoor-low-table', 'โต๊ะเตี้ยนอกบ้าน', 'Outdoor low table'],
  ['24', 'outdoor-dining-set', 'ชุดโต๊ะอาหารนอกบ้าน', 'Outdoor dining set'],
  ['25', 'barbecue-grill', 'เตาบาร์บีคิว', 'Barbecue grill'],
  // Not in the owner's folder: pictures of our own 3D models, made with make-piece-pictures.
  ['36', 'armchair', 'เก้าอี้นวม', 'Armchair'],
  ['37', 'shelf', 'ชั้นวางของ', 'Shelf'],
  ['38', 'bathtub', 'อ่างอาบน้ำ', 'Bathtub'],
  // The Japanese house. Its washer is the existing washing-machine product.
  ['39', 'tatami', 'เสื่อทาทามิ', 'Tatami mat'],
  ['40', 'floor-table', 'โต๊ะนั่งพื้นพร้อมเบาะ', 'Floor table with cushions'],
  ['41', 'shoe-cabinet', 'ตู้รองเท้า', 'Shoe cabinet'],
  ['42', 'wooden-deck', 'ชานไม้พนักระแนง', 'Wooden deck with a slatted back'],
  // The Nordic house with a loft.
  ['43', 'wood-stove', 'เตาผิงฟืน', 'Wood stove'],
  ['44', 'firewood-rack', 'ชั้นวางฟืน', 'Firewood rack'],
  ['45', 'wall-pictures', 'ภาพแขวนผนัง', 'Framed wall pictures'],
  ['46', 'deck-chair', 'เก้าอี้ชานบ้านทรงเตี้ย', 'Low deck chair'],
  ['47', 'low-bookcase', 'ชั้นหนังสือเตี้ย', 'Low bookcase'],
  // The narrow house with a porch.
  ['48', 'sofa-side-table', 'โต๊ะข้างโซฟา', 'Sofa side table'],
]

const write = process.argv.includes('--write')
const published = process.argv.includes('--publish')
const folder = process.argv.find((arg) => arg.startsWith('--photos='))?.slice('--photos='.length)
if (!folder) throw new Error('--photos=<folder> is required')

const url = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL)?.replace(/\/+$/, '')
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? (write ? undefined : process.env.VITE_SUPABASE_ANON_KEY)
if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required')
const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }

const response = await fetch(`${url}/rest/v1/products?select=slug`, { headers })
if (!response.ok) throw new Error(`reading products: ${response.status} ${await response.text()}`)
const taken = new Set((await response.json()).map((row) => row.slug))

const files = readdirSync(folder)
const jobs = PIECES.filter(([, slug]) => !taken.has(slug)).map(([no, slug, th, en, category = 'furniture']) => {
  const file = files.find((name) => name.startsWith(`${no}-`))
  if (!file) throw new Error(`${slug}: no photo numbered ${no} in ${folder}`)
  const bytes = downscaleJpeg(readFileSync(join(folder, file)), 1600)
  const hash = createHash('sha1').update(bytes).digest('hex').slice(0, 8)
  const path = `products/${slug}-${hash}.jpg`
  return {
    file, bytes, path,
    row: {
      slug, category, name: { th, en },
      short_desc: {
        th: `${th} สอบถามรุ่น ขนาด และราคาได้ที่ร้าน รูปเป็นภาพตัวอย่าง`,
        en: `${en}. Ask us about models, sizes and prices. The picture is an example.`,
      },
      price_from: null, price_unit: null, specs: [],
      featured: false, best_seller: false, published,
      image_path: path, images: [path],
    },
  }
})

for (const { file, bytes, path, row } of jobs) {
  if (write) {
    await uploadCatalogImage(path, bytes, 'image/jpeg')
    const added = await fetch(`${url}/rest/v1/products`, { method: 'POST', headers, body: JSON.stringify(row) })
    if (!added.ok) throw new Error(`${row.slug}: ${added.status} ${await added.text()}`)
  }
  console.log(`  ${write ? 'added' : 'would add'}  ${row.slug} | ${row.name.th} | ${row.category} | ${file} ${Math.round(bytes.length / 1024)} kB`)
}
