import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import Box from '@mui/material/Box'
import ButtonBase from '@mui/material/ButtonBase'
import Typography from '@mui/material/Typography'
import ViewInArIcon from '@mui/icons-material/ViewInAr'
import { styleOf } from '../drawing/houseStyle'
import type { HouseWithPiece } from './forFixture'

/**
 * Under a product's photo: the way into the 3D view, of the house itself or of
 * a house with the product in it. Photographed by `make-plan-previews`.
 */
export function HouseModelCard({ planId, to, title, body }: { planId: string; to: string; title: string; body: string }) {
  const { t } = useTranslation()

  return (
    <ButtonBase
      component={RouterLink}
      to={to}
      target="_blank"
      rel="noopener"
      sx={{
        width: '100%', p: 1.5, gap: 2, justifyContent: 'flex-start', textAlign: 'left',
        borderRadius: 3, border: 1, borderColor: 'divider', bgcolor: 'background.paper',
        transition: 'border-color .15s',
        '&:hover, &.Mui-focusVisible': { borderColor: 'secondary.main' },
        '&:hover .model, &.Mui-focusVisible .model': { transform: 'scale(1.06)' },
      }}
    >
      <Box sx={{ width: '38%', maxWidth: 200, aspectRatio: '3 / 2', flexShrink: 0, borderRadius: 2, overflow: 'hidden' }}>
        <Box
          component="img"
          className="model"
          src={`${import.meta.env.BASE_URL}plans/previews/${planId}.webp`}
          alt=""
          width={480}
          height={320}
          sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transition: 'transform .2s' }}
        />
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography component="span" sx={{ display: 'block', fontWeight: 600, fontSize: { xs: 16, sm: 18 } }}>
          {title}
        </Typography>
        <Typography component="span" variant="body2" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
          {body}
        </Typography>
        <Box
          component="span"
          sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, mt: 1, color: 'secondary.main', fontWeight: 600, fontSize: 15 }}
        >
          <ViewInArIcon fontSize="small" />
          {t('mkt.catalog.model3dOpen')}
        </Box>
      </Box>
    </ButtonBase>
  )
}

/** The sample houses a product stands in: one is a card, more are a choice. */
export function HousesWithPiece({ houses, name }: { houses: HouseWithPiece[]; name: string }) {
  const { t } = useTranslation()
  const options = houses.map(({ template, kind }) => ({
    id: template.id,
    to: `/design/t/${template.id}?show=${kind}`,
    house: `${t(`houseStyle.${styleOf(template.finish)}`)} · ${t(template.nameKey)}`,
    size: `${template.width}×${template.depth}`,
  }))

  if (options.length === 0) return null
  if (options.length === 1) {
    const [{ id, to, house, size }] = options
    return (
      <HouseModelCard
        planId={id}
        to={to}
        title={t('mkt.catalog.inHouseTitle', { name })}
        body={`${t('mkt.catalog.inHouseBody', { house: `${house} ${size}` })} ${t('mkt.catalog.inHouseNote')}`}
      />
    )
  }

  return (
    <Box sx={{ p: 1.5, borderRadius: 3, border: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
        <ViewInArIcon fontSize="small" color="secondary" />
        <Typography component="h2" sx={{ fontWeight: 600, fontSize: { xs: 16, sm: 18 } }}>
          {t('mkt.catalog.inHouseTitle', { name })}
        </Typography>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
        {t('mkt.catalog.inHousePick', { count: options.length })} {t('mkt.catalog.inHouseNote')}
      </Typography>
      {/* Sideways on a phone: nine houses would push the product's own name off the screen. */}
      <Box
        sx={{
          display: { xs: 'flex', sm: 'grid' }, gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, mt: 1.5,
          mx: { xs: -1.5, sm: 0 }, px: { xs: 1.5, sm: 0 }, overflowX: { xs: 'auto', sm: 'visible' },
          scrollSnapType: 'x proximity', scrollPaddingLeft: 12,
          scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' },
        }}
      >
        {options.map(({ id, to, house, size }) => (
          <ButtonBase
            key={id}
            component={RouterLink}
            to={to}
            target="_blank"
            rel="noopener"
            sx={{
              display: 'block', flex: { xs: '0 0 42%' }, scrollSnapAlign: 'start', textAlign: 'left', borderRadius: 2, border: 1, borderColor: 'divider', overflow: 'hidden',
              transition: 'border-color .15s',
              '&:hover, &.Mui-focusVisible': { borderColor: 'secondary.main' },
            }}
          >
            <Box
              component="img"
              src={`${import.meta.env.BASE_URL}plans/previews/${id}.webp`}
              alt=""
              width={480}
              height={320}
              loading="lazy"
              sx={{ width: '100%', height: 'auto', aspectRatio: '3 / 2', objectFit: 'cover', display: 'block' }}
            />
            <Box sx={{ px: 1, py: 0.75 }}>
              <Typography component="span" sx={{ display: 'block', fontSize: 13, fontWeight: 600, lineHeight: 1.45 }}>
                {house}
              </Typography>
              <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {t('mkt.catalog.inHouseSize', { size })}
              </Typography>
            </Box>
          </ButtonBase>
        ))}
      </Box>
    </Box>
  )
}
