import type { DoorLeaf } from '../drawing/types'

/** The face of each door for its tile: simple, but each unmistakably its own material. */
export function DoorPicture({ leaf }: { leaf: DoorLeaf | 'frosted' }) {
  const look: Record<DoorLeaf | 'frosted', [body: string, line: string]> = {
    teak: ['#A4632F', '#6F3F1A'],
    oak: ['#D9B683', '#8A6A3F'],
    slats: ['#6A4128', '#2B1A10'],
    white: ['#F6F5F1', '#B9B6AE'],
    upvc: ['#FBFCFC', '#AEB6BA'],
    steel: ['#5A636B', '#363D43'],
    aluminium: ['#C3C7CA', '#80878C'],
    smoked: ['#1F2124', '#000000'],
    reeded: ['#A98954', '#7A6034'],
    frosted: ['#33363A', '#1D1F22'],
  }
  const [body, line] = look[leaf]
  const pane = (fill: string, inset = 2.5) => <rect x={9 + inset} y={2 + inset} width={22 - inset * 2} height={46 - inset * 2} fill={fill} />
  const panel = (x: number, y: number, w: number, h: number) => <rect key={`${x}${y}`} x={x} y={y} width={w} height={h} fill="none" stroke={line} strokeWidth={0.9} />
  const metal = leaf === 'slats' || leaf === 'smoked' ? '#C9CCCE' : '#4A4E52'
  return (
    <svg width={40} height={50} viewBox="0 0 40 50" aria-hidden>
      <rect x={9} y={2} width={22} height={46} fill={body} stroke={line} strokeWidth={1} />
      {leaf === 'teak' && [11.5, 20.8].flatMap((x) => [panel(x, 5, 7.7, 11), panel(x, 18.5, 7.7, 11), panel(x, 32, 7.7, 13)])}
      {leaf === 'white' && [panel(12, 5.5, 16, 23), panel(12, 32, 16, 12.5)]}
      {leaf === 'oak' && [13.5, 25, 36.5].map((y) => <line key={y} x1={9} x2={31} y1={y} y2={y} stroke={line} strokeWidth={0.8} />)}
      {leaf === 'slats' && [12, 15, 18, 21, 24, 27].map((x) => <line key={x} x1={x + 0.6} x2={x + 0.6} y1={2} y2={48} stroke={line} strokeWidth={1.1} />)}
      {leaf === 'upvc' && [panel(12, 5.5, 16, 24), ...[34, 36.4, 38.8, 41.2, 43.6].map((y) => <line key={y} x1={12} x2={28} y1={y} y2={y} stroke={line} strokeWidth={1} />)]}
      {leaf === 'steel' && (
        <>
          <rect x={23.5} y={8} width={3.4} height={23} fill="#C3D3CD" />
          {[9, 17, 25, 33, 41].map((y) => <line key={y} x1={11.5} x2={21} y1={y} y2={y} stroke={line} strokeWidth={1.1} />)}
        </>
      )}
      {leaf === 'aluminium' && (
        <>
          {pane('#CFE3E8')}
          <line x1={9} x2={31} y1={27} y2={27} stroke={body} strokeWidth={2.4} />
          <line x1={14} x2={21} y1={20} y2={9} stroke="#fff" strokeWidth={1.4} />
        </>
      )}
      {leaf === 'smoked' && (
        <>
          {pane('#454C52', 1.8)}
          <line x1={14} x2={21} y1={20} y2={8} stroke="#7C868D" strokeWidth={1.4} />
        </>
      )}
      {leaf === 'reeded' && (
        <>
          {pane('#DDE6E2', 1.8)}
          {[13, 15.4, 17.8, 20.2, 22.6, 25, 27.4].map((x) => <line key={x} x1={x} x2={x} y1={4} y2={46} stroke="#A9B8B2" strokeWidth={0.9} />)}
        </>
      )}
      {leaf === 'frosted' && pane('#C3D3CD', 1.8)}
      {leaf === 'smoked' || leaf === 'slats' || leaf === 'reeded' || leaf === 'frosted' ? (
        <line x1={28} x2={28} y1={17} y2={33} stroke={metal} strokeWidth={1.4} />
      ) : (
        <line x1={25.4} x2={29.4} y1={27} y2={27} stroke={metal} strokeWidth={1.5} />
      )}
    </svg>
  )
}
