import { createContext, useContext, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useTheme } from '@mui/material/styles'
import type { DrawFixture, DrawingState, Point } from '../drawing/types'
import { computeWallOutlines } from '../drawing/wallOutline'
import { placeOpenings } from '../drawing/openings'
import { findRooms, pointInPolygon, type Room } from '../drawing/rooms'
import { isStair, stairPlan } from '../drawing/stairs'
import { findFixtureAt, isGroundCover } from '../drawing/fixtures'
import { FixtureSymbol } from './fixtureSymbols'
import {
  dimensionChain,
  nodeDegrees,
  planGrid,
  drawnBounds,
  type SheetBounds,
} from './planSheetGeometry'

/**
 * The floor plan drawn as vector SVG, in the black-on-paper convention of an
 * architectural sheet — the same look as the reference PDF. This is a pure
 * renderer: it reads the shared `DrawingState` (plus derived rooms/exterior
 * set) and draws, holding no interaction state of its own, so the exact same
 * component backs both the on-screen editor and the PDF export.
 *
 * Coordinates are world metres throughout; the SVG `viewBox` is set in metres
 * so the drawing is genuinely to scale. Line *weights* use non-scaling strokes
 * (constant screen/print pixels) the way a real drawing keeps a fixed pen
 * weight regardless of zoom, while wall thicknesses — being real dimensions —
 * scale with the view.
 */

/**
 * Colours the sheet draws with. On screen these follow the app theme (so the
 * paper goes dark in dark mode); the PDF export overrides them with a fixed
 * black-on-white print palette.
 */
export interface SheetPalette {
  paper: string
  ink: string
  dim: string
  grid: string
  /** Selection and hover. The one colour on the sheet that is not drafting. */
  accent: string
}

/** Fixed black-on-white, for print/PDF where the sheet must read as paper. */
export const PRINT_SHEET_PALETTE: SheetPalette = {
  paper: '#ffffff',
  ink: '#111111',
  dim: '#444444',
  grid: '#c9c9c9',
  // Print has no hover and nothing is selected, but the field is required.
  accent: '#111111',
}

const PaletteContext = createContext<SheetPalette>(PRINT_SHEET_PALETTE)
const usePalette = () => useContext(PaletteContext)

/** Margin around the plan for dimension runs and grid bubbles, in metres. */
const MARGIN = 2.6
/** How far outside the plan the first dimension run sits. */
const DIM_OFFSET = 1.0
/** Grid bubbles sit beyond the dimension run. */
const BUBBLE_OFFSET = 1.9
const BUBBLE_RADIUS = 0.34
/** The storey's name stands above the grid bubbles. */
const TITLE_OFFSET = 2.6
const TITLE_SIZE = 0.6

function fmt(metres: number): string {
  return metres.toFixed(2)
}

