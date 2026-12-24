import type { Product, ProductCategory } from './types'

const perDay = { th: 'ต่อวัน', en: 'per day' }

/**
 * Seed product catalog. Placeholder content/prices — real data + photos
 * (public/products/<slug>.jpg) come from the company. Houses are the core line;
 * electronics / furniture / rental are the secondary lines.
 */
export const PRODUCTS: Product[] = [
  {
    id: 'p-modern-two-storey-10x9',
    slug: 'modern-two-storey-10x9',
    category: 'house',
    name: { th: 'บ้านโมเดิร์น 2 ชั้น 10×9', en: 'Modern two-storey house 10×9' },
    shortDesc: {
      th: 'บ้านโมเดิร์น 2 ชั้น 3 ห้องนอน 2 ห้องน้ำ มีโรงรถในตัวและระเบียงชั้นบน',
      en: 'A modern two-storey house with 3 bedrooms, 2 bathrooms, a built-in garage and upstairs balconies.',
    },
    priceFrom: 3365370,
    priceUnit: { th: '(ราคาประเมิน)', en: '(estimate)' },
    specs: [
      { label: { th: 'พื้นที่รวม', en: 'Total area' }, value: { th: '176 ตร.ม. (รวมโรงรถ)', en: '176 m² (garage included)' } },
      { label: { th: 'ห้องนอน', en: 'Bedrooms' }, value: { th: '3', en: '3' } },
      { label: { th: 'ห้องน้ำ', en: 'Bathrooms' }, value: { th: '2', en: '2' } },
    ],
    imagePath: 'products/modern-two-storey-10x9/my1eghrd-house-front.jpg',
    featured: true,
    bestSeller: true,
  },
  {
    id: 'p-smart-home',
    slug: 'smart-home-system',
    category: 'electronics',
    name: { th: 'ระบบบ้านอัจฉริยะ', en: 'Smart home system' },
    shortDesc: { th: 'ควบคุมไฟ กล้อง และประตูผ่านมือถือ ติดตั้งพร้อมบ้าน', en: 'App control for lights, cameras and doors.' },
    priceFrom: null,
    specs: [
      { label: { th: 'ควบคุมผ่าน', en: 'Control via' }, value: { th: 'แอปมือถือ', en: 'Mobile app' } },
      { label: { th: 'ติดตั้ง', en: 'Install' }, value: { th: 'พร้อมงานบ้าน', en: 'With the build' } },
    ],
    featured: false,
    bestSeller: true,
  },
  {
    id: 'p-power-cabinet',
    slug: 'electrical-control-cabinet',
    category: 'electronics',
    name: { th: 'ตู้ควบคุมไฟฟ้า', en: 'Electrical control cabinet' },
    shortDesc: { th: 'ตู้ควบคุมและกระจายไฟสำหรับบ้านและงานติดตั้ง', en: 'Control and distribution cabinets.' },
    priceFrom: null,
    specs: [{ label: { th: 'มาตรฐาน', en: 'Standard' }, value: { th: 'ตามการออกแบบ', en: 'Per design' } }],
    featured: false,
  },
  {
    id: 'p-builtin-kitchen',
    slug: 'built-in-kitchen',
    category: 'furniture',
    name: { th: 'ชุดครัวบิลต์อิน', en: 'Built-in kitchen' },
    shortDesc: { th: 'เคาน์เตอร์ครัวบิลต์อิน วัสดุกันชื้น จัดตามพื้นที่จริง', en: 'Moisture-resistant built-in kitchen counters.' },
    priceFrom: null,
    specs: [{ label: { th: 'วัสดุ', en: 'Material' }, value: { th: 'กันชื้น', en: 'Moisture-resistant' } }],
    featured: true,
    bestSeller: true,
  },
  {
    id: 'p-wardrobe',
    slug: 'built-in-wardrobe',
    category: 'furniture',
    name: { th: 'ตู้เสื้อผ้าบิลต์อิน', en: 'Built-in wardrobe' },
    shortDesc: { th: 'ตู้เสื้อผ้าบิลต์อินตามขนาดห้อง เข้าชุดกับแบบบ้าน', en: 'Built-in wardrobes sized to the room.' },
    priceFrom: null,
    specs: [{ label: { th: 'ออกแบบ', en: 'Design' }, value: { th: 'ตามขนาดห้อง', en: 'To room size' } }],
    featured: false,
  },
  {
    id: 'p-backhoe',
    slug: 'backhoe-rental',
    category: 'rental',
    name: { th: 'รถแบคโฮให้เช่า', en: 'Backhoe rental' },
    shortDesc: { th: 'รถขุดแบคโฮให้เช่า พร้อมคนขับและทีมสนับสนุน', en: 'Backhoe excavator rental with operator.' },
    priceFrom: null,
    priceUnit: perDay,
    specs: [{ label: { th: 'พร้อม', en: 'Includes' }, value: { th: 'คนขับ', en: 'Operator' } }],
    featured: true,
    bestSeller: true,
  },
  {
    id: 'p-crane-truck',
    slug: 'crane-truck-rental',
    category: 'rental',
    name: { th: 'รถเครนให้เช่า', en: 'Crane truck rental' },
    shortDesc: { th: 'รถเครนสำหรับยกและติดตั้งงานก่อสร้าง', en: 'Crane truck for lifting and installation.' },
    priceFrom: null,
    priceUnit: perDay,
    specs: [{ label: { th: 'พร้อม', en: 'Includes' }, value: { th: 'คนขับ', en: 'Operator' } }],
    featured: false,
  },
  {
    id: 'p-fiber-cabling',
    slug: 'fiber-optic-cabling',
    category: 'contracting',
    name: { th: 'รับเหมาเดินสายไฟเบอร์ออปติก', en: 'Fiber-optic cabling' },
    shortDesc: {
      th: 'เดินสายไฟเบอร์ออปติกและงานระบบเครือข่าย พร้อมทีมช่างและอุปกรณ์',
      en: 'Fiber-optic cabling and network systems, with crew and equipment.',
    },
    priceFrom: null,
    specs: [{ label: { th: 'คิดราคา', en: 'Pricing' }, value: { th: 'ตามหน้างาน', en: 'Per site' } }],
    featured: true,
    bestSeller: true,
  },
  {
    id: 'p-electrical-work',
    slug: 'electrical-systems',
    category: 'contracting',
    name: { th: 'งานระบบไฟฟ้า', en: 'Electrical systems' },
    shortDesc: {
      th: 'ติดตั้งและซ่อมบำรุงระบบไฟฟ้าอาคาร พร้อมรับประกันงาน',
      en: 'Building electrical installation and maintenance, with a warranty.',
    },
    priceFrom: null,
    specs: [{ label: { th: 'คิดราคา', en: 'Pricing' }, value: { th: 'ตามหน้างาน', en: 'Per site' } }],
    featured: false,
  },
  // Household appliances the shop carries alongside the systems work. Prices are
  // per-model and change often, so these are all "สอบถามราคา" rather than a
  // number that would go stale in the catalogue.
  {
    id: 'p-refrigerator',
    slug: 'refrigerator',
    category: 'electronics',
    name: { th: 'ตู้เย็น', en: 'Refrigerator' },
    shortDesc: { th: 'ตู้เย็น 1–2 ประตู หลายขนาด พร้อมส่งและติดตั้ง', en: 'One- and two-door fridges in several sizes, delivered and set up.' },
    priceFrom: null,
    specs: [
      { label: { th: 'แบบ', en: 'Type' }, value: { th: '1–2 ประตู', en: 'One or two door' } },
      { label: { th: 'บริการ', en: 'Service' }, value: { th: 'ส่งและติดตั้ง', en: 'Delivery and setup' } },
    ],
    featured: false,
  },
  {
    id: 'p-steel-sections',
    slug: 'steel-sections',
    category: 'contracting',
    name: { th: 'เหล็กรูปพรรณ', en: 'Steel sections' },
    shortDesc: {
      th: 'เหล็กกล่อง เหล็กแป๊บ และเหล็กตัวซี สำหรับงานโครงสร้าง มีสต๊อกหน้าร้าน ตัดตามขนาดและส่งถึงหน้างาน',
      en: 'Square and rectangular tube and C-channel for structural work, in stock, cut to size and delivered to site.',
    },
    priceFrom: null,
    specs: [
      { label: { th: 'ชนิด', en: 'Sections' }, value: { th: 'เหล็กกล่อง / แป๊บเหลี่ยม / ตัวซี', en: 'Square tube / rectangular tube / C-channel' } },
      { label: { th: 'บริการ', en: 'Service' }, value: { th: 'ตัดตามขนาด ส่งถึงหน้างาน', en: 'Cut to size, site delivery' } },
      { label: { th: 'คิดราคา', en: 'Pricing' }, value: { th: 'ตามขนาดและน้ำหนัก', en: 'By size and weight' } },
    ],
    featured: false,
  },
  {
    id: 'p-air-conditioner',
    slug: 'air-conditioner',
    category: 'electronics',
    name: { th: 'เครื่องปรับอากาศ', en: 'Air conditioner' },
    shortDesc: {
      th: 'แอร์ติดผนังระบบอินเวอร์เตอร์ พร้อมทีมช่างติดตั้งและเดินท่อของเราเอง',
      en: 'Wall-mounted inverter air conditioners, fitted and piped by our own crew.',
    },
    priceFrom: null,
    specs: [
      { label: { th: 'ขนาด', en: 'Capacity' }, value: { th: '9,000–24,000 BTU', en: '9,000–24,000 BTU' } },
      { label: { th: 'ระบบ', en: 'Type' }, value: { th: 'อินเวอร์เตอร์', en: 'Inverter' } },
      { label: { th: 'บริการ', en: 'Service' }, value: { th: 'ติดตั้งและเดินท่อ', en: 'Install and pipework' } },
    ],
    featured: false,
  },
  {
    id: 'p-bed-frame',
    slug: 'bed-frame',
    category: 'furniture',
    name: { th: 'เตียงนอน', en: 'Bed frame' },
    shortDesc: { th: 'เตียงนอนพร้อมหัวเตียง หลายขนาด เข้าชุดกับตู้เสื้อผ้าบิลต์อิน', en: 'Bed frames with headboard, sized to match the built-in wardrobes.' },
    priceFrom: null,
    specs: [
      { label: { th: 'ขนาด', en: 'Sizes' }, value: { th: '3.5 / 5 / 6 ฟุต', en: '3.5 / 5 / 6 ft' } },
      { label: { th: 'เข้าชุดกับ', en: 'Matches' }, value: { th: 'ตู้เสื้อผ้าบิลต์อิน', en: 'Built-in wardrobes' } },
    ],
    featured: false,
  },
]

export function getProduct(slug: string): Product | undefined {
  return PRODUCTS.find((p) => p.slug === slug)
}

export function productsByCategory(category: ProductCategory | 'all'): Product[] {
  return category === 'all' ? PRODUCTS : PRODUCTS.filter((p) => p.category === category)
}

/** The product to lead with for a line: its best seller, else a featured one, else the first. */
export function heroProductFor(category: ProductCategory): Product | undefined {
  const list = productsByCategory(category)
  return list.find((p) => p.bestSeller) ?? list.find((p) => p.featured) ?? list[0]
}
