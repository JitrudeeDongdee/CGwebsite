import { useTranslation } from 'react-i18next'
import { useTheme } from '@mui/material/styles'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

/**
 * Hand-drawn, theme-aware SVG diagrams for the knowledge articles.
 *
 * Drawn in code rather than shipped as images, for the same reasons the rest of
 * the site favours it (see spec's "drawn in code" theme): no bytes to download,
 * no licence to track, and they read correctly in both light and dark because
 * every colour comes from the MUI theme. Labels are bilingual, chosen from the
 * active language — during prerender that is Thai (the documented default), so
 * the static HTML carries the Thai labels a non-JS crawler reads.
 *
 * A section opts in with `diagram: "<key>"` in `articles.json`; `<ArticleDiagram>`
 * looks the key up here and renders nothing for an unknown one, so a typo can
 * never break a page.
 */

type Lang = 'th' | 'en'

function useLang(): Lang {
  const { i18n } = useTranslation()
  return i18n.resolvedLanguage === 'en' ? 'en' : 'th'
}

/** Shared frame: a titled, responsive box with the caption below. */
function DiagramFrame({
  title,
  caption,
  viewBox,
  children,
}: {
  title: string
  caption: string
  viewBox: string
  children: React.ReactNode
}) {
  const theme = useTheme()
  return (
    <Box
      component="figure"
      sx={{
        m: 0,
        mt: 3,
        p: { xs: 2, md: 2.5 },
        borderRadius: 3,
        border: 1,
        borderColor: 'divider',
        bgcolor: 'background.default',
      }}
    >
      <Box
        component="svg"
        viewBox={viewBox}
        role="img"
        aria-label={title}
        sx={{ width: '100%', height: 'auto', display: 'block', fontFamily: 'inherit' }}
        style={{ color: theme.palette.text.primary }}
      >
        {children}
      </Box>
      <Typography
        component="figcaption"
        sx={{ mt: 1.5, color: 'text.secondary', fontSize: 13.5, lineHeight: 1.6, textAlign: 'center' }}
      >
        {caption}
      </Typography>
    </Box>
  )
}

/**
 * What drives a knock-down house's price — the factors and their RELATIVE
 * weight, never amounts (per the project's no-prices rule). Horizontal bars,
 * longest at the top, with no axis numbers.
 */
function BudgetFactorsDiagram() {
  const theme = useTheme()
  const lang = useLang()
  const brand = theme.palette.primary.main
  const ink = theme.palette.text.primary
  const sub = theme.palette.text.secondary

  const rows =
    lang === 'en'
      ? [
          { label: 'Size & rooms', w: 1 },
          { label: 'Wall & roof materials, insulation', w: 0.86 },
          { label: 'Foundation & site prep', w: 0.72 },
          { label: 'Electrics, plumbing, bathroom', w: 0.62 },
          { label: 'Transport & crane', w: 0.46 },
          { label: 'Finishes (floor, paint, built-ins)', w: 0.34 },
        ]
      : [
          { label: 'ขนาดและจำนวนห้อง', w: 1 },
          { label: 'วัสดุผนัง-หลังคา และฉนวน', w: 0.86 },
          { label: 'ฐานรากและการปรับพื้นที่', w: 0.72 },
          { label: 'ไฟฟ้า ประปา ห้องน้ำ', w: 0.62 },
          { label: 'ค่าขนส่งและรถเครน', w: 0.46 },
          { label: 'งานตกแต่ง (พื้น สี บิวต์อิน)', w: 0.34 },
        ]

  const x0 = 236
  const barMax = 364
  const rowH = 40
  const top = 18
  const axisLabel = lang === 'en' ? 'Typical weight on the price  →' : 'น้ำหนักที่มีต่อราคา (มาก → น้อย)'

  return (
    <DiagramFrame
      viewBox="0 0 640 300"
      title={lang === 'en' ? 'What drives the price of a knock-down house' : 'อะไรทำให้ราคาบ้านน็อคดาวน์ขยับ'}
      caption={
        lang === 'en'
          ? 'Relative weight of each factor — the levers that move the price, not actual amounts.'
          : 'น้ำหนักโดยเปรียบเทียบของแต่ละปัจจัย แสดงว่าอะไรขยับราคา ไม่ใช่จำนวนเงินจริง'
      }
    >
      {rows.map((r, i) => {
        const y = top + i * rowH
        return (
          <g key={r.label}>
            <text x={x0 - 12} y={y + 15} textAnchor="end" fontSize={14} fill={ink}>
              {r.label}
            </text>
            <rect x={x0} y={y} width={barMax} height={22} rx={5} fill={theme.palette.action.hover} />
            <rect
              x={x0}
              y={y}
              width={Math.max(10, barMax * r.w)}
              height={22}
              rx={5}
              fill={brand}
              opacity={0.55 + 0.45 * r.w}
            />
          </g>
        )
      })}
      <line x1={x0} y1={top - 6} x2={x0} y2={top + rows.length * rowH - 10} stroke={theme.palette.divider} strokeWidth={1} />
      <text x={x0} y={top + rows.length * rowH + 10} fontSize={12.5} fill={sub}>
        {axisLabel}
      </text>
    </DiagramFrame>
  )
}

