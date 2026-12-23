import { useTranslation } from 'react-i18next'
import Paper from '@mui/material/Paper'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Tooltip from '@mui/material/Tooltip'
import Divider from '@mui/material/Divider'
import IconButton from '@mui/material/IconButton'
import useMediaQuery from '@mui/material/useMediaQuery'
import type { Theme } from '@mui/material/styles'
import OpenWith from '@mui/icons-material/OpenWith'
import Edit from '@mui/icons-material/Edit'
import Undo from '@mui/icons-material/Undo'
import Redo from '@mui/icons-material/Redo'
import CenterFocusStrong from '@mui/icons-material/CenterFocusStrong'
import ZoomIn from '@mui/icons-material/ZoomIn'
import ZoomOut from '@mui/icons-material/ZoomOut'
import Save from '@mui/icons-material/Save'
import type { ToolMode } from '../drawing/tools'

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
  /** Set inside a floating panel, which supplies the card and the direction. */
  floating?: { row: boolean }
}

/**
 * The mode switch, undo/zoom and save.
 *
 * It carries no position of its own. On a wide screen it is a `FloatingPanel`;
 * on a narrow one `CatalogDock` lays it out against itself, and on a phone,
 * where the dock is the full width, it lies down on top of it.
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
  floating,
}: CanvasToolbarProps) {
  const { t } = useTranslation()
  const phone = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'))
  const lying = floating ? floating.row : phone
  // A phone on its side: just enough height for the bar with the air let out.
  const tight = useMediaQuery('(max-height: 440px)') && !floating
  const tip = lying ? 'top' : 'left'
  const divider = (
    <Divider
      flexItem
      orientation={lying ? 'vertical' : 'horizontal'}
      sx={lying ? { mx: 0.25 } : { my: tight ? 0 : 0.25 }}
    />
  )

  return (
    <Paper
      elevation={floating ? 0 : 3}
      sx={{
        display: 'flex',
        flexDirection: lying ? 'row' : 'column',
        alignItems: 'center',
        gap: tight ? 0 : 0.5,
        p: tight ? 0.25 : 0.5,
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
