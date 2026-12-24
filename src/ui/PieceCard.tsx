import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import IconButton from '@mui/material/IconButton'
import Popover from '@mui/material/Popover'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import ChevronRight from '@mui/icons-material/ChevronRight'
import Close from '@mui/icons-material/Close'
import type { FixtureKind } from '../drawing/types'
import { fixtureSpec } from '../drawing/fixtures'
import { useCatalog } from '../catalog/CatalogProvider'
import { CatalogImage } from '../catalog/CatalogImage'
import { productsFor } from '../catalog/forFixture'
import { productImagePath } from '../catalog/images'
import { ProductBadges, ProductPriceLine } from '../catalog/ProductPrice'
import { useLocalized } from '../catalog/useLocalized'

/**
 * What the shop sells for the piece just pressed. Links open a new tab, or the
 * house being looked at would be lost.
 */
export function PieceCard({
  kind,
  at,
  onClose,
  children,
}: {
  kind: FixtureKind
  at: { x: number; y: number }
  onClose: () => void
  /** Buttons for the piece itself: open, shut, on, off. */
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const L = useLocalized()
  const { products, source } = useCatalog()
  // The seed only stands in for the shop when it cannot be reached.
  const found = source === 'supabase' ? productsFor(kind, products) : []
  const name = t(fixtureSpec(kind).labelKey)

  return (
    <Popover
      open
      onClose={onClose}
      anchorReference="anchorPosition"
      anchorPosition={{ top: at.y + 8, left: at.x + 8 }}
      slotProps={{ paper: { sx: { width: 288, maxWidth: 'calc(100vw - 32px)', borderRadius: 3 } } }}
    >
      <Stack direction="row" sx={{ alignItems: 'center', pl: 2, pr: 0.5, pt: 0.5 }}>
        <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>
          {name}
        </Typography>
        {children}
        <IconButton size="small" onClick={onClose} aria-label={t('interact.close')}>
          <Close fontSize="small" />
        </IconButton>
      </Stack>

      {found.map((product) => (
        <ButtonBase
          key={product.id}
          component={RouterLink}
          to={`/products/${product.slug || product.id}`}
          target="_blank"
          sx={{
            display: 'flex',
            width: '100%',
            gap: 1.5,
            px: 2,
            py: 1.25,
            textAlign: 'left',
            '&:hover': { bgcolor: 'action.hover' },
          }}
        >
          <Box sx={{ width: 84, flexShrink: 0, borderRadius: 2, overflow: 'hidden' }}>
            <CatalogImage src={productImagePath(product)} category={product.category} alt={L(product.name)} ratio="1 / 1" thumb />
          </Box>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {L(product.name)}
            </Typography>
            <Typography variant="body2" color="primary" sx={{ fontWeight: 700 }}>
              <ProductPriceLine product={product} />
            </Typography>
            <ProductBadges product={product} sx={{ mt: 0.5 }} />
            <Typography
              variant="caption"
              sx={{ display: 'flex', alignItems: 'center', color: 'text.secondary', mt: 0.25 }}
            >
              {t('interact.viewProduct')}
              <ChevronRight sx={{ fontSize: 16 }} />
            </Typography>
          </Box>
        </ButtonBase>
      ))}

      {found.length === 0 && (
        <Box sx={{ px: 2, pt: 0.5, pb: 2 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.25 }}>
            {t('interact.notSold')}
          </Typography>
          <Button
            fullWidth
            size="small"
            variant="outlined"
            component={RouterLink}
            to={`/contact?topic=productPrice&detail=${encodeURIComponent(name)}`}
            target="_blank"
          >
            {t('interact.ask')}
          </Button>
        </Box>
      )}
    </Popover>
  )
}
