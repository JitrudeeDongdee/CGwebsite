/**
 * Starting prices for the furniture and appliances in the sample houses, shown
 * as "ขึ้นไป (ราคาประเมิน)". The owner asked for them on 24 Dec 2026 until the
 * shop's own prices are in. They are rounded from homepro.co.th listings of that
 * day, near the lower end or the middle of comparable models.
 *
 *   node scripts/set-estimated-prices.mjs           lists what it would set
 *   node scripts/set-estimated-prices.mjs --write   sets it
 *
 * Only fills a price that is still empty, so it never undoes the owner's own.
 */
import { createClient } from '@supabase/supabase-js'

/** slug, baht, the size the price is for (Thai, English) */
const PRICES = [
  ['sofa', 13900, '3 ที่นั่ง', '3 seats'],
  ['coffee-table', 2990, 'ยาวประมาณ 100 ซม.', 'About 100 cm long'],
  ['dining-set-6', 12900, 'โต๊ะ 1 ตัว พร้อม 6 ที่นั่ง', 'Table with 6 seats'],
  ['desk', 2590, 'กว้าง 120 ซม. ไม่รวมเก้าอี้', '120 cm wide, chair not included'],
  ['armchair', 8990, '1 ที่นั่ง', '1 seat'],
  ['nightstand', 2190, '2 ลิ้นชัก กว้าง 45 ซม.', '2 drawers, 45 cm wide'],
  ['shelf', 1890, '4 ชั้น', '4 tiers'],
  ['rug', 3490, '160 x 230 ซม.', '160 x 230 cm'],
  ['floor-lamp', 2290, '1 ตัว', '1 lamp'],
  ['potted-plant', 1690, 'ต้นไม้ประดิษฐ์ สูงประมาณ 150 ซม.', 'Artificial plant, about 150 cm tall'],
  ['tv', 12990, '55 นิ้ว 4K', '55 inch 4K'],
  ['toilet', 5990, 'แบบชิ้นเดียว ไม่รวมติดตั้ง', 'One piece, installation not included'],
  ['wash-basin', 1690, 'เฉพาะอ่าง ไม่รวมก๊อกและติดตั้ง', 'Basin only, tap and installation not included'],
  ['shower', 2390, 'ชุดเรนชาวเวอร์ ไม่รวมติดตั้ง', 'Rain shower set, installation not included'],
  ['bathtub', 11990, 'ยาว 160 ซม. ไม่รวมติดตั้ง', '160 cm long, installation not included'],
  ['sun-lounger', 8900, '1 ตัว', '1 lounger'],
  ['outdoor-sofa', 22000, '3 ที่นั่ง', '3 seats'],
  ['outdoor-chair', 3200, '1 ตัว', '1 chair'],
  ['outdoor-low-table', 2900, 'ขนาดเล็ก ประมาณ 40 x 40 ซม.', 'Small, about 40 x 40 cm'],
  ['outdoor-dining-set', 17900, 'โต๊ะ 1 ตัว พร้อม 4 ที่นั่ง', 'Table with 4 seats'],
  ['barbecue-grill', 8990, 'เตาแก๊ส 2 หัว', 'Gas, 2 burners'],
  ['bed-frame', 9990, '5 ฟุต ไม่รวมที่นอน', '5 ft, mattress not included'],
  ['refrigerator', 10490, '2 ประตู ประมาณ 9 คิว', '2 doors, about 9 cu ft'],
  ['air-conditioner', 18990, '12,000 BTU อินเวอร์เตอร์ ไม่รวมติดตั้ง', '12,000 BTU inverter, installation not included'],
  ['tatami', 3990, '180 x 200 ซม.', '180 x 200 cm'],
  ['shoe-cabinet', 3890, 'กว้างประมาณ 76 ซม.', 'About 76 cm wide'],
  ['washing-machine', 12990, 'ฝาหน้า 12 กก. ไม่รวมติดตั้ง', 'Front load, 12 kg, installation not included'],
]

const write = process.argv.includes('--write')
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const { data, error } = await db.from('products').select('slug,price_from,specs').in('slug', PRICES.map((p) => p[0]))
if (error) throw error

for (const [slug, price, th, en] of PRICES) {
  const row = data.find((r) => r.slug === slug)
  if (!row || row.price_from != null) {
    console.log('  skip     ', slug, row ? `already ${row.price_from}` : 'not found')
    continue
  }
  if (write) {
    const { data: done, error: failed } = await db
      .from('products')
      .update({
        price_from: price,
        price_unit: { th: 'ขึ้นไป (ราคาประเมิน)', en: 'and up (estimate)' },
        specs: [{ label: { th: 'ราคานี้สำหรับ', en: 'Price is for' }, value: { th, en } }, ...(row.specs ?? [])],
      })
      .eq('slug', slug)
      .is('price_from', null)
      .select('slug')
    if (failed) throw failed
    if (!done.length) throw new Error(`${slug}: nothing was updated`)
  }
  console.log(write ? '  set      ' : '  would set', slug, price, '|', th)
}
