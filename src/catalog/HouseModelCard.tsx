import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import Box from '@mui/material/Box'
import ButtonBase from '@mui/material/ButtonBase'
import Typography from '@mui/material/Typography'
import ViewInArIcon from '@mui/icons-material/ViewInAr'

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
