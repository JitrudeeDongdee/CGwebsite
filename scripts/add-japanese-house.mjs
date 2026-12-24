/**
 * Adds the product page of the Japanese two-storey sample house. Its slug is the
 * sample's id, which is what links the page to the 3D model.
 *
 *   node scripts/add-japanese-house.mjs --photos=<folder>           shows what it would add
 *   node scripts/add-japanese-house.mjs --photos=<folder> --write   adds and publishes it
 *
 * The price is the designer's standard-grade total, so it rests on the
 * placeholder rates in `src/pricing/config.ts`; the owner agreed to show it as
 * "(ราคาประเมิน)" on 24 Dec 2026. A product that already exists is left alone.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { downscaleJpeg } from './lib/image.mjs'
import { uploadCatalogImage } from './lib/storage.mjs'

const SLUG = 'japanese-two-storey-10x8'
/** Pictures of our own 3D model, cover first. */
const PHOTOS = ['front', 'dusk', 'aerial', 'inside', 'plan-1', 'plan-2']
/** 157.845 m2 x 18,000 + 17 doors x 8,000 + 14 windows x 6,000 */
const PRICE = 3061210

const spec = (thLabel, enLabel, th, en) => ({ label: { th: thLabel, en: enLabel }, value: { th, en } })
const write = process.argv.includes('--write')
const folder = process.argv.find((arg) => arg.startsWith('--photos='))?.slice('--photos='.length)
if (!folder) throw new Error('--photos=<folder> is required')

const photos = PHOTOS.map((name) => {
  const bytes = downscaleJpeg(readFileSync(join(folder, `${name}.jpg`)), 1600)
  const hash = createHash('sha1').update(bytes).digest('hex').slice(0, 8)
  return { bytes, path: `products/${SLUG}/${name}-${hash}.jpg` }
})
const images = photos.map((photo) => photo.path)
const row = {
  slug: SLUG,
  category: 'house',
  name: { th: 'บ้านญี่ปุ่นโมเดิร์น 2 ชั้น 10×8.5', en: 'Japanese modern two-storey house 10×8.5' },
  short_desc: {
    th: 'บ้านญี่ปุ่นโมเดิร์น 2 ชั้น 2 ห้องนอน 2 ห้องน้ำ มีห้องเสื่อญี่ปุ่นทั้งสองชั้น หลังคาจั่วสองทิศ ระเบียงไม้ชั้นบน และเฉลียงมีหลังคาหลังบ้าน รูปเป็นภาพจำลอง 3 มิติ สวนและเฟอร์นิเจอร์เป็นตัวอย่างการตกแต่ง',
    en: 'A Japanese modern two-storey house with 2 bedrooms, 2 bathrooms, a tatami room on each floor, crossing gables, a timber balcony upstairs and a covered veranda at the back. Images are 3D renderings; the garden and furniture are shown as decoration examples.',
  },
  price_from: PRICE,
  price_unit: { th: '(ราคาประเมิน)', en: '(estimate)' },
  specs: [
    spec('สไตล์', 'Style', 'ญี่ปุ่นโมเดิร์น', 'Japanese modern'),
    spec('ขนาดบ้าน', 'House size', '10×8.5 ม.', '10×8.5 m'),
    spec('จำนวนชั้น', 'Storeys', '2 ชั้น', '2'),
    spec('พื้นที่รวม', 'Total area', '157.8 ตร.ม.', '157.8 m²'),
    spec('พื้นที่ชั้นล่าง / ชั้นบน', 'Ground / upper floor', '84.6 / 73.2 ตร.ม.', '84.6 / 73.2 m²'),
    spec('ห้องนอน', 'Bedrooms', '2', '2'),
    spec('ห้องน้ำ', 'Bathrooms', '2', '2'),
    spec('ห้องเสื่อญี่ปุ่น', 'Tatami rooms', '2', '2'),
    spec('เหมาะสำหรับ', 'Suits', '4 คน', '4 people'),
  ],
  featured: false,
  best_seller: false,
  published: true,
  image_path: images[0],
  images,
}

const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const { data: found, error } = await db.from('products').select('slug').eq('slug', SLUG)
if (error) throw error
if (found.length) {
  console.log(`${SLUG} is already there, nothing changed`)
} else if (!write) {
  console.log('would add', JSON.stringify(row, null, 1))
} else {
  for (const { path, bytes } of photos) await uploadCatalogImage(path, bytes, 'image/jpeg')
  const { data, error: failed } = await db.from('products').insert(row).select('id,slug,price_from,published,images')
  if (failed) throw failed
  console.log('added', data)
}
