import type { SvgIconComponent } from '@mui/icons-material'
import ButtonBase from '@mui/material/ButtonBase'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'

/** An icon over its name: a dock category, or the plan gallery while it is shut. */
export function RailButton({
  label,
  text = label,
  Icon,
  onClick,
  selected = false,
  expanded,
  tip = 'left',
  tight = false,
}: {
  label: string
  /** What is written under the icon, when the full name breaks badly there. */
  text?: string
  Icon: SvgIconComponent
  onClick: () => void
  selected?: boolean
  /** For a button that opens a panel rather than picking a category. */
  expanded?: boolean
  tip?: 'left' | 'right'
  /** One of so many that a full-height rail would not show them all. */
  tight?: boolean
}) {
  return (
    <Tooltip title={label} placement={tip}>
      <ButtonBase
        onClick={onClick}
        aria-label={label}
        aria-pressed={expanded === undefined ? selected : undefined}
        aria-expanded={expanded}
        sx={{
          flexDirection: 'column',
          gap: 0.125,
          flex: { xs: 1, sm: '0 0 auto' },
          width: { xs: 'auto', sm: 58 },
          // Thai labels wrap to two lines where English does not, so
          // the buttons are a fixed height rather than a ragged rail.
          minHeight: { xs: 50, sm: tight ? 42 : 50 },
          py: { xs: 0.75, sm: tight ? 0.5 : 0.75 },
          borderRadius: 1.5,
          color: selected ? 'primary.main' : 'text.secondary',
          bgcolor: selected ? 'background.paper' : 'transparent',
        }}
      >
        <Icon fontSize="small" />
        <Typography
          sx={{
            fontSize: 9.5,
            lineHeight: 1.15,
            fontWeight: selected ? 600 : 400,
            textAlign: 'center',
            whiteSpace: 'pre-line',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            // Short of the line boundary: a Thai tone mark on the
            // second line otherwise pokes through the cut (MEMORY.md).
            maxHeight: '2.15em',
          }}
        >
          {text}
        </Typography>
      </ButtonBase>
    </Tooltip>
  )
}
