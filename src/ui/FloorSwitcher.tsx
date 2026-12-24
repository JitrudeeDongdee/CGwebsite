import { useState, type MouseEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import ButtonBase from '@mui/material/ButtonBase'
import ListItemText from '@mui/material/ListItemText'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import { MAX_FLOORS, type FloorStart } from '../drawing/floors'

/**
 * Which storey you are drawing.
 *
 * Each floor is its own plan, so there has to be somewhere to say which one is
 * on screen. It is the last section of the toolbar, in both views, stacked top
 * storey first, the way a building is drawn in section — or side by side,
 * ground floor first, where the toolbar lies down.
 */
export function FloorSwitcher({
  count,
  active,
  onSelect,
  onAdd,
  choose = true,
  onRemove,
  mode = '2d',
  shown,
  onShow,
  row = false,
  editable = true,
}: {
  count: number
  active: number
  onSelect: (index: number) => void
  onAdd: (start: FloorStart) => void
  /** Ask what the new storey starts from; false adds it straight away. */
  choose?: boolean
  onRemove: () => void
  /**
   * In 2D a floor is the one you EDIT; in 3D it is how far up the house is
   * built, so you can look at the ground floor without the one above it in
   * the way. They are separate states: picking a floor to look at in 3D
   * should not silently change which plan a later edit lands on.
   */
  mode?: '2d' | '3d'
  /** 3D only: the top storey shown, or null for the whole house. */
  shown?: number | null
  onShow?: (level: number | null) => void
  /** Side by side rather than stacked. */
  row?: boolean
  /** Off leaves the storeys to look at, with none to add or remove. */
  editable?: boolean
}) {
  const { t } = useTranslation()
  const [addAnchor, setAddAnchor] = useState<HTMLElement | null>(null)
  const threeD = mode === '3d'
  const levels = Array.from({ length: count }, (_, i) => (row ? i : count - 1 - i))
  const tip = row ? 'bottom' : 'left'

  return (
    <Box
      role="group"
      aria-label={t('building3d.storeys')}
      sx={{
        display: 'flex',
        flexDirection: row ? 'row' : 'column',
        gap: 0.25,
        alignItems: 'stretch',
      }}
    >
      {/* 3D only: back to the whole house after looking at one storey. */}
      {count > 1 && threeD && (
        <FloorChip
          label={t('floors.whole')}
          title={t('floors.whole')}
          tip={tip}
          selected={shown === null}
          onClick={() => onShow?.(null)}
        />
      )}

      {levels.map((level) => (
        <FloorChip
          key={level}
          label={t('floors.nth', { n: level + 1 })}
          title={t(threeD ? 'floors.upTo' : 'floors.show', { n: level + 1 })}
          tip={tip}
          // The only storey there is, is the one on show.
          selected={count === 1 || level === (threeD ? shown : active)}
          onClick={() => (threeD ? onShow?.(level) : onSelect(level))}
        />
      ))}

      {editable && count < MAX_FLOORS && (
        <PanelAction
          icon={<AddIcon sx={{ fontSize: 14 }} />}
          label={t('floors.add')}
          onClick={(e) => (choose ? setAddAnchor(e.currentTarget) : onAdd('copy'))}
          tight
        />
      )}
      <Menu
        anchorEl={addAnchor}
        open={addAnchor !== null}
        onClose={() => setAddAnchor(null)}
        slotProps={{ paper: { sx: { maxWidth: 300 } }, list: { 'aria-label': t('floors.add') } }}
      >
        {(['shell', 'copy'] as const).map((start) => (
          <MenuItem
            key={start}
            onClick={() => {
              setAddAnchor(null)
              onAdd(start)
            }}
            sx={{ whiteSpace: 'normal' }}
          >
            <ListItemText
              primary={t(`floors.${start}`)}
              secondary={t(`floors.${start}Hint`)}
              slotProps={{ primary: { variant: 'body2' }, secondary: { variant: 'caption' } }}
            />
          </MenuItem>
        ))}
      </Menu>
      {/* The ground floor cannot go: a house has one. In 3D nothing says which
          storey is being edited, so removing one stays with the plan. */}
      {editable && !threeD && count > 1 && active > 0 && (
        <PanelAction
          icon={<DeleteIcon sx={{ fontSize: 14 }} />}
          label={t('floors.remove', { n: active + 1 })}
          onClick={onRemove}
          tight
        />
      )}
    </Box>
  )
}

function FloorChip({
  label,
  title,
  tip,
  selected,
  onClick,
}: {
  label: string
  title: string
  tip: 'left' | 'bottom'
  selected: boolean
  onClick: () => void
}) {
  return (
    <Tooltip title={title} placement={tip}>
      <ButtonBase
        onClick={onClick}
        aria-label={title}
        aria-pressed={selected}
        sx={{
          px: 1,
          py: 0.5,
          minWidth: 62,
          borderRadius: 1.5,
          border: 1,
          borderColor: selected ? 'primary.main' : 'transparent',
          bgcolor: selected ? 'action.selected' : 'transparent',
          color: selected ? 'primary.main' : 'text.secondary',
        }}
      >
        <Typography variant="caption" noWrap sx={{ fontWeight: selected ? 700 : 400, lineHeight: 1.2 }}>
          {label}
        </Typography>
      </ButtonBase>
    </Tooltip>
  )
}

/** An icon and its words, on one line of the card. */
export function PanelAction({
  icon,
  label,
  onClick,
  pressed,
  tight = false,
}: {
  icon: ReactNode
  label: string
  onClick: (e: MouseEvent<HTMLButtonElement>) => void
  /** Set for a toggle; left out for a plain action. */
  pressed?: boolean
  /** In the toolbar, which is only as wide as its buttons. */
  tight?: boolean
}) {
  return (
    <ButtonBase
      onClick={onClick}
      aria-pressed={pressed}
      sx={{
        px: tight ? 0.5 : 1,
        py: 0.5,
        gap: tight ? 0.25 : 0.75,
        justifyContent: tight ? 'center' : 'flex-start',
        borderRadius: 1.5,
        border: 1,
        borderColor: pressed ? 'primary.main' : 'transparent',
        bgcolor: pressed ? 'action.selected' : 'transparent',
        color: pressed ? 'primary.main' : 'text.secondary',
        '&:hover': { bgcolor: 'action.hover' },
      }}
    >
      {icon}
      <Typography variant="caption" noWrap sx={{ fontWeight: pressed ? 700 : 400, lineHeight: 1.2 }}>
        {label}
      </Typography>
    </ButtonBase>
  )
}
