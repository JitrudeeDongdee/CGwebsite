import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'
import SearchIcon from '@mui/icons-material/Search'
import CloseIcon from '@mui/icons-material/Close'
import { NO_FILTER, type PlanFilter } from './planFilter'

/** A box to type in, and the three things customers ask about a house. */
export function PlanSearch({
  value,
  onChange,
  styles,
  bedrooms,
  people,
}: {
  value: PlanFilter
  onChange: (next: PlanFilter) => void
  /** Only what the plans on offer have, so no choice comes up empty by itself. */
  styles: string[]
  bedrooms: number[]
  people: number[]
}) {
  const { t } = useTranslation()
  const filtered = Object.values(value).some((v) => v !== '')

  const pickers = [
    {
      key: 'style' as const,
      label: t('gallery.style'),
      options: styles.map((s) => [s, t(`houseStyle.${s}`)]),
    },
    {
      key: 'bedrooms' as const,
      label: t('gallery.bedrooms'),
      options: bedrooms.map((n) => [
        String(n),
        n === 0 ? t('gallery.noBedroom') : t('gallery.nBedrooms', { count: n }),
      ]),
    },
    {
      key: 'people' as const,
      label: t('gallery.people'),
      options: people.map((n) => [String(n), t('gallery.nPeople', { count: n })]),
    },
  ]

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, flexShrink: 0 }}>
      <TextField
        size="small"
        fullWidth
        value={value.text}
        onChange={(e) => onChange({ ...value, text: e.target.value })}
        placeholder={t('gallery.search')}
        slotProps={{
          htmlInput: { 'aria-label': t('gallery.search') },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
            endAdornment: filtered && (
              <InputAdornment position="end">
                <IconButton
                  size="small"
                  edge="end"
                  aria-label={t('gallery.clear')}
                  title={t('gallery.clear')}
                  onClick={() => onChange(NO_FILTER)}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ),
          },
        }}
      />
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1 }}>
        {pickers.map(({ key, label, options }) => (
          <TextField
            key={key}
            select
            size="small"
            label={label}
            value={value[key]}
            onChange={(e) => onChange({ ...value, [key]: e.target.value })}
            slotProps={{
              inputLabel: { shrink: true },
              select: { displayEmpty: true },
            }}
          >
            <MenuItem value="">{t('gallery.any')}</MenuItem>
            {options.map(([option, name]) => (
              <MenuItem key={option} value={option}>
                {name}
              </MenuItem>
            ))}
          </TextField>
        ))}
      </Box>
    </Box>
  )
}