function ptsToPath(points: Point[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
}

/**
 * The storey below, traced faintly under the one being drawn.
 *
 * Without it an upper floor is drawn on a blank sheet, and the outer walls —
 * which carry the load and so must sit on top of the ones below — have to be
 * lined up from memory. Only the wall bands are drawn: dimensions, labels and
 * furniture from another floor would read as part of this one.
 */
function Underlay({ state }: { state: DrawingState }) {
  const outlines = useMemo(() => computeWallOutlines(state, findRooms(state).exteriorWallIds), [state])
  const palette = usePalette()

  return (
    <g fill={palette.ink} fillOpacity={0.08} stroke={palette.dim} pointerEvents="none">
      {outlines.map((outline) => {
        const [c0, c1, c2, c3] = outline.corners
        return (
          <path
            key={outline.wallId}
            d={`M ${c0.x} ${c0.y} L ${c1.x} ${c1.y} L ${c2.x} ${c2.y} L ${c3.x} ${c3.y} Z`}
            strokeWidth={1}
            strokeDasharray="5 4"
            vectorEffect="non-scaling-stroke"
          />
        )
      })}
    </g>
  )
}

/** Hollow double-line walls with mitered corners and square free ends. */
function Walls({
  state,
  exteriorWallIds,
  hoverId,
}: {
  state: DrawingState
  exteriorWallIds: ReadonlySet<string>
  /** Under the cursor while a wall tool is armed — paint, or a door. */
  hoverId?: string | null
}) {
  const outlines = useMemo(
    () => computeWallOutlines(state, exteriorWallIds),
    [state, exteriorWallIds],
  )
  const degrees = useMemo(() => nodeDegrees(state), [state])
  const palette = usePalette()

  return (
    // vector-effect is not inherited, so it must sit on each drawn <path>;
    // otherwise strokeWidth is read in user units (metres) and the walls
    // balloon into a solid fill.
    <g fill="none" stroke={palette.ink}>
      {outlines.map((outline) => {
        const wall = state.walls.find((w) => w.id === outline.wallId)
        const [c0, c1, c2, c3] = outline.corners
        // Long edges of the band (the two parallel wall faces). Corners are
        // already mitered, so adjacent walls' faces meet cleanly without caps.
        const edges = [
          `M ${c0.x} ${c0.y} L ${c1.x} ${c1.y}`,
          `M ${c3.x} ${c3.y} L ${c2.x} ${c2.y}`,
        ]
        // Cap only genuinely free ends; interior joints stay open so the poché
        // reads as continuous.
        if (wall && (degrees.get(wall.a) ?? 0) <= 1) edges.push(`M ${c3.x} ${c3.y} L ${c0.x} ${c0.y}`)
        if (wall && (degrees.get(wall.b) ?? 0) <= 1) edges.push(`M ${c1.x} ${c1.y} L ${c2.x} ${c2.y}`)
        const hovered = outline.wallId === hoverId
        return (
          <path
            key={outline.wallId}
            d={edges.join(' ')}
            // Thicker as well as coloured: on a dense plan a colour change
            // alone is easy to miss at the width a wall line is drawn.
            strokeWidth={hovered ? 2.2 : 1.4}
            stroke={hovered ? palette.accent : undefined}
            vectorEffect="non-scaling-stroke"
          />
        )
      })}
    </g>
  )
}

/** Doors (leaf + swing arc) and windows (glazing line), gaps punched white. */
function Openings({
  state,
  exteriorWallIds,
}: {
  state: DrawingState
  exteriorWallIds: ReadonlySet<string>
}) {
  const placed = useMemo(() => placeOpenings(state, exteriorWallIds), [state, exteriorWallIds])
  const palette = usePalette()

  return (
    <g>
      {placed.map((item) => {
        const { center, direction, opening, thickness } = item
        // The RESOLVED width: a wall-to-wall bay spans its wall, so the gap
        // drawn here has to match the one the 3D builder cuts.
        const width = item.width
        const half = width / 2
        const normal = { x: -direction.y, y: direction.x }
        const t = (thickness * 1.06) / 2

        // White quad punched through the wall so the opening reads as a gap.
        const gap: Point[] = [
          { x: center.x - direction.x * half - normal.x * t, y: center.y - direction.y * half - normal.y * t },
          { x: center.x + direction.x * half - normal.x * t, y: center.y + direction.y * half - normal.y * t },
          { x: center.x + direction.x * half + normal.x * t, y: center.y + direction.y * half + normal.y * t },
          { x: center.x - direction.x * half + normal.x * t, y: center.y - direction.y * half + normal.y * t },
        ]

        // Jambs: short ticks across the wall at each side of the gap.
        const jambs = [-1, 1].map((s) => {
          const cx = center.x + direction.x * half * s
          const cy = center.y + direction.y * half * s
          return `M ${cx - normal.x * t} ${cy - normal.y * t} L ${cx + normal.x * t} ${cy + normal.y * t}`
        })

        const from = { x: center.x - direction.x * half, y: center.y - direction.y * half }
        const to = { x: center.x + direction.x * half, y: center.y + direction.y * half }

        let symbol: string
        if (opening.open) {
          // A punched hole has no symbol at all — the gap and its jambs ARE
          // the drawing. Anything else would read as glazing or a leaf.
          symbol = ''
        } else if (opening.sliding) {
          // Two panels drawn offset across the wall, overlapping at the
          // centre: the convention for a slider, and what tells it apart
          // from a pair of windows at a glance.
          const off = (thickness * 0.3)
          const mid = { x: center.x, y: center.y }
          symbol =
            `M ${from.x - normal.x * off} ${from.y - normal.y * off} ` +
            `L ${mid.x + direction.x * half * 0.12 - normal.x * off} ${mid.y + direction.y * half * 0.12 - normal.y * off} ` +
            `M ${to.x + normal.x * off} ${to.y + normal.y * off} ` +
            `L ${mid.x - direction.x * half * 0.12 + normal.x * off} ${mid.y - direction.y * half * 0.12 + normal.y * off}`
        } else if (opening.garage) {
          // The panel across the hole, and dashes where it lifts to inside.
          const s = thickness * 0.2
          symbol = [-s, s]
            .map(
              (o) =>
                `M ${from.x + normal.x * o} ${from.y + normal.y * o} L ${to.x + normal.x * o} ${to.y + normal.y * o}`,
            )
            .join(' ')
        } else if (opening.double) {
          symbol = ([[from, 1], [to, -1]] as const)
            .map(([hinge, way]) => {
              const end = { x: hinge.x + normal.x * half, y: hinge.y + normal.y * half }
              return `M ${hinge.x} ${hinge.y} L ${end.x} ${end.y} M ${center.x} ${center.y} A ${half} ${half} 0 0 ${way > 0 ? 0 : 1} ${end.x} ${end.y}`
            })
            .join(' ')
        } else if (opening.kind === 'door') {
          // The glazed leaf hangs on the other jamb, as in 3D.
          const [hinge, along] = opening.glazed ? [to, -1] : [from, 1]
          const leafEnd = { x: hinge.x + normal.x * width, y: hinge.y + normal.y * width }
          const arcStart = { x: hinge.x + direction.x * width * along, y: hinge.y + direction.y * width * along }
          symbol =
            `M ${hinge.x} ${hinge.y} L ${leafEnd.x} ${leafEnd.y} ` +
            `M ${arcStart.x} ${arcStart.y} A ${width} ${width} 0 0 ${along > 0 ? 0 : 1} ${leafEnd.x} ${leafEnd.y}`
        } else {
          symbol = `M ${from.x} ${from.y} L ${to.x} ${to.y}`
        }

        return (
          <g key={opening.id}>
            <path d={ptsToPath(gap) + ' Z'} fill={palette.paper} stroke="none" />
            <path
              d={jambs.join(' ') + ' ' + symbol}
              fill="none"
              stroke={palette.ink}
              strokeWidth={1.2}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        )
      })}
    </g>
  )
}

/** Four corner marks round a piece: it is this one, without boxing it in. */
function Brackets({ width, depth, color }: { width: number; depth: number; color: string }) {
  const x = width / 2 + 0.08
  const y = depth / 2 + 0.08
  const arm = Math.min(0.24, Math.min(width, depth) * 0.35)
  return (
    <path
      d={[
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]
        .map(([sx, sy]) => `M${sx * (x - arm)} ${sy * y}H${sx * x}V${sy * (y - arm)}`)
        .join('')}
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
      pointerEvents="none"
    />
  )
}

/** Columns (solid) and furniture (outline), in each fixture's rotated frame. */
function Fixtures({
  state,
  selectedId,
  hoverId,
}: {
  state: DrawingState
  selectedId?: string | null
  /** Under the cursor right now — says "this is clickable" before you click. */
  hoverId?: string | null
}) {
  const palette = usePalette()
  return (
    <g>
      {[...state.fixtures].sort((a, b) => Number(isGroundCover(b.kind)) - Number(isGroundCover(a.kind))).map((fixture) => {
        const deg = (fixture.rotation * 180) / Math.PI
        const selected = fixture.id === selectedId
        const hovered = !selected && fixture.id === hoverId
        return (
          <g key={fixture.id} transform={`translate(${fixture.x} ${fixture.y}) rotate(${deg})`}>
            {/* A box round the selected piece, drawn behind its symbol: the
                Delete key needs you to be sure what it is about to remove. */}
            {selected && (
              <rect
                x={-fixture.width / 2 - 0.08}
                y={-fixture.depth / 2 - 0.08}
                width={fixture.width + 0.16}
                height={fixture.depth + 0.16}
                fill={palette.accent}
                fillOpacity={0.14}
              />
            )}
            {(selected || hovered) && (
              <Brackets width={fixture.width} depth={fixture.depth} color={palette.accent} />
            )}
            <g opacity={fixture.kind === 'solar' ? 0.35 : undefined}>
            <FixtureSymbol
              kind={fixture.kind}
              width={fixture.width}
              depth={fixture.depth}
              ink={selected ? palette.accent : palette.ink}
              nonScaling
            />
            </g>
            <StairLabel fixture={fixture} textKey="stairs.up" ink={palette.ink} />
          </g>
        )
      })}
    </g>
  )
}

/** "Up" at the foot of a stair, or "down" at its head, always the right way up. */
function StairLabel({
  fixture,
  textKey,
  ink,
}: {
  fixture: DrawFixture
  textKey: 'stairs.up' | 'stairs.down'
  ink: string
}) {
  const { t } = useTranslation()
  const { paper } = usePalette()
  if (!isStair(fixture.kind)) return null
  const { path } = stairPlan(fixture.kind, fixture.width, fixture.depth)
  const [at, next] = textKey === 'stairs.up' ? path : [...path].reverse()
  const run = Math.hypot(next.x - at.x, next.y - at.y)
  const x = at.x + ((next.x - at.x) / run) * 0.6
  const y = at.y + ((next.y - at.y) / run) * 0.6
  return (
    <text
      transform={`translate(${x} ${y}) rotate(${(-fixture.rotation * 180) / Math.PI})`}
      y={0.1}
      fontSize={0.28}
      fontWeight={600}
      textAnchor="middle"
      fill={ink}
      stroke={paper}
      strokeWidth={0.12}
      paintOrder="stroke"
      pointerEvents="none"
    >
      {t(textKey)}
    </text>
  )
}

/** Stairs coming up from the storey below, seen through the opening they make. */
function StairsFromBelow({ below }: { below: DrawingState }) {
  const palette = usePalette()
  return (
    <g pointerEvents="none">
      {below.fixtures
        .filter((fixture) => isStair(fixture.kind))
        .map((fixture) => (
          <g
            key={fixture.id}
            transform={`translate(${fixture.x} ${fixture.y}) rotate(${(fixture.rotation * 180) / Math.PI})`}
          >
            <FixtureSymbol
              kind={fixture.kind}
              width={fixture.width}
              depth={fixture.depth}
              ink={palette.dim}
              nonScaling
            />
            <StairLabel fixture={fixture} textKey="stairs.down" ink={palette.dim} />
          </g>
        ))}
    </g>
  )
}

/** Room name + area stamped at each room's centroid. */
function RoomLabels({
  state,
  rooms,
  below,
}: {
  state: DrawingState
  rooms: Room[]
  below?: DrawingState
}) {
  const { t } = useTranslation()
  const palette = usePalette()
  const stairs = [...state.fixtures, ...(below?.fixtures ?? [])].filter((f) => isStair(f.kind))
  const displayName = (name: string) => (name.startsWith('rooms.') ? t(name) : name)

  return (
    <g textAnchor="middle" fill={palette.ink} style={{ fontFamily: 'inherit' }}>
      {rooms.map((room) => {
        const label = state.roomLabels.find((item) => pointInPolygon(item, room.polygon))
        // The middle of the room, unless the stairs are there or, in an L, another room.
        const taken = stairs.some((s) => findFixtureAt([s], room.centroid)) || !pointInPolygon(room.centroid, room.polygon)
        const at = label && taken ? label : room.centroid
        return (
          <g key={room.nodeIds.join('-')} transform={`translate(${at.x} ${at.y})`}>
            {label && (
              <text y={-0.08} fontSize={0.34} fontWeight={600}>
                {displayName(label.name)}
              </text>
            )}
            <text y={0.44} fontSize={0.28} fill={palette.dim}>
              {fmt(room.area)} {t('area.unit', 'm²')}
            </text>
          </g>
        )
      })}
    </g>
  )
}

/** One dimension run: the line, extension lines, 45° ticks and the numbers. */
function DimensionRun({
  coords,
  fixed,
  axis,
  side,
}: {
  /** Sorted grid coordinates along the run. */
  coords: number[]
  /** The perpendicular coordinate the run sits at. */
  fixed: number
  /** Which axis the run measures along. */
  axis: 'x' | 'y'
  /** +1 or -1: which way the ticks/text lean off the line. */
  side: number
}) {
  const palette = usePalette()
  if (coords.length < 2) return null
  const spans = dimensionChain(coords)

  // Map (along, perp) → world point for the current axis.
  const at = (along: number, perp: number): Point =>
    axis === 'x' ? { x: along, y: perp } : { x: perp, y: along }

  const tick = 0.16
  const lines: string[] = []
  const texts: { p: Point; value: string }[] = []

  const start = at(coords[0], fixed)
  const end = at(coords[coords.length - 1], fixed)
  lines.push(`M ${start.x} ${start.y} L ${end.x} ${end.y}`)

  for (const c of coords) {
    const on = at(c, fixed)
    const ext = at(c, fixed - side * DIM_OFFSET) // extension back toward the plan
    lines.push(`M ${ext.x} ${ext.y} L ${on.x} ${on.y}`)
    // 45° tick straddling the line.
    const d = axis === 'x' ? { x: 1, y: side } : { x: side, y: 1 }
    lines.push(
      `M ${on.x - d.x * tick} ${on.y - d.y * tick} L ${on.x + d.x * tick} ${on.y + d.y * tick}`,
    )
  }

  for (const span of spans) {
    const mid = (span.from + span.to) / 2
    texts.push({ p: at(mid, fixed - side * 0.28), value: fmt(span.length) })
  }

  return (
    <g stroke={palette.dim} fill="none">
      <path d={lines.join(' ')} strokeWidth={1} vectorEffect="non-scaling-stroke" />
      <g stroke="none" fill={palette.dim} textAnchor="middle">
        {texts.map((tx, i) => (
          <text
            key={i}
            x={tx.p.x}
            y={tx.p.y}
            fontSize={0.26}
            transform={axis === 'y' ? `rotate(-90 ${tx.p.x} ${tx.p.y})` : undefined}
            dominantBaseline="middle"
          >
            {tx.value}
          </text>
        ))}
      </g>
    </g>
  )
}

/** Structural grid lines with numbered/lettered bubbles. */
function Grid({ state, bounds }: { state: DrawingState; bounds: SheetBounds }) {
  const grid = useMemo(() => planGrid(state), [state])
  const palette = usePalette()
  const top = bounds.minY - BUBBLE_OFFSET
  const left = bounds.minX - BUBBLE_OFFSET

  return (
    <g>
      <g stroke={palette.grid} strokeWidth={0.8} strokeDasharray="6 4">
        {grid.verticals.map((v) => (
          <line key={`v${v.label}`} x1={v.at} y1={top} x2={v.at} y2={bounds.maxY} vectorEffect="non-scaling-stroke" />
        ))}
        {grid.horizontals.map((h) => (
          <line key={`h${h.label}`} x1={left} y1={h.at} x2={bounds.maxX} y2={h.at} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
      <g>
        {grid.verticals.map((v) => (
          <Bubble key={`vb${v.label}`} cx={v.at} cy={top} label={v.label} />
        ))}
        {grid.horizontals.map((h) => (
          <Bubble key={`hb${h.label}`} cx={left} cy={h.at} label={h.label} />
        ))}
      </g>
    </g>
  )
}

function Bubble({ cx, cy, label }: { cx: number; cy: number; label: string }) {
  const palette = usePalette()
  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r={BUBBLE_RADIUS}
        fill={palette.paper}
        stroke={palette.ink}
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      <text x={cx} y={cy} fontSize={0.32} textAnchor="middle" dominantBaseline="central" fill={palette.ink}>
        {label}
      </text>
    </g>
  )
}

/** A viewBox in world metres. */
export interface SheetView {
  minX: number
  minY: number
  width: number
  height: number
}

export interface PlanSheetProps {
  state: DrawingState
  rooms: Room[]
  exteriorWallIds: ReadonlySet<string>
  /** The storey below, traced faintly underneath so walls can be aligned. */
  underlay?: DrawingState | null
  /** The storey's name, written large above the plan. */
  title?: string
  /** An upper storey: drawn on a tinted sheet. */
  upper?: boolean
  /** The fixture the Delete key would remove. */
  selectedFixtureId?: string | null
  /** The fixture under the cursor. */
  hoverFixtureId?: string | null
  /** The wall under the cursor, when the tool acts on walls. */
  hoverWallId?: string | null
  /** Extra SVG (interaction overlays) drawn on top, in plan coordinates. */
  overlay?: React.ReactNode
  /** Ref to the underlying <svg>, for pointer→world mapping and PDF export. */
  svgRef?: React.Ref<SVGSVGElement>
  /**
   * Colour override. Defaults to the app theme (so the paper follows dark /
   * light mode on screen); the PDF export passes PRINT_SHEET_PALETTE.
   */
  palette?: SheetPalette
  /** Controlled viewBox (pan/zoom). Omit to auto-fit around the plan. */
  viewBox?: SheetView
  /** Extra props (pointer handlers, style) spread onto the <svg>. */
  svgProps?: React.SVGProps<SVGSVGElement>
  /** Preserve-aspect and sizing are the caller's; defaults fill the parent. */
  style?: React.CSSProperties
}

/** The auto-fit viewBox around the plan, or a small empty sheet at origin. */
export function fitView(bounds: SheetBounds | null, titled = false): SheetView {
  const top = titled ? TITLE_OFFSET + TITLE_SIZE * 1.6 : MARGIN
  return bounds
    ? {
        minX: bounds.minX - MARGIN,
        minY: bounds.minY - top,
        width: bounds.maxX - bounds.minX + MARGIN * 2,
        height: bounds.maxY - bounds.minY + top + MARGIN,
      }
    : { minX: -5, minY: -4, width: 10, height: 8 }
}

/** Maps the shared three.js scene colours onto the sheet's ink/paper roles. */
function useThemeSheetPalette(upper: boolean): SheetPalette {
  const { scene } = useTheme()
  const paper = upper ? scene.backgroundUpper : scene.background
  return useMemo(
    () => ({
      paper,
      ink: scene.wall,
      dim: scene.dimension,
      grid: scene.gridMajor,
      accent: scene.node,
    }),
    [paper, scene.wall, scene.dimension, scene.gridMajor, scene.node],
  )
}

/**
 * Renders a complete plan sheet. Returns an empty paper sheet when there's no
 * geometry yet, so the surface still shows and can be drawn on.
 */
export function PlanSheet({
  state,
  rooms,
  exteriorWallIds,
  underlay,
  title,
  upper = false,
  selectedFixtureId,
  hoverFixtureId,
  hoverWallId,
  overlay,
  svgRef,
  palette,
  viewBox,
  svgProps,
  style,
}: PlanSheetProps) {
  const themePalette = useThemeSheetPalette(upper)
  const active = palette ?? themePalette
  const bounds = useMemo(() => drawnBounds(state), [state])

  // Controlled viewBox (editor pan/zoom) wins; otherwise auto-fit the plan.
  const view = viewBox ?? fitView(bounds, Boolean(title))

  const xs = bounds ? planGrid(state).verticals.map((v) => v.at) : []
  const ys = bounds ? planGrid(state).horizontals.map((h) => h.at) : []

  return (
    <PaletteContext.Provider value={active}>
      <svg
        ref={svgRef}
        viewBox={`${view.minX} ${view.minY} ${view.width} ${view.height}`}
        preserveAspectRatio="xMidYMid meet"
        {...svgProps}
        style={{ width: '100%', height: '100%', background: active.paper, display: 'block', ...style, ...svgProps?.style }}
      >
        {underlay && <Underlay state={underlay} />}
        {title && bounds && (
          <text
            x={(bounds.minX + bounds.maxX) / 2}
            y={bounds.minY - TITLE_OFFSET}
            fontSize={TITLE_SIZE}
            fontWeight={700}
            textAnchor="middle"
            fill={active.ink}
            pointerEvents="none"
          >
            {title}
          </text>
        )}
        {bounds && (
          <>
            <Grid state={state} bounds={bounds} />
            <Walls state={state} exteriorWallIds={exteriorWallIds} hoverId={hoverWallId} />
            <Openings state={state} exteriorWallIds={exteriorWallIds} />
            {underlay && <StairsFromBelow below={underlay} />}
            <Fixtures state={state} selectedId={selectedFixtureId} hoverId={hoverFixtureId} />
            <RoomLabels state={state} rooms={rooms} below={underlay ?? undefined} />
            <DimensionRun coords={xs} fixed={bounds.minY - DIM_OFFSET} axis="x" side={-1} />
            <DimensionRun coords={ys} fixed={bounds.minX - DIM_OFFSET} axis="y" side={-1} />
          </>
        )}
        {overlay}
      </svg>
    </PaletteContext.Provider>
  )
}
