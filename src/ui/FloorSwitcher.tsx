import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import ButtonBase from '@mui/material/ButtonBase'
import Divider from '@mui/material/Divider'
import Paper from '@mui/material/Paper'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/Delete'
import CameraswitchIcon from '@mui/icons-material/Cameraswitch'
import RoofingIcon from '@mui/icons-material/Roofing'
import { MAX_FLOORS } from '../drawing/floors'

/**
 * Which storey you are drawing.
 *
 * Each floor is its own plan now, so there has to be somewhere to say which
 * one is on screen. It sits on the canvas rather than in the catalogue dock
 * because it decides what the canvas IS, not what you are about to place —
 * and it is stacked top storey first, the way a building is drawn in section,
 * so "ชั้น 2" is above "ชั้น 1" rather than beside it.
 *
 * In 2D the lone "ชั้น 1" chip shows even on a single-storey house, because
 * the bare "+" it used to leave behind said nothing about what it would add.
 * In 3D the same card holds the two controls that change what you are looking
 * at: taking the roof off, and putting the camera back.
 */
export function FloorSwitcher({
  count,
  active,
  onSelect,
  onAdd,
  onRemove,
  mode = '2d',
  shown,
  onShow,
  roofOff = false,
  onRoofOff,
  onResetView,
  floating = false,
}: {
  count: number
  active: number
  onSelect: (index: number) => void
  onAdd: () => void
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
  /** 3D only: the roof is lifted off to look at the rooms. */
  roofOff?: boolean
  onRoofOff?: (off: boolean) => void
  /** 3D only: camera back to where the view opened. */
  onResetView?: () => void
  /** Inside the page's own card, which supplies the card and the position. */
  floating?: boolean
}) {
  const { t } = useTranslation()
  // Top storey first.
  const levels = Array.from({ length: count }, (_, i) => count - 1 - i)
  const threeD = mode === '3d'
  const current = threeD ? shown : active
  const pick = (level: number) => (threeD ? onShow?.(level) : onSelect(level))

  return (
    <Paper
      elevation={floating ? 0 : 3}
      sx={{
        ...(!floating && { position: 'absolute', top: 58, left: 12, zIndex: 2 }),
        p: 0.5,
        borderRadius: 2,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.25,
        alignItems: 'stretch',
      }}
    >
      {/* 3D only: back to the whole house after looking at one storey. */}
      {count > 1 && threeD && (
        <Tooltip title={t('floors.whole')} placement="right">
          <ButtonBase
            onClick={() => onShow?.(null)}
            aria-label={t('floors.whole')}
            aria-pressed={shown === null}
            sx={{
              px: 1,
              py: 0.5,
              minWidth: 62,
              borderRadius: 1.5,
              border: 1,
              borderColor: shown === null ? 'primary.main' : 'transparent',
              bgcolor: shown === null ? 'action.selected' : 'transparent',
              color: shown === null ? 'primary.main' : 'text.secondary',
            }}
          >
            <Typography
              variant="caption"
              sx={{ fontWeight: shown === null ? 700 : 400, lineHeight: 1.2 }}
            >
              {t('floors.whole')}
            </Typography>
          </ButtonBase>
        </Tooltip>
      )}

      {(count > 1 || !threeD) &&
        levels.map((level) => {
          const selected = level === current
          const title = threeD
            ? t('floors.upTo', { n: level + 1 })
            : t('floors.show', { n: level + 1 })
          return (
            <Tooltip key={level} title={title} placement="right">
              <ButtonBase
                onClick={() => pick(level)}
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
                <Typography
                  variant="caption"
                  sx={{ fontWeight: selected ? 700 : 400, lineHeight: 1.2 }}
                >
                  {t('floors.nth', { n: level + 1 })}
                </Typography>
              </ButtonBase>
            </Tooltip>
          )
        })}

      {!threeD && count < MAX_FLOORS && (
        <PanelAction icon={<AddIcon sx={{ fontSize: 18 }} />} label={t('floors.add')} onClick={onAdd} />
      )}
      {/* The ground floor cannot go: a house has one. */}
      {!threeD && count > 1 && active > 0 && (
        <PanelAction
          icon={<DeleteIcon sx={{ fontSize: 18 }} />}
          label={t('floors.remove', { n: active + 1 })}
          onClick={onRemove}
        />
      )}

      {threeD && (
        <>
          {count > 1 && <Divider sx={{ my: 0.25 }} />}
          <PanelAction
            icon={<RoofingIcon sx={{ fontSize: 18 }} />}
            label={t('building3d.cutaway')}
            pressed={roofOff}
            onClick={() => onRoofOff?.(!roofOff)}
          />
          <PanelAction
            icon={<CameraswitchIcon sx={{ fontSize: 18 }} />}
            label={t('view.reset')}
            onClick={() => onResetView?.()}
          />
        </>
      )}
    </Paper>
  )
}

/** An icon and its words, on one line of the card. */
function PanelAction({
  icon,
  label,
  onClick,
  pressed,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
  /** Set for a toggle; left out for a plain action. */
  pressed?: boolean
}) {
  return (
    <ButtonBase
      onClick={onClick}
      aria-pressed={pressed}
      sx={{
        px: 1,
        py: 0.5,
        gap: 0.75,
        justifyContent: 'flex-start',
        borderRadius: 1.5,
        border: 1,
        borderColor: pressed ? 'primary.main' : 'transparent',
        bgcolor: pressed ? 'action.selected' : 'transparent',
        color: pressed ? 'primary.main' : 'text.secondary',
        '&:hover': { bgcolor: 'action.hover' },
      }}
    >
      {icon}
      <Typography variant="caption" sx={{ fontWeight: pressed ? 700 : 400, lineHeight: 1.2 }}>
        {label}
      </Typography>
    </ButtonBase>
  )
}
