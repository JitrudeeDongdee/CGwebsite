import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { FIXTURE_CATALOG, type FixtureSpec } from '../drawing/fixtures'
import { GARDEN_PLACES, ROOMS, placesOf, searchPieces, type Place } from './pieceSearch'
import { SearchField } from './SearchField'
import { DockSection, SwatchGrid } from './Swatch'

/**
 * The furniture and garden tabs: a search over every piece there is, and the
 * rooms to go by for anyone who would rather press than type.
 */
export function PieceMenu({
  garden,
  start = null,
  swatch,
}: {
  garden: boolean
  /** The room whose pieces it opens on. */
  start?: Place | null
  swatch: (spec: FixtureSpec) => ReactNode
}) {
  const { t, i18n } = useTranslation()
  const [text, setText] = useState('')
  const [place, setPlace] = useState<Place | null>(start)
  const searching = text.trim() !== ''

  const places: readonly Place[] = garden ? GARDEN_PLACES : ROOMS
  const both = (key: string) => ['th', 'en'].map((lng) => i18n.getFixedT(lng)(key))
  const found = searching ? searchPieces(text, (spec) => both(spec.labelKey), (one) => both(`pieces.${one}`)) : []

  const choose = (next: Place | null) => {
    setPlace(next)
    setText('')
  }

  return (
    <Stack spacing={1.25}>
      <SearchField
        value={text}
        onChange={setText}
        label={t(garden ? 'pieces.searchGarden' : 'pieces.search')}
        clearLabel={t('gallery.clear')}
        onClear={() => setText('')}
      />
      <Box role="group" aria-label={t('pieces.by')} sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
        {[null, ...places].map((one) => {
          const selected = !searching && one === place
          return (
            <ButtonBase
              key={one ?? 'all'}
              onClick={() => choose(one)}
              aria-pressed={selected}
              sx={{
                px: { xs: 1.25, sm: 0.75 },
                minHeight: { xs: 34, sm: 28 },
                borderRadius: 4,
                fontFamily: 'inherit',
                fontSize: 12,
                border: 1,
                borderColor: selected ? 'primary.main' : 'divider',
                bgcolor: selected ? 'action.selected' : 'transparent',
                color: selected ? 'primary.main' : 'text.primary',
                fontWeight: selected ? 600 : 400,
              }}
            >
              {t(one ? `pieces.short.${one}` : 'gallery.any')}
            </ButtonBase>
          )
        })}
      </Box>

      <Box role="status" sx={{ '&:empty': { display: 'none' } }}>
        {searching && (
          <Typography variant="caption" color="text.secondary">
            {found.length > 0 ? t('pieces.found', { count: found.length }) : t('pieces.none', { text: text.trim() })}
          </Typography>
        )}
      </Box>
      {searching ? (
        found.length > 0 ? (
          <SwatchGrid>{found.map(swatch)}</SwatchGrid>
        ) : (
          <Button size="small" variant="outlined" onClick={() => choose(null)} sx={{ alignSelf: 'flex-start' }}>
            {t('pieces.showAll')}
          </Button>
        )
      ) : (
        <>
          {places
            .filter((one) => place === null || one === place)
            .map((one) => {
              const tiles = (
                <SwatchGrid>
                  {FIXTURE_CATALOG.filter((spec) => {
                    if (spec.group === 'stairs' || spec.retired) return false
                    const at = placesOf(spec)
                    // Once in the whole list, but in every room it suits.
                    return place === null ? at[0] === one : at.includes(one)
                  }).map(swatch)}
                </SwatchGrid>
              )
              // The button pressed already says which room this is.
              return place === null ? (
                <DockSection key={one} label={t(`pieces.${one}`)}>
                  {tiles}
                </DockSection>
              ) : (
                <Box key={one}>{tiles}</Box>
              )
            })}
        </>
      )}
    </Stack>
  )
}
