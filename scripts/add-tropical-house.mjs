/**
 * Adds the product page of the tropical sample house with a pool. Its slug is the
 * sample's id, which is what links the page to the 3D model.
 *
 *   node scripts/add-tropical-house.mjs --photos=<folder>           shows what it would add
 *   node scripts/add-tropical-house.mjs --photos=<folder> --write   adds and publishes it
 *
 * The price is the designer's standard-grade total, so it rests on the
 * placeholder rates in `src/pricing/config.ts`, shown as "(ราคาประเมิน)" like
 * the Japanese house's. A product that already exists is left alone.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { downscaleJpeg } from './lib/image.mjs'
import { uploadCatalogImage } from './lib/storage.mjs'

const SLUG = 'tropical-pool-14x13'
/** The cover is a picture generated from our model; the rest are the model itself. */
const PHOTOS = ['cover', 'pool', 'dusk', 'entrance', 'inside', 'plan-1', 'plan-2']
/** 241.145 m2 x 18,000 + 16 doors x 8,000 + 17 windows x 6,000 */
const PRICE = 4570610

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
  name: { th: 'บ้านทรอปิคอล 2 ชั้นมีสระ 13.8×13.4', en: 'Two-storey tropical house with a pool 13.8×13.4' },
  short_desc: {
    th: 'บ้านสองชั้นหลังคาปั้นหยาชายคาลึก ผนังสีครีมกับไม้ ห้องนั่งเล่นยื่นออกข้างสระ มีดาดฟ้าอยู่ด้านบน เฉลียงไม้มีหลังคา และห้องนอนชั้นล่าง 1 ห้อง รูปปกเป็นภาพจำลองที่สร้างจากแบบบ้านหลังนี้ บ้านจริงอาจต่างจากรูป ดูแบบบ้านได้ในโมเดล 3 มิติ สระ สวน เฟอร์นิเจอร์ และสุนัขเป็นตัวอย่างการตกแต่ง ไม่รวมในราคา',
    en: 'Two storeys under a hipped roof with deep eaves, cream walls and timber, a living room beside the pool with an open terrace on top, a roofed timber veranda and one bedroom downstairs. The cover is a computer-generated picture made from this design; the actual house may differ. See the design in the 3D model. The pool, garden, furniture and dogs are shown as decoration examples and are not in the price.',
  },
  price_from: PRICE,
  price_unit: { th: '(ราคาประเมิน)', en: '(estimate)' },
  specs: [
    spec('สไตล์', 'Style', 'ทรอปิคอล', 'Tropical'),
    spec('ขนาดบ้าน', 'House size', '13.8×13.4 ม.', '13.8×13.4 m'),
    spec('จำนวนชั้น', 'Storeys', '2 ชั้น', '2'),
    spec('พื้นที่รวม', 'Total area', '241.1 ตร.ม. (ไม่รวมเฉลียงและดาดฟ้า)', '241.1 m² (without the veranda and terrace)'),
    spec('พื้นที่ชั้นล่าง / ชั้นบน', 'Ground floor / upper floor', '132.8 / 108.4 ตร.ม.', '132.8 / 108.4 m²'),
    spec('ห้องนอน', 'Bedrooms', '4 (ชั้นล่าง 1 ชั้นบน 3)', '4 (1 downstairs, 3 upstairs)'),
    spec('ห้องน้ำ', 'Bathrooms', '4 (รวมห้องส้วมในห้องซักล้าง)', '4 (including the WC in the washroom)'),
    spec('เหมาะสำหรับ', 'Suits', '8 คน', '8 people'),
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