/**
 * A house cross-section: where heat comes in (the roof, the sunny wall) and the
 * four levers that cut it — roof colour/insulation, eaves shade, wall
 * insulation and cross-ventilation.
 */
function HeatSectionDiagram() {
  const theme = useTheme()
  const lang = useLang()
  const ink = theme.palette.text.primary
  const sub = theme.palette.text.secondary
  const brand = theme.palette.primary.main
  const heat = theme.palette.secondary.main // terracotta — sun & heat
  const wall = theme.palette.background.paper
  const line = theme.palette.divider

  const T = (th: string, en: string) => (lang === 'en' ? en : th)

  return (
    <DiagramFrame
      viewBox="0 0 640 380"
      title={T('บ้านน็อคดาวน์รับความร้อนและระบายความร้อนอย่างไร', 'How heat enters a house and how to cut it')}
      caption={T(
        'ความร้อนเข้าทางหลังคาและผนังด้านแดด ลดได้ด้วยหลังคาสะท้อนความร้อน ฉนวน ชายคา และการระบายอากาศ',
        'Heat enters through the roof and the sunny wall; a reflective roof, insulation, eaves and cross-ventilation cut it.',
      )}
    >
      {/* sun */}
      <circle cx={566} cy={54} r={26} fill={heat} opacity={0.9} />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
        const r1 = 32
        const r2 = 42
        const rad = (a * Math.PI) / 180
        return (
          <line
            key={a}
            x1={566 + r1 * Math.cos(rad)}
            y1={54 + r1 * Math.sin(rad)}
            x2={566 + r2 * Math.cos(rad)}
            y2={54 + r2 * Math.sin(rad)}
            stroke={heat}
            strokeWidth={3}
            strokeLinecap="round"
            opacity={0.9}
          />
        )
      })}

      {/* heat-in arrows onto the roof */}
      {[[470, 60], [430, 78], [390, 96]].map(([x, y], i) => (
        <line
          key={i}
          x1={x + 34}
          y1={y - 20}
          x2={x}
          y2={y + 6}
          stroke={heat}
          strokeWidth={3}
          strokeLinecap="round"
          markerEnd="url(#heatArrow)"
        />
      ))}
      <defs>
        <marker id="heatArrow" markerWidth="8" markerHeight="8" refX="5" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill={heat} />
        </marker>
        <marker id="airArrow" markerWidth="8" markerHeight="8" refX="5" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill={brand} />
        </marker>
      </defs>

      {/* ground */}
      <line x1={40} y1={330} x2={600} y2={330} stroke={line} strokeWidth={2} />

      {/* piers (raised floor) */}
      <rect x={150} y={300} width={12} height={30} fill={sub} opacity={0.5} />
      <rect x={398} y={300} width={12} height={30} fill={sub} opacity={0.5} />

      {/* roof */}
      <polygon points="120,150 280,78 440,150" fill={brand} opacity={0.22} stroke={brand} strokeWidth={2} />
      {/* eaves overhang */}
      <line x1={110} y1={152} x2={452} y2={152} stroke={brand} strokeWidth={3} strokeLinecap="round" />

      {/* walls */}
      <rect x={150} y={152} width={260} height={148} fill={wall} stroke={line} strokeWidth={2} />
      {/* insulation hatch inside the roof */}
      <rect x={165} y={140} width={230} height={10} fill={brand} opacity={0.3} />
      {/* window on the sunny (right) wall, shaded by eaves */}
      <rect x={344} y={196} width={46} height={62} fill={brand} opacity={0.18} stroke={brand} strokeWidth={1.5} />
      {/* eaves shade cast down the sunny wall */}
      <line x1={452} y1={152} x2={452} y2={214} stroke={heat} strokeWidth={2} strokeDasharray="5 5" opacity={0.6} />

      {/* cross-ventilation: in low-left, out high-right */}
      <line x1={92} y1={286} x2={150} y2={286} stroke={brand} strokeWidth={3} strokeLinecap="round" markerEnd="url(#airArrow)" />
      <line x1={395} y1={176} x2={452} y2={160} stroke={brand} strokeWidth={3} strokeLinecap="round" markerEnd="url(#airArrow)" />
      {/* airflow under the raised floor */}
      <line x1={180} y1={314} x2={380} y2={314} stroke={brand} strokeWidth={2} strokeDasharray="4 5" opacity={0.7} markerEnd="url(#airArrow)" />

      {/* labels */}
      <text x={282} y={120} textAnchor="middle" fontSize={13} fill={ink}>
        {T('หลังคาสะท้อนความร้อน + ฉนวน', 'Reflective roof + insulation')}
      </text>
      <text x={468} y={192} fontSize={12.5} fill={heat}>
        {T('ชายคาบังแดด', 'Eaves shade')}
      </text>
      <text x={60} y={276} fontSize={12.5} fill={brand}>
        {T('ลมเข้า', 'Air in')}
      </text>
      <text x={470} y={150} fontSize={12.5} fill={brand}>
        {T('ลมร้อนออก', 'Hot air out')}
      </text>
      <text x={160} y={235} fontSize={12.5} fill={sub}>
        {T('ผนัง + ฉนวน', 'Wall + insulation')}
      </text>
      <text x={160} y={252} fontSize={12.5} fill={sub}>
        {T('สีอ่อนสะท้อนแสง', 'light colour reflects')}
      </text>
      <text x={200} y={328} fontSize={12.5} fill={brand}>
        {T('ยกพื้นให้ลมผ่าน', 'Raised floor — air passes under')}
      </text>
    </DiagramFrame>
  )
}

