import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import { useTheme } from '@mui/material/styles'
import { isGroundCover } from '../drawing/fixtures'
import { pointInPolygon } from '../drawing/rooms'
import { ROOM_SETS, loosePieces, roomLayouts, type Placed, type RoomSet } from '../drawing/roomSets'
import type { DrawFixture, DrawingState, Point } from '../drawing/types'
import { FixtureSymbol } from '../sheet/fixtureSymbols'
import { DockSection } from './Swatch'
import { useRoomName } from './RoomPicker'
import type { HouseRoom } from './houseRooms'

const same = (a: Placed[], b: Placed[]) =>
  a.length === b.length &&
  a.every((one) => b.some((two) => one.kind === two.kind && Math.hypot(one.x - two.x, one.y - two.y) < 0.01))

/** The room as it would stand, seen from above. */
function RoomPlan({ polygon, stays, pieces }: { polygon: Point[]; stays: DrawFixture[]; pieces: Placed[] }) {
  const { palette } = useTheme()
  const xs = polygon.map((p) => p.x)
  const ys = polygon.map((p) => p.y)
  const [x, y] = [Math.min(...xs) - 0.15, Math.min(...ys) - 0.15]
  const [w, h] = [Math.max(...xs) + 0.15 - x, Math.max(...ys) + 0.15 - y]
  const pen = Math.max(w, h) / 110
  const draw = (list: Placed[], ink: string) =>
    [...list]
      .sort((a, b) => Number(isGroundCover(b.kind)) - Number(isGroundCover(a.kind)))
      .map((one, i) => (
        <g key={i} transform={`translate(${one.x} ${one.y}) rotate(${(one.rotation * 180) / Math.PI})`}>
          <FixtureSymbol kind={one.kind} width={one.width} depth={one.depth} ink={ink} stroke={pen} />
        </g>
      ))
  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} width="100%" height="100%" aria-hidden>
      <polygon
        points={polygon.map((p) => `${p.x},${p.y}`).join(' ')}
        fill={palette.background.paper}
        stroke={palette.text.secondary}
        strokeWidth={pen * 2.4}
        strokeLinejoin="round"
      />
      {draw(stays, palette.text.disabled)}
      {draw(pieces, palette.text.primary)}
    </svg>
  )
}

/**
 * Turns the room being looked into something else at one press. Each tile is
 * the room itself as it would be laid out; pressing the one in use tries it
 * another way round.
 */
export function RoomSets({
  room,
  state,
  below,
  headroom,
  headroomKey,
  onPick,
  onUndo,
}: {
  room: HouseRoom
  state: DrawingState
  below?: DrawingState
  headroom?: (p: Point) => number
  /** Changes when `headroom` would answer differently. */
  headroomKey: string
  /** A null set empties the room. */
  onPick: (set: RoomSet | null, pieces: Placed[]) => void
  onUndo?: () => void
}) {
  const { t } = useTranslation()
  const nameOf = useRoomName()
  const { polygon } = room.room
  const loose = useMemo(() => loosePieces(state, polygon), [state, polygon])
  const stays = useMemo(() => {
    const out = new Set(loose.map((one) => one.id))
    return state.fixtures.filter((one) => !out.has(one.id) && pointInPolygon(one, polygon) && !['solar', 'acUnit', 'skylight'].includes(one.kind))
  }, [state, loose, polygon])

  // What is loose in the room makes no difference, so choosing a set does not work them all out again.
  const shape = JSON.stringify([
    polygon,
    state.walls.map(({ id, a, b, thickness }) => [id, a, b, thickness]),
    state.openings,
    stays,
    loose.some((one) => one.kind === 'shoeCabinet'),
    below?.fixtures.filter((one) => one.kind.startsWith('stair')),
    headroomKey,
  ])
  const input = useRef({ state, room, below, headroom })
  useEffect(() => {
    input.current = { state, room, below, headroom }
  })
  const [found, setFound] = useState<{ shape: string; sets: Partial<Record<RoomSet, Placed[][]>> }>({ shape: '', sets: {} })
  useEffect(() => {
    // One set at a time with a breath between, so a large room does not hold up the view.
    let timer = 0
    const next = (i: number) => {
      const set = ROOM_SETS[i]
      if (!set) return
      timer = window.setTimeout(() => {
        const { state: now, room: at, below: under, headroom: high } = input.current
        const layouts = roomLayouts(set, now, at.room, under, high)
        setFound((old) => ({ shape, sets: { ...(old.shape === shape ? old.sets : {}), [set]: layouts } }))
        next(i + 1)
      }, 30)
    }
    next(0)
    return () => window.clearTimeout(timer)
  }, [shape])
  const sets = found.shape === shape ? found.sets : {}

  const current = ROOM_SETS.map((set) => ({ set, way: (sets[set] ?? []).findIndex((one) => same(one, loose)) })).find(
    ({ way }) => way >= 0,
  )
  const ways = current ? sets[current.set]! : []
  const another = current && ways.length > 1 ? () => onPick(current.set, ways[(current.way + 1) % ways.length]) : undefined

  return (
    <DockSection label={`${t('sets.title')} · ${nameOf(room)}`} hint={t('sets.hint')}>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: 0.75 }}>
        {ROOM_SETS.map((set) => {
          const layouts = sets[set]
          const selected = current?.set === set
          const none = layouts?.length === 0
          const way = selected ? current.way : 0
          return (
            <ButtonBase
              key={set}
              disabled={!layouts?.length}
              aria-pressed={selected}
              onClick={() => (selected ? another?.() : onPick(set, layouts![0]))}
              sx={{ flexDirection: 'column', alignItems: 'stretch', gap: 0.5, borderRadius: 1.5, opacity: none ? 0.5 : 1 }}
            >
              <Box
                sx={{
                  height: 84,
                  p: 0.5,
                  borderRadius: 1.5,
                  bgcolor: 'action.hover',
                  border: 2,
                  borderColor: selected ? 'primary.main' : 'divider',
                  display: 'grid',
                  placeItems: 'center',
                  '& svg': { minHeight: 0 },
                }}
              >
                {layouts?.length ? (
                  <RoomPlan polygon={polygon} stays={stays} pieces={layouts[way]} />
                ) : none ? (
                  <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center', lineHeight: 1.3 }}>
                    {t('sets.tight')}
                  </Typography>
                ) : (
                  <CircularProgress size={18} aria-label={t('sets.working')} />
                )}
              </Box>
              <Typography
                variant="caption"
                sx={{ textAlign: 'center', lineHeight: 1.4, color: selected ? 'primary.main' : 'text.primary', fontWeight: selected ? 600 : 400 }}
              >
                {t(`sets.${set}`)}
              </Typography>
            </ButtonBase>
          )
        })}
      </Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
        {another && (
          <Button size="small" variant="contained" disableElevation onClick={another}>
            {t('sets.another', { n: current!.way + 1, of: ways.length })}
          </Button>
        )}
        {current && onUndo && (
          <Button size="small" onClick={onUndo}>
            {t('sets.undo')}
          </Button>
        )}
        {loose.length > 0 && (
          <Button size="small" color="inherit" onClick={() => onPick(null, [])}>
            {t('sets.clear')}
          </Button>
        )}
      </Box>
    </DockSection>
  )
}
