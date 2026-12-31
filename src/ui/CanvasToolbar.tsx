import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import Paper from '@mui/material/Paper'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Tooltip from '@mui/material/Tooltip'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Divider from '@mui/material/Divider'
import IconButton from '@mui/material/IconButton'
import useMediaQuery from '@mui/material/useMediaQuery'
import type { Theme } from '@mui/material/styles'
import OpenWith from '@mui/icons-material/OpenWith'
import PanTool from '@mui/icons-material/PanTool'
import ThreeSixty from '@mui/icons-material/ThreeSixty'
import Edit from '@mui/icons-material/Edit'
import Undo from '@mui/icons-material/Undo'
import Redo from '@mui/icons-material/Redo'
import CenterFocusStrong from '@mui/icons-material/CenterFocusStrong'
import ZoomIn from '@mui/icons-material/ZoomIn'
import ZoomOut from '@mui/icons-material/ZoomOut'
import Save from '@mui/icons-material/Save'
import UploadFile from '@mui/icons-material/UploadFile'
import Download from '@mui/icons-material/Download'
import Lock from '@mui/icons-material/Lock'
import type { ToolMode } from '../drawing/tools'

interface CanvasToolbarProps {
  /** Left out in 3D, where nothing is drawn. */
  tool?: ToolMode
  onSelectTool: (type: 'select' | 'draw') => void
  /** In 3D: whether a drag slides the picture or turns round the house. */
  camera?: { slide: boolean; onChange: (slide: boolean) => void }
  onUndo: () => void
  onRedo: () => void
  onFit: () => void
  fitLabel?: string
  /** Scales the plan view about its centre. */
  onZoom: (factor: number) => void
  onSave: () => void
  /** A plan in from a file, and out to one. `locked` until signed in. */
  files: { upload: () => void; download: () => void; locked: boolean }
  /** True while a save is in flight, so the button cannot be double-fired. */
  saving?: boolean
  canUndo: boolean
  canRedo: boolean
  /** Lying down rather than standing. Left out, it follows the screen width. */
  row?: boolean
  /** The storey buttons, below everything else. Told which way the bar lies. */
  floors?: (row: boolean) => ReactNode
}

/**
 * The mode switch, undo/zoom and save.
 *
 * It carries no position of its own. On a wide screen the page fixes it at the
 * top of the right edge; on a narrow one `CatalogDock` lays it out against
 * itself, and on a phone, where the dock is the full width, it lies on top.
 *
 * Placing a door/window from the side palette also counts as a mode, so
 * neither button reads as active while that's in progress.
 */
export function CanvasToolbar({
  tool,
  onSelectTool,
  camera,
  onUndo,
  onRedo,
  onFit,
  fitLabel,
  onZoom,
  onSave,
  files,
  saving,
  canUndo,
  canRedo,
  row,
  floors,
}: CanvasToolbarProps) {
  const { t } = useTranslation()
  const phone = useMediaQuery((theme: Theme) => theme.breakpoints.down('sm'))
  const lying = row ?? phone
  // A phone on its side: just enough height for the bar with the air let out.
  const tight = useMediaQuery('(max-height: 440px)') && row === undefined
  const tip = lying ? 'top' : 'left'
  const divider = (
    <Divider
      flexItem
      orientation={lying ? 'vertical' : 'horizontal'}
      sx={lying ? { mx: 0.25 } : { my: tight ? 0 : 0.25 }}
    />
  )

  const fitButton = (
    <Tooltip placement={tip} title={fitLabel ?? t('tools.fit')}>
      <IconButton size="small" onClick={onFit}>
        <CenterFocusStrong fontSize="small" />
      </IconButton>
    </Tooltip>
  )
  const fileButtons = (
    <Pair>
      {[
        { label: t('gallery.upload'), Icon: UploadFile, onClick: files.upload },
        { label: t('gallery.download'), Icon: Download, onClick: files.download },
      ].map(({ label, Icon, onClick }) => {
        const name = files.locked ? `${label} (${t('gallery.signIn')})` : label
        return (
          <Tooltip key={label} placement={tip} title={name}>
            <IconButton size="small" onClick={onClick} aria-label={name} color="primary">
              <Icon fontSize="small" />
              {files.locked && (
                <Lock
                  sx={{
                    position: 'absolute',
                    right: 0,
                    bottom: 1,
                    fontSize: 11,
                    color: 'text.secondary',
                    bgcolor: 'background.paper',
                    borderRadius: '50%',
                  }}
                />
              )}
            </IconButton>
          </Tooltip>
        )
      })}
    </Pair>
  )
  // Lying under its own name, the bar has no width left but the name's line does.
  const filesByName = lying && !row && !tight

  return (
    <Paper
      elevation={3}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: lying ? 'flex-start' : 'center',
        p: tight ? 0.25 : 0.5,
        borderRadius: 2,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          // On a wide screen that is short, the name goes beside the buttons.
          flexDirection: row ? 'row' : 'column',
          alignItems: row || !lying ? 'center' : 'flex-start',
        }}
      >
      {/* No height to spare for a name on a phone lying on its side. */}
      {!tight && (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            alignSelf: filesByName ? 'stretch' : undefined,
          }}
        >
          <Typography variant="subtitle2" noWrap sx={{ px: 0.75, py: 0.25 }}>
            {t('tools.title')}
          </Typography>
          {filesByName && fileButtons}
        </Box>
      )}
      <Box
        sx={{
          display: 'flex',
          flexDirection: lying ? 'row' : 'column',
          alignItems: 'center',
          gap: tight ? 0 : 0.5,
        }}
      >
      {tool && (
      <>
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
      </>
      )}

      {camera && (
      <>
      <ToggleButtonGroup
        exclusive
        size="small"
        color="primary"
        aria-label={t('tools.drag')}
        value={camera.slide}
        onChange={(_, next: boolean | null) => {
          if (next !== null) camera.onChange(next)
        }}
      >
        {[
          { slide: false, label: t('tools.turn'), Icon: ThreeSixty },
          { slide: true, label: t('tools.slide'), Icon: PanTool },
        ].map(({ slide, label, Icon }) => (
          <ToggleButton key={label} value={slide} aria-label={label} sx={{ p: 0.75 }}>
            <Tooltip placement={tip} title={label}>
              <Icon fontSize="small" />
            </Tooltip>
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      {divider}
      </>
      )}

      <Pair>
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
      </Pair>
      {lying && fitButton}

      {divider}

      <Pair>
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
      </Pair>
      {!lying && fitButton}

      {divider}

      <Tooltip placement={tip} title={t('plans.save')}>
        <span>
          <IconButton size="small" onClick={onSave} disabled={saving} color="primary" aria-label={t('plans.save')}>
            <Save fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
      {!filesByName && fileButtons}
      </Box>
      </Box>

      {floors && (
        <>
          <Divider flexItem sx={{ my: 0.5 }} />
          {floors(lying)}
        </>
      )}
    </Paper>
  )
}

/** Two buttons that belong together, side by side even where the bar stands. */
function Pair({ children }: { children: ReactNode }) {
  return <Box sx={{ display: 'flex' }}>{children}</Box>
}
