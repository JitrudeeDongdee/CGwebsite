/**
 * Adds the product pages of the three single-storey sample houses with a porch.
 * Each slug is the sample's id, which is what links the page to the 3D model.
 *
 *   node scripts/add-small-porch-houses.mjs --photos=<folder>           shows what it would add
 *   node scripts/add-small-porch-houses.mjs --photos=<folder> --write   adds and publishes them
 *
 * `photos` holds a folder per slug with front, back, night and plan (.jpg), all
 * of our own 3D model. The pages say "สอบถามราคา" unless `--estimate` is given,
 * which shows the designer's standard-grade total as "(ราคาประเมิน)", like the
 * earlier houses; it rests on the placeholder rates in `src/pricing/config.ts`.
 * A product that already exists is left alone.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { downscaleJpeg } from './lib/image.mjs'
import { uploadCatalogImage } from './lib/storage.mjs'

/** Cover first. */
const PHOTOS = ['front', 'back', 'night', 'plan']

const spec = (thLabel, enLabel, th, en) => ({ label: { th: thLabel, en: enLabel }, value: { th, en } })

const HOUSES = [
  {
    slug: 'small-porch-4x6',
    name: { th: 'บ้านชั้นเดียวมีระเบียง 4.3×6', en: 'Single-storey house with a porch 4.3×6' },
    about: {
      th: 'บ้านชั้นเดียวหลังเล็ก 1 ห้องนอน 1 ห้องน้ำ หลังคาเพิงสีแดง ผนังสองสีขาวกับฟ้าเทา มีระเบียงหน้าบ้านพร้อมหลังคา ห้องนั่งเล่นอยู่ห้องเดียวกับครัว',
      en: 'A small single-storey house with 1 bedroom and 1 bathroom, a red lean-to roof, white over grey-blue walls, a roofed front porch, and a living room with the kitchen in it.',
    },
    note: {
      th: 'ด้านข้าง ด้านหลัง และผังห้องเป็นแบบที่เราออกแบบเอง',
      en: 'The sides, the back and the room layout are our own design.',
    },
    size: '4.3×6',
    area: '25.8',
    porch: '4.4×1.7',
    bedrooms: '1',
    people: 2,
    /** 25.8 m2 x 18,000 + 3 doors x 8,000 + 4 windows x 6,000 */
    estimate: 512400,
  },
  {
    slug: 'small-porch-8x6',
    name: { th: 'บ้านชั้นเดียว 2 ห้องนอน 7.8×6', en: 'Single-storey house with 2 bedrooms 7.8×6' },
    about: {
      th: 'บ้านชั้นเดียวสำหรับครอบครัว 2 ห้องนอน 1 ห้องน้ำ หลังคาเพิงสีเขียวเข้ม ผนังสองสีครีมกับเขียวอ่อน มีระเบียงหน้าห้องนั่งเล่น ห้องนั่งเล่น โต๊ะอาหาร และครัวอยู่ห้องเดียวกัน',
      en: 'A single-storey family house with 2 bedrooms and 1 bathroom, a dark green lean-to roof, cream over sage walls, a porch in front of the living room, and one room for living, dining and cooking.',
    },
    size: '7.8×6',
    area: '46.8',
    porch: '4.1×1.7',
    bedrooms: '2',
    people: 4,
    /** 46.8 m2 x 18,000 + 4 doors x 8,000 + 7 windows x 6,000 */
    estimate: 916400,
  },
  {
    slug: 'small-porch-4x9',
    name: { th: 'บ้านชั้นเดียวหน้าแคบ 4×9', en: 'Narrow single-storey house 4×9' },
    about: {
      th: 'บ้านชั้นเดียวสำหรับที่ดินหน้าแคบ 1 ห้องนอน 1 ห้องน้ำ และห้องทำงาน หลังคาจั่วสีเทาเข้ม ผนังสองสีขาวกับทราย มีระเบียงลึกหน้าบ้าน นั่งเล่นได้',
      en: 'A single-storey house for a narrow plot with 1 bedroom, 1 bathroom and a study, a charcoal gable roof, white over sand walls, and a front porch deep enough to sit out on.',
    },
    size: '4×9',
    area: '36',
    porch: '4.1×2.2',
    bedrooms: '1',
    extra: spec('ห้องทำงาน', 'Study', '1', '1'),
    people: 2,
    /** 36 m2 x 18,000 + 4 doors x 8,000 + 8 windows x 6,000 */
    estimate: 728000,
  },
]

const MODEL = {
  th: 'รูปเป็นภาพจำลองจากโมเดล 3 มิติ บ้านจริงอาจต่างจากรูป สวนและเฟอร์นิเจอร์เป็นตัวอย่างการตกแต่ง',
  en: 'The pictures are of a 3D model; the actual house may differ. The garden and furniture are shown as decoration examples.',
}

const write = process.argv.includes('--write')
const priced = process.argv.includes('--estimate')
const folder = process.argv.find((arg) => arg.startsWith('--photos='))?.slice('--photos='.length)
if (!folder) throw new Error('--photos=<folder> is required')

const jobs = HOUSES.map((house) => {
  const photos = PHOTOS.map((name) => {
    const bytes = downscaleJpeg(readFileSync(join(folder, house.slug, `${name}.jpg`)), 1600)
    const hash = createHash('sha1').update(bytes).digest('hex').slice(0, 8)
    return { bytes, path: `products/${house.slug}/${name}-${hash}.jpg` }
  })
  const images = photos.map((photo) => photo.path)
  const text = (lang) => [house.about[lang], MODEL[lang], house.note?.[lang]].filter(Boolean).join(' ')
  return {
    photos,
    row: {
      slug: house.slug,
      category: 'house',
      name: house.name,
      short_desc: { th: text('th'), en: text('en') },
      price_from: priced ? house.estimate : null,
      price_unit: priced ? { th: '(ราคาประเมิน)', en: '(estimate)' } : null,
      specs: [
        spec('สไตล์', 'Style', 'โมเดิร์น', 'Modern'),
        spec('ขนาดบ้าน', 'House size', `${house.size} ม.`, `${house.size} m`),
        spec('จำนวนชั้น', 'Storeys', '1 ชั้น', '1'),
        spec('พื้นที่ใช้สอย', 'Floor area', `${house.area} ตร.ม. (ไม่รวมระเบียง)`, `${house.area} m² (without the porch)`),
        spec('ระเบียงหน้าบ้าน', 'Front porch', `${house.porch} ม.`, `${house.porch} m`),
        spec('ห้องนอน', 'Bedrooms', house.bedrooms, house.bedrooms),
        spec('ห้องน้ำ', 'Bathrooms', '1', '1'),
        ...(house.extra ? [house.extra] : []),
        spec('เหมาะสำหรับ', 'Suits', `${house.people} คน`, `${house.people} people`),
      ],
      featured: false,
      best_seller: false,
      published: true,
      image_path: images[0],
      images,
    },
  }
})

const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const { data: found, error } = await db.from('products').select('slug').in('slug', HOUSES.map(({ slug }) => slug))
if (error) throw error
const taken = new Set(found.map(({ slug }) => slug))

for (const { photos, row } of jobs) {
  if (taken.has(row.slug)) {
    console.log(`${row.slug} is already there, nothing changed`)
  } else if (!write) {
    console.log('would add', JSON.stringify(row, null, 1))
  } else {
    for (const { path, bytes } of photos) await uploadCatalogImage(path, bytes, 'image/jpeg')
    const { data, error: failed } = await db.from('products').insert(row).select('id,slug,price_from,published,images')
    if (failed) throw failed
    console.log('added', data)
  }
}
