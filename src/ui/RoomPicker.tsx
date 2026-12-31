import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import ButtonBase from '@mui/material/ButtonBase'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { firstRoom, type HouseRoom } from './houseRooms'

export function useRoomName() {
  const { t } = useTranslation()
  return ({ name, n }: HouseRoom) => (name ? (name.startsWith('rooms.') ? t(name) : name) : t('inside.room', { n }))
}

/** The rooms to go into: by storey, or on a phone one storey at a time in a swipeable line. */
export function RoomPicker({
  rooms,
  current,
  onPick,
  line,
}: {
  rooms: HouseRoom[]
  current: string | null
  onPick: (room: HouseRoom) => void
  line: boolean
}) {
  const { t } = useTranslation()
  const nameOf = useRoomName()
  const row = useRef<HTMLDivElement>(null)
  const levels = [...new Set(rooms.map((one) => one.level))]

  // The room picked is brought into the line; `scrollIntoView` could move the page.
  useEffect(() => {
    const el = row.current
    const chip = el?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (line && el && chip) el.scrollTo({ left: chip.offsetLeft - (el.clientWidth - chip.offsetWidth) / 2, behavior: 'smooth' })
  }, [current, line])

  const chips = (level: number) =>
    rooms
      .filter((one) => one.level === level)
      .map((one) => {
        const selected = one.key === current
        return (
          <ButtonBase
            key={one.key}
            onClick={() => onPick(one)}
            aria-pressed={selected}
            sx={{
              flexShrink: 0,
              px: 1,
              minHeight: line ? 32 : 26,
              borderRadius: 4,
              fontFamily: 'inherit',
              fontSize: 12,
              whiteSpace: 'nowrap',
              border: 1,
              borderColor: selected ? 'primary.main' : 'divider',
              bgcolor: selected ? 'action.selected' : 'transparent',
              color: selected ? 'primary.main' : 'text.primary',
              fontWeight: selected ? 600 : 400,
              '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            {nameOf(one)}
          </ButtonBase>
        )
      })

  const storey = (level: number) =>
    levels.length > 1 && (
      <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0, alignSelf: 'center' }}>
        {t('floors.nth', { n: level + 1 })}
      </Typography>
    )

  if (line) {
    const level = rooms.find((one) => one.key === current)?.level ?? levels[0]
    return (
      // The width of the card's other rows, not of all the rooms.
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, width: 0, minWidth: '100%' }}>
        {levels.length > 1 && (
          // Straight to the storey: its rooms would be a long swipe away.
          <ToggleButtonGroup
            exclusive
            size="small"
            aria-label={t('inside.storey')}
            value={level}
            onChange={(_, next: number | null) => {
              const first = next !== null && firstRoom(rooms.filter((one) => one.level === next))
              if (first) onPick(first)
            }}
            sx={{
              flexShrink: 0,
              '& .MuiToggleButton-root': { px: 0.75, py: 0, height: 32, fontSize: 12, whiteSpace: 'nowrap' },
              '& .Mui-selected': { fontWeight: 600 },
            }}
          >
            {levels.map((one) => (
              <ToggleButton key={one} value={one}>
                {t('floors.nth', { n: one + 1 })}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        )}
        <Box
          ref={row}
          role="group"
          aria-label={t('inside.pick')}
          sx={{
            position: 'relative',
            display: 'flex',
            gap: 0.5,
            flexGrow: 1,
            minWidth: 0,
            overflowX: 'auto',
            scrollbarWidth: 'none',
            '&::-webkit-scrollbar': { display: 'none' },
          }}
        >
          {chips(level)}
        </Box>
      </Box>
    )
  }

  return (
    <Box
      role="group"
      aria-label={t('inside.pick')}
      sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, px: 0.5, pb: 0.5, width: 0, minWidth: '100%' }}
    >
      {levels.map((level) => (
        <Box key={level} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 0.25 }}>
          <Box>{storey(level)}</Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>{chips(level)}</Box>
        </Box>
      ))}
    </Box>
  )
}
