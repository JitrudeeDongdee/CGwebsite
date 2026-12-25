/**
 * Adds the product page of the timber sample house with a loft. Its slug is the
 * sample's id, which is what links the page to the 3D model.
 *
 *   node scripts/add-timber-house.mjs --photos=<folder>           shows what it would add
 *   node scripts/add-timber-house.mjs --photos=<folder> --write   adds and publishes it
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

const SLUG = 'timber-loft-7x9'
/** Pictures of our own 3D model, cover first. */
const PHOTOS = ['front', 'dusk', 'back', 'inside', 'plan-1', 'plan-2']
/** 110.655 m2 x 18,000 + 6 doors x 8,000 + 10 windows x 6,000 */
const PRICE = 2099790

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
  name: { th: 'บ้านนอร์ดิกมีชั้นลอย 7.5×9.5', en: 'Nordic timber house with a loft 7.5×9.5' },
  short_desc: {
    th: 'บ้านไม้ฝาแนวตั้ง หลังคาจั่วสูงสีดำ หน้าบ้านเป็นกระจกสูงถึงยอดจั่ว ห้องนั่งเล่นโล่งถึงหลังคา ห้องนอนอยู่บนชั้นลอย มีเตาผิงและชานไม้หน้าบ้าน รูปเป็นภาพจำลอง 3 มิติ สวนและเฟอร์นิเจอร์เป็นตัวอย่างการตกแต่ง',
    en: 'Upright timber boards under a steep black roof, with a front glazed up to the ridge, a living room open to the roof, a bedroom on the loft, a wood stove and a timber deck. Images are 3D renderings; the garden and furniture are shown as decoration examples.',
  },
  price_from: PRICE,
  price_unit: { th: '(ราคาประเมิน)', en: '(estimate)' },
  specs: [
    spec('สไตล์', 'Style', 'นอร์ดิก', 'Nordic'),
    spec('ขนาดบ้าน', 'House size', '7.5×9.5 ม.', '7.5×9.5 m'),
    spec('จำนวนชั้น', 'Storeys', '2 ชั้น (ชั้นบนเป็นชั้นลอย)', '2 (the upper one is a loft)'),
    spec('พื้นที่รวม', 'Total area', '110.7 ตร.ม. (วัดที่พื้น รวมใต้หลังคาลาด)', '110.7 m² (at floor level, including under the slope)'),
    spec('พื้นที่ชั้นล่าง / ชั้นลอย', 'Ground floor / loft', '71.3 / 39.4 ตร.ม.', '71.3 / 39.4 m²'),
    spec('ห้องนอน', 'Bedrooms', '1', '1'),
    spec('ห้องน้ำ', 'Bathrooms', '1', '1'),
    spec('เหมาะสำหรับ', 'Suits', '2 คน', '2 people'),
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