/**
 * The factors that make a knock-down house last: a steel frame, a sound
 * foundation, a well-sealed roof, moisture-resistant walls — and regular
 * maintenance, drawn as the cycle it is.
 */
function LifespanFactorsDiagram() {
  const theme = useTheme()
  const lang = useLang()
  const ink = theme.palette.text.primary
  const sub = theme.palette.text.secondary
  const brand = theme.palette.primary.main
  const accent = theme.palette.secondary.main
  const wall = theme.palette.background.paper
  const line = theme.palette.divider

  const T = (th: string, en: string) => (lang === 'en' ? en : th)

  // Callout: a dot on the house + a label to the side.
  const Callout = ({ x, y, tx, ty, anchor, label }: { x: number; y: number; tx: number; ty: number; anchor: 'start' | 'end'; label: string }) => (
    <g>
      <line x1={x} y1={y} x2={tx} y2={ty} stroke={line} strokeWidth={1.5} />
      <circle cx={x} cy={y} r={4} fill={brand} />
      <text x={tx + (anchor === 'start' ? 8 : -8)} y={ty + 4} textAnchor={anchor} fontSize={13} fill={ink}>
        {label}
      </text>
    </g>
  )

  return (
    <DiagramFrame
      viewBox="0 0 640 360"
      title={T('อะไรทำให้บ้านน็อคดาวน์อยู่ได้นาน', 'What makes a knock-down house last')}
      caption={T(
        'โครงเหล็กกันสนิม ฐานรากที่ดี หลังคากันรั่ว ผนังกันความชื้น และการบำรุงรักษาตามรอบ ช่วยยืดอายุบ้าน',
        'A rust-proof steel frame, a sound foundation, a sealed roof, moisture-resistant walls and regular upkeep all extend its life.',
      )}
    >
      {/* ground + foundation pad */}
      <line x1={60} y1={300} x2={430} y2={300} stroke={line} strokeWidth={2} />
      <rect x={150} y={290} width={190} height={12} fill={accent} opacity={0.3} stroke={accent} strokeWidth={1.5} />

      {/* steel frame posts + beam */}
      <rect x={158} y={150} width={10} height={140} fill={brand} opacity={0.75} />
      <rect x={322} y={150} width={10} height={140} fill={brand} opacity={0.75} />
      <rect x={158} y={150} width={174} height={10} fill={brand} opacity={0.75} />

      {/* walls */}
      <rect x={168} y={160} width={154} height={130} fill={wall} stroke={line} strokeWidth={2} />
      {/* moisture line near the base */}
      <line x1={168} y1={274} x2={322} y2={274} stroke={brand} strokeWidth={2} strokeDasharray="5 4" opacity={0.6} />

      {/* roof, sealed */}
      <polygon points="150,150 245,96 340,150" fill={brand} opacity={0.22} stroke={brand} strokeWidth={2} />

      {/* callouts to the right */}
      <Callout x={245} y={110} tx={470} ty={96} anchor="start" label={T('หลังคา + กันรั่วซึม', 'Roof + waterproofing')} />
      <Callout x={327} y={210} tx={470} ty={162} anchor="start" label={T('โครงเหล็กกันสนิม', 'Rust-proof steel frame')} />
      <Callout x={315} y={274} tx={470} ty={226} anchor="start" label={T('ผนังกันความชื้น', 'Moisture-resistant walls')} />
      <Callout x={300} y={296} tx={470} ty={292} anchor="start" label={T('ฐานรากมั่นคง', 'Sound foundation')} />

      {/* maintenance cycle */}
      <g transform="translate(118 334)">
        <path
          d="M -16 0 A 16 16 0 1 1 -11.3 11.3"
          fill="none"
          stroke={accent}
          strokeWidth={3}
          strokeLinecap="round"
          markerEnd="url(#cycleArrow)"
          transform="translate(16 -16)"
        />
      </g>
      <defs>
        <marker id="cycleArrow" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill={accent} />
        </marker>
      </defs>
      <text x={150} y={338} fontSize={13} fill={ink}>
        {T('บำรุงรักษาตามรอบ', 'Maintain on schedule')}
      </text>
      <text x={150} y={354} fontSize={11.5} fill={sub}>
        {T('ตรวจหลังคา ยาแนว ทาสีกันสนิม', 'check roof, sealant, rust-proof paint')}
      </text>
    </DiagramFrame>
  )
}

const DIAGRAMS: Record<string, React.FC> = {
  'budget-factors': BudgetFactorsDiagram,
  'heat-section': HeatSectionDiagram,
  'lifespan-factors': LifespanFactorsDiagram,
}

/** Renders the named diagram, or nothing when the key is unknown. */
export function ArticleDiagram({ name }: { name: string }) {
  const Component = DIAGRAMS[name]
  return Component ? <Component /> : null
}
