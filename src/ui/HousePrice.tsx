import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router-dom'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import Collapse from '@mui/material/Collapse'
import IconButton from '@mui/material/IconButton'
import Link from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import { fixtureSpec } from '../drawing/fixtures'
import { imageUrl } from '../supabase/storage'
import { formatCurrency } from '../pricing/estimate'
import type { PriceEstimate } from '../pricing/types'
import { useLocalized } from '../catalog/useLocalized'
import { FixturePreview } from './ItemPreview'
import {
  chosen,
  countOf,
  ITEM_GROUPS,
  totalOf,
  wanted,
  type Choice,
  type HouseItem,
  type ItemGroup,
  type ItemTile,
  type Wishes,
} from './houseItems'

interface HousePriceProps {
  estimate: PriceEstimate | null
  tiles: ItemTile[]
  wishes: Wishes
  onWish: (change: (now: Wishes) => Wishes) => void
  /** The piece to go and look at; null goes back to the house. */
  onLook: (item: HouseItem | null) => void
  onSubmit: () => void
  /** Areas and grade, folded away: they explain the number, few need them. */
  details: React.ReactNode
}

/**
 * What the house costs, with or without what stands in it.
 *
 * One number and one choice to begin with. Picking pieces is a step further
 * in, a shelf at a time, and what can be done to a piece one more, with the
 * camera on it.
 */
