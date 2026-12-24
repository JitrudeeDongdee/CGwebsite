import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import TextField from '@mui/material/TextField'
import SearchIcon from '@mui/icons-material/Search'
import CloseIcon from '@mui/icons-material/Close'

/** The search box of the plan gallery and of the decorate menu. */
export function SearchField({
  value,
  onChange,
  label,
  clearLabel,
  clearable = value !== '',
  onClear,
}: {
  value: string
  onChange: (next: string) => void
  label: string
  clearLabel: string
  clearable?: boolean
  onClear: () => void
}) {
  return (
    <TextField
      size="small"
      fullWidth
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && clearable) {
          e.stopPropagation()
          onClear()
        }
      }}
      placeholder={label}
      slotProps={{
        htmlInput: { 'aria-label': label },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon fontSize="small" />
            </InputAdornment>
          ),
          endAdornment: clearable && (
            <InputAdornment position="end">
              <IconButton size="small" edge="end" aria-label={clearLabel} title={clearLabel} onClick={onClear}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  )
}
