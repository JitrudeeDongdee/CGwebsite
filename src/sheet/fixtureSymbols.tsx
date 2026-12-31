import type { FixtureKind } from '../drawing/types'
import { counterSink, cushionsAlong, firewoodStack, framesAlong, kitchenRun, lampsAlong, roundPair, seatsAlong, solarGrid, spread, stoneRun, stoolsAlong, tatamiMats, verandaPosts, porchRails } from '../drawing/fixtures'
import { stairPlan } from '../drawing/stairs'

/**
 * Plan symbols for furniture, drawn in the fixture's own metres:
 * x from -width/2 to +width/2, y from -depth/2 to +depth/2, with the piece's
 * BACK at -y — the same convention the 3D models use.
 *
 * One renderer, used by the drawing sheet and by the tool palette, so a piece
 * cannot look like one thing to place and another once placed. Before this
 * every fixture was a bare rectangle, and a plan full of furniture read as a
 * pile of boxes.
 */
export interface SymbolProps {
  kind: FixtureKind
  width: number
  depth: number
  ink: string
  /** Line weight in the units being drawn in; the sheet overrides the effect. */
  stroke?: number
  /** The sheet keeps pen weight constant on zoom; the palette does not. */
  nonScaling?: boolean
}

export function FixtureSymbol({ kind, width, depth, ink, stroke = 1, nonScaling }: SymbolProps) {
  const w = width
  const d = depth
  const x = -w / 2
  const y = -d / 2
  const line = {
    fill: 'none',
    stroke: ink,
    strokeWidth: stroke,
    ...(nonScaling ? { vectorEffect: 'non-scaling-stroke' as const } : {}),
  }
  const thin = { ...line, strokeWidth: stroke * 0.7, opacity: 0.75 }
  const body = { ...line }

  switch (kind) {
    case 'column':
      return <rect x={x} y={y} width={w} height={d} fill={ink} />

    case 'bedDouble':
    case 'bedSingle': {
      const pillow = d * 0.17
      const single = kind === 'bedSingle'
      return (
        <>
          <rect x={x} y={y} width={w} height={d} rx={d * 0.04} {...body} />
          {/* Pillows at the head, then the turned-down sheet. */}
          {single ? (
            <rect
              x={x + w * 0.15}
              y={y + d * 0.05}
              width={w * 0.7}
              height={pillow}
              rx={pillow * 0.4}
              {...thin}
            />
          ) : (
            [0, 1].map((i) => (
              <rect
                key={i}
                x={x + (i ? w * 0.52 : w * 0.06)}
                y={y + d * 0.05}
                width={w * 0.42}
                height={pillow}
                rx={pillow * 0.4}
                {...thin}
              />
            ))
          )}
          <line x1={x} y1={y + d * 0.42} x2={x + w} y2={y + d * 0.42} {...thin} />
        </>
      )
    }

    case 'sofa':
    case 'sofaL': {
      const back = d * 0.22
      const arm = w * 0.08
      return (
        <>
          <rect x={x} y={y} width={w} height={d} rx={back * 0.5} {...body} />
          <line x1={x} y1={y + back} x2={x + w} y2={y + back} {...thin} />
          <line x1={x + arm} y1={y + back} x2={x + arm} y2={y + d} {...thin} />
          <line x1={x + w - arm} y1={y + back} x2={x + w - arm} y2={y + d} {...thin} />
          {kind === 'sofaL' && (
            // The return runs down the left, as the 3D model builds it.
            <line x1={x + w * 0.36} y1={y + back} x2={x + w * 0.36} y2={y + d} {...thin} />
          )}
        </>
      )
    }

    case 'table':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} rx={Math.min(w, d) * 0.06} {...body} />
          <rect
            x={x + w * 0.08}
            y={y + d * 0.12}
            width={w * 0.84}
            height={d * 0.76}
            {...thin}
          />
        </>
      )

    case 'coffeeTable':
      return <rect x={x} y={y} width={w} height={d} rx={Math.min(w, d) * 0.12} {...body} />

    case 'chair':
      return (
        <>
          <rect x={x} y={y + d * 0.18} width={w} height={d * 0.82} rx={w * 0.12} {...body} />
          <line x1={x} y1={y + d * 0.18} x2={x + w} y2={y + d * 0.18} {...line} />
        </>
      )

    case 'diningRound': {
      const r = Math.min(w, d) * 0.3
      const seat = Math.min(w, d) * 0.15
      return (
        <>
          <circle cx={0} cy={0} r={r} {...body} />
          {[
            [0, -1],
            [0, 1],
            [-1, 0],
            [1, 0],
          ].map(([sx, sy], i) => (
            <rect
              key={i}
              x={sx * (r + seat) - seat}
              y={sy * (r + seat) - seat}
              width={seat * 2}
              height={seat * 2}
              rx={seat * 0.5}
              {...thin}
            />
          ))}
        </>
      )
    }

    case 'kitchen': {
      const run = kitchenRun(w)
      const hob = Math.min(run.oven, d) * 0.2
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          <line x1={x} y1={y + d * 0.78} x2={x + w} y2={y + d * 0.78} {...thin} />
          {/* Four burners and a sink, the way a kitchen run is drawn. */}
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sy], i) => (
            <circle
              key={i}
              cx={run.hob + sx * hob}
              cy={y + d * 0.42 + sy * hob}
              r={hob * 0.75}
              {...thin}
            />
          ))}
          <rect
            x={run.sink.x - run.sink.w / 2}
            y={y + d * 0.22}
            width={run.sink.w}
            height={d * 0.45}
            rx={d * 0.08}
            {...thin}
          />
        </>
      )
    }

    case 'fridge':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          <line x1={x} y1={y + d * 0.35} x2={x + w} y2={y + d * 0.35} {...thin} />
          <line
            x1={x + w * 0.82}
            y1={y + d * 0.45}
            x2={x + w * 0.82}
            y2={y + d * 0.85}
            {...thin}
          />
        </>
      )

    case 'wardrobe':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          {/* The crossed box is the standard closet symbol. */}
          <line x1={x} y1={y} x2={x + w} y2={y + d} {...thin} />
          <line x1={x + w} y1={y} x2={x} y2={y + d} {...thin} />
        </>
      )

    case 'closet':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          <line x1={x} y1={0} x2={x + w} y2={0} {...thin} />
          {spread(Math.max(3, Math.round(w / 0.16)), w * 0.94).map((at) => (
            <line key={at} x1={at} y1={y + d * 0.15} x2={at + 0.03} y2={y + d * 0.85} {...thin} />
          ))}
        </>
      )

    case 'shelf':
    case 'lowShelf':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          <line x1={x} y1={y + d * 0.3} x2={x + w} y2={y + d * 0.3} {...thin} />
          <line x1={0} y1={y} x2={0} y2={y + d} {...thin} />
        </>
      )

    case 'armchair':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} rx={w * 0.14} {...body} />
          <rect x={x + w * 0.17} y={y + d * 0.22} width={w * 0.66} height={d * 0.74} rx={w * 0.08} {...thin} />
        </>
      )

    case 'desk': {
      const top = Math.min(0.55, d * 0.6)
      return (
        <>
          <rect x={x} y={y} width={w} height={top} {...body} />
          <rect x={-0.18} y={y + top * 0.3} width={0.36} height={0.24} {...thin} />
          <rect x={-0.22} y={y + d - 0.46} width={0.44} height={0.44} rx={0.1} {...thin} />
        </>
      )
    }

    case 'counter':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          <rect x={-counterSink(w) / 2} y={y + d * 0.25} width={counterSink(w)} height={d * 0.55} rx={0.04} {...thin} />
        </>
      )

    case 'vanityScreen':
      return (
        <>
          <rect x={x} y={y} width={w} height={0.09} {...body} />
          <rect x={x} y={y + 0.09} width={w} height={d - 0.09} {...body} />
          {[-1, 1].map((side) => (
            <g key={side}>
              <ellipse cx={(side * w) / 4} cy={d * 0.12} rx={Math.min(0.24, w * 0.17)} ry={d * 0.24} {...thin} />
              <line x1={(side * w) / 4} y1={y + 0.13} x2={(side * w) / 4} y2={d * 0.04} {...thin} />
            </g>
          ))}
        </>
      )

    case 'showerOpen':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...thin} />
          <line x1={0} y1={y} x2={0} y2={y + d * 0.32} {...thin} />
          <circle cx={0} cy={y + d * 0.32} r={0.12} {...body} />
          <circle cx={0} cy={y + d * 0.32} r={0.04} {...thin} />
        </>
      )

    case 'vanity':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          <ellipse cx={0} cy={d * 0.06} rx={Math.min(0.25, w * 0.3)} ry={d * 0.3} {...thin} />
        </>
      )

    case 'bathtub':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} rx={0.05} {...body} />
          <rect x={x + 0.08} y={y + 0.08} width={w - 0.16} height={d - 0.16} rx={(d - 0.16) * 0.45} {...thin} />
          <circle cx={x + w - 0.26} cy={0} r={0.035} {...thin} />
        </>
      )

    case 'nightstand':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} rx={Math.min(w, d) * 0.1} {...body} />
          <circle cx={0} cy={d * 0.22} r={Math.min(w, d) * 0.07} {...thin} />
        </>
      )

    case 'toilet': {
      const cistern = d * 0.26
      return (
        <>
          <rect x={x} y={y} width={w} height={cistern} rx={cistern * 0.25} {...body} />
          <ellipse
            cx={0}
            cy={y + cistern + (d - cistern) * 0.5}
            rx={w * 0.38}
            ry={(d - cistern) * 0.45}
            {...body}
          />
        </>
      )
    }

    case 'sink':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} rx={Math.min(w, d) * 0.12} {...body} />
          <ellipse cx={0} cy={d * 0.06} rx={w * 0.32} ry={d * 0.3} {...thin} />
          <circle cx={0} cy={y + d * 0.14} r={Math.min(w, d) * 0.05} {...thin} />
        </>
      )

    case 'shower':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          {/* The screen sweeps from the open corner, as a shower tray is drawn. */}
          <path d={`M ${x + w} ${y} A ${w} ${d} 0 0 0 ${x} ${y + d}`} {...thin} />
          <circle cx={x + w * 0.22} cy={y + d * 0.22} r={Math.min(w, d) * 0.06} {...thin} />
        </>
      )

    case 'tv':
      return (
        <>
          {/* The stand is the footprint; the screen is the heavy line across
              the back, which is how a plan shows a wall-facing television. */}
          <rect x={x} y={y} width={w} height={d} {...body} />
          <line x1={x + w * 0.04} y1={y + d * 0.2} x2={x + w * 0.96} y2={y + d * 0.2} {...body} />
          <line x1={0} y1={y + d * 0.2} x2={0} y2={y + d * 0.45} {...thin} />
          <line
            x1={x + w * 0.25}
            y1={y + d * 0.72}
            x2={x + w * 0.75}
            y2={y + d * 0.72}
            {...thin}
          />
        </>
      )

    case 'campChair':
      return (
        <>
          {/* A folding chair: seat, sling back at -y, and the crossed legs. */}
          <rect x={x + w * 0.1} y={y + d * 0.28} width={w * 0.8} height={d * 0.62} rx={w * 0.08} {...body} />
          <path d={`M ${x + w * 0.1} ${y + d * 0.3} Q ${0} ${y + d * 0.02} ${x + w * 0.9} ${y + d * 0.3}`} {...body} />
          <line x1={x + w * 0.14} y1={y + d * 0.34} x2={x + w * 0.86} y2={y + d * 0.86} {...thin} />
          <line x1={x + w * 0.86} y1={y + d * 0.34} x2={x + w * 0.14} y2={y + d * 0.86} {...thin} />
        </>
      )

    case 'firePit':
      return (
        <>
          <circle cx={0} cy={0} r={Math.min(w, d) / 2} {...body} />
          <circle cx={0} cy={0} r={Math.min(w, d) * 0.3} {...thin} />
          {/* Flame, so it is not just two circles. */}
          <path
            d={`M 0 ${-d * 0.16} Q ${w * 0.1} ${-d * 0.02} 0 ${d * 0.14} Q ${-w * 0.1} ${-d * 0.02} 0 ${-d * 0.16}`}
            {...thin}
          />
        </>
      )

    case 'stairStraight':
    case 'stairL':
    case 'stairU': {
      const { treads, path } = stairPlan(kind, w, d)
      const end = path[path.length - 1]
      const before = path[path.length - 2]
      // The arrow always points up the stairs.
      const angle = (Math.atan2(end.y - before.y, end.x - before.x) * 180) / Math.PI
      return (
        <>
          {treads.map((t) => (
            <rect
              key={t.step}
              x={t.x - t.width / 2}
              y={t.y - t.depth / 2}
              width={t.width}
              height={t.depth}
              {...body}
            />
          ))}
          <polyline points={path.map((p) => `${p.x},${p.y}`).join(' ')} {...line} />
          <path
            d="M -0.22 -0.12 L 0 0 L -0.22 0.12"
            transform={`translate(${end.x} ${end.y}) rotate(${angle})`}
            {...line}
          />
          <circle cx={path[0].x} cy={path[0].y} r={0.06} {...line} fill={ink} />
        </>
      )
    }

    case 'canopy':
    case 'chimney':
    case 'skylight':
      // Overhead, so dashed; the cross is glass.
      return (
        <>
          <rect x={x} y={y} width={w} height={d} fill="none" stroke={ink} strokeWidth={line.strokeWidth} vectorEffect={line.vectorEffect} strokeDasharray="6 4" />
          {kind === 'chimney' && <circle cx={0} cy={0} r={Math.min(w, d) * 0.28} {...thin} />}
          {kind === 'skylight' && <path d={`M ${x} ${y} L ${x + w} ${y + d} M ${x + w} ${y} L ${x} ${y + d}`} {...thin} />}
        </>
      )

    case 'veranda':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          {Array.from({ length: Math.floor(d / 0.3) }, (_, i) => (
            <line key={i} x1={x} y1={y + (i + 1) * 0.3} x2={x + w} y2={y + (i + 1) * 0.3} {...thin} />
          ))}
          {spread(verandaPosts(w), w - 0.12 + (w - 0.12) / (verandaPosts(w) - 1)).map((at) => (
            <rect key={at} x={at - 0.06} y={y + d - 0.16} width={0.12} height={0.12} fill={ink} />
          ))}
        </>
      )

    case 'porch':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          {porchRails(w).map(([at, long]) => (
            <rect key={at} x={at - long / 2} y={y + d - 0.12} width={long} height={0.05} {...thin} />
          ))}
          {[-1, 1].map((side) => (
            <rect key={`end${side}`} x={side * (w / 2 - 0.05) - 0.025} y={y} width={0.05} height={d - 0.15} {...thin} />
          ))}
          {[-1, 1].map((side) => (
            <rect key={side} x={side * (w / 2 - 0.05) - 0.05} y={y + d - 0.15} width={0.1} height={0.1} fill={ink} />
          ))}
        </>
      )

    case 'balcony':
    case 'balconyWood':
    case 'balconyRail':
    case 'balconyFrame': {
      // The guard is the double line round the three open sides.
      const e = kind === 'balconyFrame' ? 0.25 : 0.08
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          <path
            d={`M ${x + e} ${y} L ${x + e} ${y + d - 0.1} L ${x + w - e} ${y + d - 0.1} L ${x + w - e} ${y}`}
            {...thin}
          />
        </>
      )
    }

    case 'pool':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          <rect x={x + 0.4} y={y + 0.4} width={w - 0.8} height={d - 0.8} fill="#3FA7C4" fillOpacity={0.28} stroke={ink} strokeWidth={line.strokeWidth} vectorEffect={line.vectorEffect} />
          {/* Steps down at the end, and a ripple or two. */}
          {[0.3, 0.6, 0.9].map((s) => (
            <line key={s} x1={x + 0.4 + s} y1={y + 0.4} x2={x + 0.4 + s} y2={y + d - 0.4} {...thin} />
          ))}
          {[-0.18, 0.14].map((t) => (
            <path key={t} d={`M ${w * 0.02} ${d * t} q ${w * 0.05} ${-d * 0.05} ${w * 0.1} 0 t ${w * 0.1} 0`} {...thin} />
          ))}
        </>
      )

    case 'patio':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          {Array.from({ length: Math.ceil(w / 0.8) - 1 }, (_, i) => (
            <line key={`x${i}`} x1={x + (i + 1) * 0.8} y1={y} x2={x + (i + 1) * 0.8} y2={y + d} {...thin} opacity={0.3} />
          ))}
          {Array.from({ length: Math.ceil(d / 0.8) - 1 }, (_, i) => (
            <line key={`y${i}`} x1={x} y1={y + (i + 1) * 0.8} x2={x + w} y2={y + (i + 1) * 0.8} {...thin} opacity={0.3} />
          ))}
        </>
      )

    case 'deck': {
      const boards = Math.max(2, Math.round(d / 0.2))
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          {Array.from({ length: boards - 1 }, (_, i) => (
            <line key={i} x1={x} y1={y + (d * (i + 1)) / boards} x2={x + w} y2={y + (d * (i + 1)) / boards} {...thin} opacity={0.3} />
          ))}
        </>
      )
    }

    case 'steppingStones': {
      const { count, pitch, slab } = stoneRun(d)
      return (
        <>
          {Array.from({ length: count }, (_, i) => (
            <rect key={i} x={x} y={y + i * pitch + (pitch - slab) / 2} width={w} height={slab} {...body} />
          ))}
        </>
      )
    }

    case 'hedge':
    case 'planterBed': {
      const each = Math.max(0.3, Math.min(d, 0.9))
      const count = Math.max(1, Math.round(w / each))
      return (
        <>
          <rect x={x} y={y} width={w} height={d} rx={d * 0.2} {...body} />
          {Array.from({ length: count }, (_, i) => (
            <circle key={i} cx={x + (w * (i + 0.5)) / count} cy={0} r={Math.min(d * 0.38, (w / count) * 0.42)} {...thin} />
          ))}
        </>
      )
    }

    case 'shrub':
    case 'tree':
    case 'palm':
    case 'flowerClump':
    case 'grassClump':
    case 'plantPot': {
      const r = Math.min(w, d) / 2
      const rays = kind === 'grassClump' || kind === 'palm' ? 14 : 8
      return (
        <>
          <circle cx={0} cy={0} r={r} {...body} />
          {Array.from({ length: rays }, (_, i) => {
            const a = (i / rays) * Math.PI * 2
            return (
              <line key={i} x1={Math.cos(a) * r * 0.15} y1={Math.sin(a) * r * 0.15} x2={Math.cos(a) * r * 0.8} y2={Math.sin(a) * r * 0.8} {...thin} />
            )
          })}
        </>
      )
    }

    case 'gardenLight':
    case 'floorLamp': {
      const r = Math.min(w, d) / 2
      return (
        <>
          <circle cx={0} cy={0} r={r} {...body} />
          <line x1={-r} y1={0} x2={r} y2={0} {...thin} />
          <line x1={0} y1={-r} x2={0} y2={r} {...thin} />
        </>
      )
    }

    case 'fencePanel':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          {[-0.5, 0, 0.5].map((t) => (
            <rect key={t} x={t * (w - d) - d / 2} y={y} width={d} height={d} {...body} fill={ink} />
          ))}
        </>
      )

    case 'lounger':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} rx={w * 0.1} {...body} />
          <line x1={x} y1={y + d * 0.36} x2={x + w} y2={y + d * 0.36} {...line} />
          <rect x={x + w * 0.18} y={y + d * 0.05} width={w * 0.64} height={d * 0.12} rx={w * 0.08} {...thin} />
        </>
      )

    case 'outdoorSofa':
    case 'outdoorChair': {
      const seats = Math.max(1, Math.round(w / 0.75))
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          <line x1={x} y1={y + d * 0.24} x2={x + w} y2={y + d * 0.24} {...thin} />
          {Array.from({ length: seats - 1 }, (_, i) => (
            <line key={i} x1={x + (w * (i + 1)) / seats} y1={y + d * 0.24} x2={x + (w * (i + 1)) / seats} y2={y + d} {...thin} />
          ))}
        </>
      )
    }

    case 'outdoorTable':
      return <rect x={x} y={y} width={w} height={d} {...body} />

    case 'diningSet':
    case 'outdoorDining': {
      const top = { w: w * 0.86, d: d * 0.5 }
      return (
        <>
          <rect x={-top.w / 2} y={-top.d / 2} width={top.w} height={top.d} rx={0.04} {...body} />
          {[-1, 1].map((side) =>
            spread(seatsAlong(w), top.w * 0.96).map((at) => (
              <rect
                key={`${side}${at}`}
                x={at - 0.22}
                y={side < 0 ? y : y + d - 0.42}
                width={0.44}
                height={0.42}
                rx={0.08}
                {...thin}
              />
            )),
          )}
        </>
      )
    }

    case 'island': {
      const top = d * 0.65
      return (
        <>
          <rect x={x} y={y} width={w} height={top} {...body} />
          <rect x={x + w * 0.1} y={y + top * 0.25} width={w * 0.2} height={top * 0.5} rx={0.05} {...thin} />
          {spread(stoolsAlong(w), w * 0.94).map((at) => (
            <circle key={at} cx={at} cy={y + d - 0.2} r={0.19} {...thin} />
          ))}
        </>
      )
    }

    case 'bbq':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          {[0.3, 0.4, 0.5, 0.6, 0.7].map((t) => (
            <line key={t} x1={x + w * t} y1={y + d * 0.15} x2={x + w * t} y2={y + d * 0.85} {...thin} />
          ))}
        </>
      )

    case 'solar': {
      const { across, down } = solarGrid(w, d)
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          {Array.from({ length: across - 1 }, (_, i) => (
            <line key={`x${i}`} x1={x + (w * (i + 1)) / across} y1={y} x2={x + (w * (i + 1)) / across} y2={y + d} {...thin} />
          ))}
          {Array.from({ length: down * 3 - 1 }, (_, i) => (
            <line key={`y${i}`} x1={x} y1={y + (d * (i + 1)) / (down * 3)} x2={x + w} y2={y + (d * (i + 1)) / (down * 3)} {...thin} opacity={0.4} />
          ))}
        </>
      )
    }

    case 'acUnit':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          <circle cx={-w * 0.12} cy={0} r={d * 0.36} {...thin} />
        </>
      )

    case 'rug':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...thin} />
          <rect x={x + 0.12} y={y + 0.12} width={w - 0.24} height={d - 0.24} {...thin} opacity={0.4} />
        </>
      )

    case 'tatami':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          {tatamiMats(w, d).map((mat) => (
            <rect key={`${mat.x} ${mat.y}`} x={mat.x - mat.w / 2} y={mat.y - mat.d / 2} width={mat.w} height={mat.d} {...thin} opacity={0.5} />
          ))}
        </>
      )

    case 'floorTable':
      return (
        <>
          {[-1, 1].map((side) =>
            spread(cushionsAlong(w), w * 0.645).map((at) => (
              <rect key={`${side}${at}`} x={at - 0.23} y={side < 0 ? y : y + d - 0.5} width={0.46} height={0.5} rx={0.08} {...thin} />
            )),
          )}
          <rect x={-w * 0.375} y={-d * 0.25} width={w * 0.75} height={d * 0.5} rx={0.05} {...body} />
        </>
      )

    case 'shoeCabinet':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          <line x1={x} y1={y + d * 0.82} x2={x + w} y2={y + d * 0.82} {...thin} />
          {/* A pair of shoes, toes to the wall. */}
          {[-1, 1].map((side) => (
            <ellipse key={side} cx={side * 0.06} cy={-d * 0.08} rx={0.042} ry={d * 0.3} {...thin} />
          ))}
        </>
      )

    case 'washer':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} rx={0.03} {...body} />
          <circle cx={0} cy={d * 0.04} r={Math.min(w, d) * 0.34} {...thin} />
          <line x1={x} y1={y + d * 0.88} x2={x + w} y2={y + d * 0.88} {...thin} />
        </>
      )

    case 'deckBench': {
      const boards = Math.max(2, Math.round(d / 0.15))
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          <rect x={x} y={y} width={w} height={0.08} {...body} />
          {Array.from({ length: boards - 1 }, (_, i) => (
            <line key={i} x1={x} y1={y + (d * (i + 1)) / boards} x2={x + w} y2={y + (d * (i + 1)) / boards} {...thin} opacity={0.4} />
          ))}
        </>
      )
    }

    case 'woodStove': {
      const [sw, sd] = [w * 0.62, d * 0.52]
      const top = y + d * 0.16
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...thin} />
          <rect x={-sw / 2} y={top} width={sw} height={sd} {...body} />
          <circle cx={0} cy={top + sd * 0.38} r={0.075} {...body} />
          <line x1={-sw * 0.4} y1={top + sd * 0.88} x2={sw * 0.4} y2={top + sd * 0.88} {...thin} />
        </>
      )
    }

    case 'firewood': {
      // From above: the top row of logs, lying front to back.
      const row = firewoodStack(w).logs.filter(({ y: high }) => high < 0.06)
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          {row.map((log) => (
            <rect key={log.x} x={log.x - 0.042} y={y + 0.035} width={0.084} height={d - 0.07} rx={0.02} {...thin} />
          ))}
        </>
      )
    }

    case 'wallArt': {
      const count = framesAlong(w)
      const wide = Math.min(w / count - 0.05, 0.72)
      return (
        <>
          {spread(count, w).map((at) => (
            <rect key={at} x={at - wide / 2} y={y} width={wide} height={d * 0.5} {...body} />
          ))}
        </>
      )
    }

    case 'deckChair':
      return (
        <>
          <rect x={x} y={y + d * 0.2} width={w} height={d * 0.72} rx={w * 0.1} {...body} />
          <rect x={x + w * 0.04} y={y} width={w * 0.92} height={d * 0.26} rx={w * 0.08} {...body} />
          <line x1={x + w * 0.12} y1={y + d * 0.36} x2={x + w * 0.88} y2={y + d * 0.36} {...thin} />
        </>
      )

    case 'roundTables':
      return (
        <>
          {[...roundPair(w, d)].reverse().map((top) => (
            <circle key={top.r} cx={top.x} cy={top.y} r={top.r} {...body} />
          ))}
        </>
      )

    case 'sideTable': {
      const r = Math.min(w, d) / 2
      return (
        <>
          <circle cx={0} cy={0} r={r} {...body} />
          <circle cx={0} cy={0} r={r * 0.35} {...thin} />
        </>
      )
    }

    case 'litShelf': {
      const bays = Math.max(1, Math.round(w / 0.8))
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          {Array.from({ length: bays - 1 }, (_, i) => (
            <line key={i} x1={x + (w * (i + 1)) / bays} y1={y} x2={x + (w * (i + 1)) / bays} y2={y + d} {...thin} />
          ))}
          <line x1={x} y1={y + d * 0.25} x2={x + w} y2={y + d * 0.25} {...thin} opacity={0.4} />
        </>
      )
    }

    case 'mediaWall':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          {[-1, 1].map((side) => (
            <line key={side} x1={side * w * 0.26} y1={y} x2={side * w * 0.26} y2={y + d} {...thin} />
          ))}
          <rect x={-w * 0.2} y={y + d * 0.42} width={w * 0.4} height={d * 0.14} fill={ink} opacity={0.75} />
        </>
      )

    case 'closetIsland':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} {...body} />
          <rect x={x + 0.06} y={y + 0.06} width={w - 0.12} height={d - 0.12} {...thin} />
          <line x1={0} y1={y + 0.06} x2={0} y2={y + d - 0.06} {...thin} />
        </>
      )

    case 'bench':
      return (
        <>
          <rect x={x} y={y} width={w} height={d} rx={d * 0.2} {...body} />
          <line x1={0} y1={y} x2={0} y2={y + d} {...thin} />
        </>
      )

    case 'pendant':
      // Overhead, so dashed, as a plan shows whatever is above the cut.
      return (
        <>
          <line x1={x} y1={0} x2={x + w} y2={0} {...thin} strokeDasharray="4 3" />
          {spread(lampsAlong(w), w).map((at) => (
            <circle key={at} cx={at} cy={0} r={d * 0.45} {...body} strokeDasharray="4 3" />
          ))}
        </>
      )

    case 'dressingTable':
      return (
        <>
          <rect x={x} y={y} width={w} height={d * 0.52} {...body} />
          <line x1={-w * 0.27} y1={y + 0.07} x2={w * 0.27} y2={y + 0.07} {...line} />
          <circle cx={0} cy={y + d - 0.19} r={0.19} {...thin} />
        </>
      )

    case 'ovalTub':
      return (
        <>
          <ellipse cx={0} cy={d * 0.05} rx={w / 2} ry={d * 0.45} {...body} />
          <ellipse cx={0} cy={d * 0.05} rx={w / 2 - 0.07} ry={d * 0.45 - 0.07} {...thin} />
          <circle cx={w * 0.38} cy={y + 0.04} r={0.035} {...body} />
        </>
      )

    // Seen from above: haunches, chest, head with its ears, and the tail.
    case 'dogBrown':
    case 'dogBlack':
    case 'dogSpotted':
    case 'dogPlaying':
    case 'dogRunning': {
      // One running is drawn at its own size, on the loop it follows.
      if (kind === 'dogRunning') {
        return (
          <>
            <ellipse cx={0} cy={0} rx={w / 2 - 0.3} ry={d / 2 - 0.28} {...thin} strokeDasharray="4 4" />
            <g transform={`translate(0 ${d / 2 - 0.28}) rotate(-90)`}>
              <ellipse cx={0} cy={-0.08} rx={0.09} ry={0.24} {...body} />
              <ellipse cx={0} cy={0.24} rx={0.08} ry={0.1} {...body} />
              <path d="M 0 -0.32 q 0.03 -0.08 0.09 -0.1" {...thin} />
            </g>
          </>
        )
      }
      return (
        <>
          <path d={`M 0 ${y + d * 0.2} q ${w * 0.05} ${-d * 0.1} ${w * 0.22} ${-d * 0.17}`} {...thin} />
          <ellipse cx={0} cy={y + d * 0.4} rx={w * 0.38} ry={d * 0.24} {...body} />
          <ellipse cx={0} cy={y + d * 0.9} rx={w * 0.13} ry={d * 0.09} {...body} />
          {[-1, 1].map((side) => (
            <ellipse key={side} cx={side * w * 0.25} cy={y + d * 0.68} rx={w * 0.08} ry={d * 0.06} {...body} />
          ))}
          <ellipse cx={0} cy={y + d * 0.73} rx={w * 0.25} ry={d * 0.13} {...body} />
        </>
      )
    }

    case 'officeChair':
      return (
        <>
          <circle cx={0} cy={0} r={Math.min(w, d) / 2} {...thin} opacity={0.4} />
          <rect x={-w * 0.36} y={-d * 0.28} width={w * 0.72} height={d * 0.66} rx={w * 0.12} {...body} />
          <rect x={-w * 0.34} y={-d * 0.42} width={w * 0.68} height={d * 0.14} rx={d * 0.06} {...body} />
        </>
      )

    case 'floorVoid':
      return (
        <>
          {/* Dashed outline and a cross: the drafting convention for a void
              rather than an object, so nobody reads it as a table. */}
          <rect
            x={x}
            y={y}
            width={w}
            height={d}
            {...thin}
            strokeDasharray="6 4"
          />
          <line x1={x} y1={y} x2={x + w} y2={y + d} {...thin} />
          <line x1={x + w} y1={y} x2={x} y2={y + d} {...thin} />
        </>
      )

    default:
      return <rect x={x} y={y} width={w} height={d} {...body} />
  }
}
