import { useTranslation } from 'react-i18next'
import Paper from '@mui/material/Paper'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Tooltip from '@mui/material/Tooltip'
import Divider from '@mui/material/Divider'
import IconButton from '@mui/material/IconButton'
import useMediaQuery from '@mui/material/useMediaQuery'
import OpenWith from '@mui/icons-material/OpenWith'
import Edit from '@mui/icons-material/Edit'
import Undo from '@mui/icons-material/Undo'
import Redo from '@mui/icons-material/Redo'
import CenterFocusStrong from '@mui/icons-material/CenterFocusStrong'
import ZoomIn from '@mui/icons-material/ZoomIn'
import ZoomOut from '@mui/icons-material/ZoomOut'
import Save from '@mui/icons-material/Save'
import type { ToolMode } from '../drawing/tools'
import { TOOLBAR_LYING } from './toolbarLayout'

interface CanvasToolbarProps {
  tool: ToolMode
  onSelectTool: (type: 'select' | 'draw') => void
  onUndo: () => void
  onRedo: () => void
  onFit: () => void
  /** Scales the plan view about its centre. */
  onZoom: (factor: number) => void
  onSave: () => void
  /** True while a save is in flight, so the button cannot be double-fired. */
  saving?: boolean
  canUndo: boolean
  canRedo: boolean
}

/**
 * The mode switch, undo/zoom and save, on the left-hand side.
 *
 * It carries no position of its own: it follows the storey buttons in the
 * page's left-hand stack, so adding a storey pushes it down rather than
 * running into it.
 *
 * Placing a door/window from the side palette also counts as a mode, so
 * neither button reads as active while that's in progress.
 */
export function CanvasToolbar({
  tool,
  onSelectTool,
  onUndo,
  onRedo,
  onFit,
  onZoom,
  onSave,
  saving,
  canUndo,
  canRedo,
}: CanvasToolbarProps) {
  const { t } = useTranslation()
  const lying = useMediaQuery(TOOLBAR_LYING)
  const tip = lying ? 'bottom' : 'right'
  const divider = (
    <Divider
      flexItem
      orientation={lying ? 'vertical' : 'horizontal'}
      sx={lying ? { mx: 0.25 } : { my: 0.25 }}
    />
  )

  return (
    <Paper
      elevation={3}
      sx={{
        display: 'flex',
        flexDirection: lying ? 'row' : 'column',
        alignItems: 'center',
        // Tighter lying down: it shares a phone's width with the storey buttons.
        gap: lying ? 0.25 : 0.5,
        p: 0.5,
        borderRadius: 2,
      }}
    >
      <ToggleButtonGroup
        exclusive
        orientation={lying ? 'horizontal' : 'vertical'}
        size="small"
        value={tool.type === 'opening' ? null : tool.type}
        onChange={(_, next: 'select' | 'draw' | null) => {
          if (next) onSelectTool(next)
        }}
      >
        <ToggleButton value="select" sx={{ p: 0.75 }}>
          <Tooltip placement={tip} title={t('tools.select')}>
            <OpenWith fontSize="small" />
          </Tooltip>
        </ToggleButton>
        <ToggleButton value="draw" sx={{ p: 0.75 }}>
          <Tooltip placement={tip} title={t('tools.draw')}>
            <Edit fontSize="small" />
          </Tooltip>
        </ToggleButton>
      </ToggleButtonGroup>

      {divider}

      <Tooltip placement={tip} title={t('contextMenu.undo')}>
        <span>
          <IconButton size="small" disabled={!canUndo} onClick={onUndo}>
            <Undo fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip placement={tip} title={t('contextMenu.redo')}>
        <span>
          <IconButton size="small" disabled={!canRedo} onClick={onRedo}>
            <Redo fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip placement={tip} title={t('tools.fit')}>
        <IconButton size="small" onClick={onFit}>
          <CenterFocusStrong fontSize="small" />
        </IconButton>
      </Tooltip>

      {divider}

      {/* Zoom has to be here now: a plain wheel scrolls the page so the
          sample plans below can be reached, which left the pointer with no
          way to zoom but ctrl/⌘ + wheel. */}
      <Tooltip placement={tip} title={t('tools.zoomOut')}>
        <IconButton size="small" onClick={() => onZoom(1.25)}>
          <ZoomOut fontSize="small" />
        </IconButton>
      </Tooltip>
      <Tooltip placement={tip} title={t('tools.zoomIn')}>
        <IconButton size="small" onClick={() => onZoom(1 / 1.25)}>
          <ZoomIn fontSize="small" />
        </IconButton>
      </Tooltip>

      {divider}

      <Tooltip placement={tip} title={t('plans.save')}>
        <span>
          <IconButton size="small" onClick={onSave} disabled={saving} color="primary">
            <Save fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
    </Paper>
  )
}