export function HousePrice({ estimate, tiles, wishes, onWish, onLook, onSubmit, details }: HousePriceProps) {
  const { t, i18n } = useTranslation()
  const L = useLocalized()
  const [picking, setPicking] = useState(false)
  const [group, setGroup] = useState<ItemGroup | null>(null)
  const [open, setOpen] = useState<{ tile: string; at: number } | null>(null)
  const [more, setMore] = useState(false)

  const look = useRef(onLook)
  useEffect(() => {
    look.current = onLook
  })
  // Shutting the menu also ends looking at a piece.
  useEffect(() => () => look.current(null), [])

  const money = (amount: number) => formatCurrency(amount, 'THB', i18n.resolvedLanguage === 'th' ? 'th-TH' : 'en-US')
  const priceOf = (choice?: Choice) => (choice?.price == null ? t('price.ask') : money(choice.price))

  const items = totalOf(tiles, wishes)
  const house = estimate?.total ?? 0
  const total = money(house + (wishes.furnished ? items.price : 0))
  const shelves = ITEM_GROUPS.filter((one) => tiles.some((tile) => tile.group === one))
  const shelf = group && shelves.includes(group) ? group : shelves[0]
  const tile = open && tiles.find(({ id }) => id === open.tile)

  if (tile) {
    const at = Math.min(open.at, tile.items.length - 1)
    const item = tile.items[at]
    const now = chosen(tile, item, wishes)
    const keys = tile.set ? tile.items.map(({ key }) => key) : [item.key]
    const isOut = wishes.out.has(item.key)
    const go = (next: number) => {
      setOpen({ tile: tile.id, at: next })
      onLook(tile.items[next])
    }
    const back = () => {
      setOpen(null)
      onLook(null)
    }
    const setOut = (gone: boolean) =>
      onWish((was) => {
        const out = new Set(was.out)
        for (const key of keys) {
          if (gone) out.add(key)
          else out.delete(key)
        }
        return { ...was, out }
      })
    const swap = (choice: Choice) => {
      setOut(false)
      onWish((was) => ({
        ...was,
        swaps: { ...was.swaps, ...Object.fromEntries(keys.map((key) => [key, choice.id])) },
      }))
    }
    const place = item.room?.name

    return (
      <Stack spacing={1.25}>
        <ButtonBase onClick={back} sx={{ justifyContent: 'flex-start', gap: 0.75, borderRadius: 1, py: 0.25 }}>
          <ArrowBackIcon sx={{ fontSize: 18 }} />
          <Typography variant="subtitle1" component="span" sx={{ fontWeight: 600, textAlign: 'left' }}>
            {now ? L(now.name) : t(fixtureSpec(tile.kind).labelKey)}
          </Typography>
        </ButtonBase>

        {!tile.set && tile.items.length > 1 && (
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <IconButton size="small" onClick={() => go((at + tile.items.length - 1) % tile.items.length)} aria-label={t('price.previous')}>
              <ChevronLeftIcon />
            </IconButton>
            <Typography variant="body2">
              {place && `${place.startsWith('rooms.') ? t(place) : place} · `}
              {t('price.nth', { n: at + 1, of: tile.items.length })}
            </Typography>
            <IconButton size="small" onClick={() => go((at + 1) % tile.items.length)} aria-label={t('price.next')}>
              <ChevronRightIcon />
            </IconButton>
          </Stack>
        )}

        <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Typography variant="h6" component="p" sx={isOut ? { color: 'text.disabled', textDecoration: 'line-through' } : undefined}>
            {priceOf(now)}
          </Typography>
          {now && (
            <Link component={RouterLink} to={`/products/${now.product.slug || now.product.id}`} target="_blank" variant="body2" underline="hover">
              {t('interact.viewProduct')}
            </Link>
          )}
        </Stack>

        {tile.choices.length > 1 && (
          <Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 0.75 }}>
              {t('price.swap')}
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1 }}>
              {tile.choices.map((choice) => {
                const on = !isOut && choice.id === now?.id
                return (
                  <ButtonBase
                    key={choice.id}
                    onClick={() => swap(choice)}
                    aria-pressed={on}
                    sx={{ display: 'block', borderRadius: 2, p: 0.5, border: 2, borderColor: on ? 'primary.main' : 'transparent' }}
                  >
                    <Picture kind={tile.kind} choice={choice} />
                    <Typography variant="caption" component="span" sx={{ display: 'block', mt: 0.5, lineHeight: 1.35, fontWeight: on ? 600 : 400 }}>
                      {L(choice.name)}
                    </Typography>
                    <Typography variant="caption" component="span" color="text.secondary">
                      {priceOf(choice)}
                    </Typography>
                  </ButtonBase>
                )
              })}
            </Box>
          </Box>
        )}

        <Stack direction="row" spacing={1}>
          <Button fullWidth variant="outlined" color="inherit" onClick={() => setOut(!isOut)}>
            {t(isOut ? 'price.putBack' : 'price.leaveOut')}
          </Button>
          <Button fullWidth variant="contained" onClick={back}>
            {t('dock.done')}
          </Button>
        </Stack>
      </Stack>
    )
  }

  if (picking && shelf) {
    return (
      <Stack spacing={1}>
        <ButtonBase onClick={() => setPicking(false)} sx={{ justifyContent: 'flex-start', gap: 0.75, borderRadius: 1, py: 0.25 }}>
          <ArrowBackIcon sx={{ fontSize: 18 }} />
          <Typography variant="subtitle1" component="span" sx={{ fontWeight: 600 }}>
            {t('price.pick')}
          </Typography>
        </ButtonBase>

        <Tabs
          value={shelf}
          onChange={(_, next: ItemGroup) => setGroup(next)}
          variant="scrollable"
          scrollButtons={false}
          sx={{ minHeight: 36, '& .MuiTab-root': { minHeight: 36, minWidth: 0, px: 0, mr: 1.75, py: 0.5, fontSize: 13 } }}
        >
          {shelves.map((one) => (
            <Tab key={one} value={one} label={t(`price.group.${one}`)} />
          ))}
        </Tabs>

        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.25 }}>
          {tiles
            .filter((one) => one.group === shelf)
            .map((one) => {
              const left = wanted(one, wishes)
              const choice = chosen(one, left[0] ?? one.items[0], wishes)
              const count = countOf(one)
              return (
                <ButtonBase
                  key={one.id}
                  onClick={() => {
                    // Straight to one still in the house, if there is any.
                    const first = Math.max(0, one.items.findIndex(({ key }) => !wishes.out.has(key)))
                    setOpen({ tile: one.id, at: first })
                    onLook(one.items[first])
                  }}
                  sx={{ display: 'block', borderRadius: 2, verticalAlign: 'top', alignSelf: 'start', position: 'relative' }}
                >
                  <Box sx={left.length === 0 ? { filter: 'grayscale(1)', opacity: 0.4 } : undefined}>
                    <Picture kind={one.kind} choice={choice} />
                  </Box>
                  {count > 1 && left.length > 0 && (
                    <Typography
                      variant="caption"
                      component="span"
                      sx={{ position: 'absolute', top: 4, right: 4, px: 0.75, borderRadius: 1, bgcolor: 'background.paper' }}
                    >
                      × {left.length}
                    </Typography>
                  )}
                  <Typography variant="caption" component="span" sx={{ display: 'block', mt: 0.5, lineHeight: 1.35 }}>
                    {choice ? L(choice.name) : t(fixtureSpec(one.kind).labelKey)}
                  </Typography>
                  <Typography variant="caption" component="span" color="text.secondary">
                    {left.length === 0 ? t('price.out') : priceOf(choice)}
                  </Typography>
                </ButtonBase>
              )
            })}
        </Box>

        <Stack
          direction="row"
          sx={{ position: 'sticky', bottom: -12, mb: -1.5, pt: 1, pb: 1.5, bgcolor: 'background.paper', alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Box>
            <Typography variant="caption" component="p" color="text.secondary">
              {t('price.all')}
            </Typography>
            <Typography sx={{ fontWeight: 700 }}>{total}</Typography>
          </Box>
          <Button variant="contained" onClick={() => setPicking(false)}>
            {t('dock.done')}
          </Button>
        </Stack>
      </Stack>
    )
  }

  return (
    <Box>
      {estimate ? (
        <>
          <Typography variant="h4" component="p" sx={{ fontWeight: 700 }}>
            {total}
          </Typography>
          <Typography variant="caption" component="p" color="text.secondary">
            {t('price.estimate')}
            {wishes.furnished && items.unpriced > 0 && ` · ${t('price.unpriced', { n: items.unpriced })}`}
          </Typography>
        </>
      ) : (
        <Typography variant="body2" color="text.secondary">
          {t('estimate.unavailable')}
        </Typography>
      )}

      {tiles.length > 0 && (
        <>
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            value={wishes.furnished}
            onChange={(_, next: boolean | null) => next !== null && onWish((was) => ({ ...was, furnished: next }))}
            sx={{ mt: 1.5 }}
          >
            <ToggleButton value={false}>{t('price.bare')}</ToggleButton>
            <ToggleButton value={true}>{t('price.furnished')}</ToggleButton>
          </ToggleButtonGroup>
          {wishes.furnished && (
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mt: 0.5 }}>
              <Typography variant="body2">
                {items.count < items.of
                  ? t('price.some', { n: items.count, of: items.of })
                  : t('price.every', { n: items.of })}
              </Typography>
              <Button size="small" onClick={() => setPicking(true)} endIcon={<ChevronRightIcon />}>
                {t('price.choose')}
              </Button>
            </Stack>
          )}
        </>
      )}

      <Button fullWidth variant="contained" sx={{ mt: 1 }} onClick={onSubmit}>
        {t('price.submit')}
      </Button>
      <Button fullWidth size="small" color="inherit" sx={{ mt: 0.5, color: 'text.secondary' }} aria-expanded={more} onClick={() => setMore(!more)}>
        {t(more ? 'price.less' : 'price.more')}
      </Button>
      <Collapse in={more} unmountOnExit>
        {details}
      </Collapse>
    </Box>
  )
}

/** The model that stands in the house, in the colour of the choice. */
function Picture({ kind, choice }: { kind: ItemTile['kind']; choice?: Choice }) {
  return (
    <Box
      sx={{
        position: 'relative',
        aspectRatio: '1.15',
        borderRadius: 1.5,
        overflow: 'hidden',
        bgcolor: '#D3DED9',
        display: 'grid',
        placeItems: 'center',
        '& > img, & > svg': { width: '100%', height: '100%', objectFit: 'contain' },
      }}
    >
      {choice?.image ? <img src={imageUrl(choice.image)} alt="" /> : <FixturePreview kind={kind} />}
      {choice?.tint && !choice.image && (
        <Box sx={{ position: 'absolute', left: 6, bottom: 6, width: 18, height: 18, borderRadius: '50%', bgcolor: choice.tint, border: '2px solid #fff' }} />
      )}
    </Box>
  )
}
