import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import Paper from '@mui/material/Paper'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined'
import HomeWorkIcon from '@mui/icons-material/HomeWork'
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp'
import { PLAN_TEMPLATES, templateFloors } from '../drawing/templates'
import { DEFAULT_FINISH, styleOf, type HouseFinish } from '../drawing/houseStyle'
import { formatCurrency } from '../pricing/estimate'
import { estimateHouse } from '../pricing/house'
import { loadPriceConfig } from '../pricing/config'
import type { MaterialGrade } from '../pricing/types'
import type { DrawingState } from '../drawing/types'
import { parsePlanFile } from '../drawing/planFile'
import { FloatingPanel } from './FloatingPanel'
import { FIXED_PANEL } from './panelFit'
import { RailButton } from './RailButton'
import type { FloatingLayout } from './useFloatingLayout'
import { PlanSearch } from './PlanSearch'
import { NO_FILTER, matchesPlan } from './planFilter'
import { planFacts, type PlanFacts } from '../drawing/planFacts'
import { IsoThumbnail } from './ItemPreview'
import { useNavigate, useParams } from 'react-router-dom'
import { planRepository } from '../plans/localStorageRepository'

interface GalleryPlan {
  key: string
  name: string
  /** i18n key for built-in templates; a literal name for custom files. */
  translate: boolean
  width?: number
  depth?: number
  /** Ground floor — what the card's thumbnail shows. */
  state: DrawingState
  /** Every storey. */
  floors?: DrawingState[]
  /**
   * Set on a plan this browser has saved. Clicking it OPENS it by URL rather
   * than loading it into the current editor, so the address bar always says
   * which plan is on screen.
   */
  savedId?: string
  /** A picture of the finished house. A plan somebody saved has none. */
  photo?: string
  /** Built-in plans can also carry the finishes they are meant to wear. */
  finish?: HouseFinish
}

/** Leaves the dock its place in the other corner. */
const CORNER_WIDTH = 'min(480px, calc(100% - 411px))'

interface PlanGalleryProps {
  /** Every storey of the plan on screen. */
  currentFloors: DrawingState[]
  onLoadPlan: (floors: DrawingState | DrawingState[], finish?: HouseFinish) => void
  /** A saved plan was picked; its own address loads it. */
  onOpenSaved?: () => void
  /** Set when there is room for a movable panel, bottom left, rather than a bar. */
  layout?: FloatingLayout
  /** The drawing hints, which keep clear of the panel in the bottom-left corner. */
  hint?: ReactNode
  /** The one the price menu is on, so the two never disagree. */
  grade: MaterialGrade
  /** Opens the form for sending a photo of a house instead of picking one. */
  onSendPhoto: () => void
}

/**
 * How much of the gallery is showing.
 *
 * In the corner it is open (`full`) or shut, and starts open unless the address
 * names a house. On a screen too narrow for that it is a slim bar along the
 * bottom and the plans open OVER the drawing: a click (or a drag up) shows one
 * row, a further drag up the full grid. That one starts shut, since open it covers the toolbar and the dock.
 * Both close once a plan is picked.
 */
type GalleryView = 'hidden' | 'row' | 'full'
const VIEW_ORDER: GalleryView[] = ['hidden', 'row', 'full']
/** Pixels of drag that move it one step. */
const DRAG_STEP = 44

const photoOf = (id: string) => `${import.meta.env.BASE_URL}plans/previews/${id}.webp`

function PlanCard({
  plan,
  label,
  style,
  facts,
  price,
  onClick,
}: {
  plan: GalleryPlan
  label: string
  /** The house style, written in front of the name. */
  style: string
  facts: PlanFacts
  /** Null for a plan with no room closed yet. */
  price: number | null
  onClick: () => void
}) {
  const { t, i18n } = useTranslation()
  /** Newly added plans have no picture until the script is run. */
  const [noPhoto, setNoPhoto] = useState(false)
  return (
    <ButtonBase
      onClick={onClick}
      focusRipple
      sx={{
        flexShrink: 0,
        width: 148,
        borderRadius: 1,
        border: 1,
        borderColor: 'divider',
        p: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        gap: 0.5,
        transition: 'border-color 120ms',
        '&:hover': { borderColor: 'primary.main' },
      }}
    >
      <Box
        sx={{
          aspectRatio: '3 / 2',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: 'action.hover',
          borderRadius: 1,
        }}
      >
        {plan.photo && !noPhoto ? (
          <Box
            component="img"
            src={plan.photo}
            alt=""
            width={480}
            height={320}
            loading="lazy"
            decoding="async"
            onError={() => setNoPhoto(true)}
            sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        ) : (
          <IsoThumbnail state={plan.state} size={78} finish={plan.finish} storeys={plan.floors?.length} />
        )}
      </Box>
      <Typography
        variant="body2"
        title={`${style} · ${label}`}
        sx={{
          fontWeight: 500,
          lineHeight: 1.5,
          // Two lines, kept whether or not both are used so a row lines up.
          // Short of three, or the tone marks of the third would show.
          height: '2.95em',
          overflow: 'hidden',
          overflowWrap: 'anywhere',
          textWrap: 'balance',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
        }}
      >
        <Box component="span" sx={{ color: 'primary.main', fontWeight: 700 }}>
          {style}
        </Box>
        {'\u00a0· '}
        {label}
      </Typography>
      <Typography variant="body2" noWrap sx={{ fontWeight: 700, lineHeight: 1.4 }}>
        {price === null ? '\u00a0' : formatCurrency(price, 'THB', i18n.resolvedLanguage === 'th' ? 'th-TH' : 'en-US')}
      </Typography>
      <Typography variant="caption" color="text.secondary" noWrap sx={{ lineHeight: 1.4 }}>
        {price === null ? '\u00a0' : t('gallery.priceNote')}
      </Typography>
      <Typography variant="caption" color="text.secondary" noWrap sx={{ lineHeight: 1.4 }}>
        {[
          facts.bedrooms > 0 && t('gallery.cardBedrooms', { count: facts.bedrooms }),
          facts.bathrooms > 0 && t('gallery.cardBathrooms', { count: facts.bathrooms }),
        ]
          .filter(Boolean)
          .join(' · ') || '\u00a0'}
      </Typography>
      <Typography variant="caption" color="text.secondary" noWrap sx={{ lineHeight: 1.4 }}>
        {[
          t('gallery.nStoreys', { count: facts.storeys }),
          facts.people > 0 && t('gallery.nPeople', { count: facts.people }),
        ]
          .filter(Boolean)
          .join(' · ')}
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.4 }}>
        {plan.width && plan.depth ? `${plan.width}×${plan.depth} m` : '\u00a0'}
      </Typography>
    </ButtonBase>
  )
}

export function PlanGallery({ currentFloors, onLoadPlan, onOpenSaved, layout, hint, grade, onSendPhoto }: PlanGalleryProps) {
  const { t } = useTranslation()
  const corner = layout !== undefined
  const navigate = useNavigate()
  const [customPlans, setCustomPlans] = useState<GalleryPlan[]>([])
  const [savedPlans, setSavedPlans] = useState<GalleryPlan[]>([])
  // Sent here to look at one house (`/design/t/<id>`): nothing over it.
  const { templateId } = useParams()
  const [view, setView] = useState<GalleryView>(corner && !templateId ? 'full' : 'hidden')

  // The gesture's own bookkeeping. Refs, not state: these are read inside
  // pointer handlers during the same gesture that writes them, and a state
  // update is not visible to the event that follows it (see MEMORY.md).
  const dragFrom = useRef<number | null>(null)
  const dragged = useRef(false)
  // The current step, readable mid-gesture for the same reason: two moves can
  // land before React re-renders, and both would otherwise read the old value.
  const viewRef = useRef(view)
  viewRef.current = view

  const step = (direction: 1 | -1) => {
    const at = VIEW_ORDER.indexOf(viewRef.current)
    const next = VIEW_ORDER[Math.min(VIEW_ORDER.length - 1, Math.max(0, at + direction))]
    if (next === viewRef.current) return
    viewRef.current = next
    setView(next)
  }

  const builtInPlans = useMemo<GalleryPlan[]>(
    () =>
      PLAN_TEMPLATES.map((template) => ({
        key: template.id,
        name: template.nameKey,
        translate: true,
        width: template.width,
        depth: template.depth,
        state: template.build(),
        floors: templateFloors(template),
        finish: template.finish,
        photo: photoOf(template.id),
      })),
    [],
  )

  // The plans this browser has saved. Reloaded whenever the gallery mounts,
  // which covers coming back to the editor after saving one.
  useEffect(() => {
    let cancelled = false
    void planRepository
      .list()
      .then((plans) => {
        if (cancelled) return
        setSavedPlans(
          plans.map((plan) => ({
            key: `saved:${plan.id}`,
            name: plan.name,
            translate: false,
            state: plan.floors[0],
            floors: plan.floors,
            savedId: plan.id,
            // Saved with the 3D options, the finish among them.
            finish: plan.options as HouseFinish | undefined,
          })),
        )
      })
      .catch(() => {
        /* blocked site data — the built-in plans still show */
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Drop-in plans: whatever the team lists in public/plans/manifest.json.
  // Fetched at runtime so files can be added without a rebuild.
  useEffect(() => {
    let cancelled = false
    const base = import.meta.env.BASE_URL
    fetch(`${base}plans/manifest.json`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('no manifest'))))
      .then(async (files: unknown) => {
        if (!Array.isArray(files)) return
        const loaded = await Promise.all(
          files
            .filter((f): f is string => typeof f === 'string')
            .map(async (file) => {
              try {
                const res = await fetch(`${base}plans/${file}`)
                if (!res.ok) return null
                const plan = parsePlanFile(await res.json(), file.replace(/\.json$/i, ''))
                const gp: GalleryPlan = {
                  key: `custom:${file}`,
                  name: plan.name,
                  translate: false,
                  width: plan.width,
                  depth: plan.depth,
                  state: plan.state,
                  floors: plan.floors,
                  photo: photoOf(file.replace(/\.json$/i, '')),
                }
                return gp
              } catch {
                return null
              }
            }),
        )
        if (!cancelled) setCustomPlans(loaded.filter((p): p is GalleryPlan => p !== null))
      })
      .catch(() => {
        /* no manifest / offline — the built-in plans still show. */
      })
    return () => {
      cancelled = true
    }
  }, [])

  const [filter, setFilter] = useState(NO_FILTER)
  const prices = useMemo(() => loadPriceConfig(), [])
  const plans = useMemo(
    () =>
      [...savedPlans, ...customPlans, ...builtInPlans].map((plan) => ({
        plan,
        style: styleOf(plan.finish),
        facts: planFacts(plan.floors ?? [plan.state]),
        price: estimateHouse(plan.floors ?? [plan.state], grade, prices)?.total ?? null,
      })),
    [savedPlans, customPlans, builtInPlans, grade, prices],
  )
  const counts = (of: (facts: PlanFacts) => number) =>
    [...new Set(plans.map(({ facts }) => of(facts)))].sort((a, b) => a - b)
  const search = (
    <PlanSearch
      value={filter}
      onChange={setFilter}
      styles={[...new Set(plans.map(({ style }) => style))]}
      bedrooms={counts((facts) => facts.bedrooms)}
      people={counts((facts) => facts.people).filter((n) => n > 0)}
    />
  )
  const sendPhoto = (
    <Button
      size="small"
      variant="outlined"
      startIcon={<AddPhotoAlternateOutlinedIcon />}
      onClick={onSendPhoto}
      sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
    >
      {t('request.short')}
    </Button>
  )
  const found = plans.filter(({ plan, style, facts }) =>
    matchesPlan(filter, {
      style,
      facts,
      words: [
        t('gallery.words', {
          style: t(`houseStyle.${style}`),
          name: plan.translate ? t(plan.name) : plan.name,
          storeys: facts.storeys,
        }),
        facts.bedrooms > 0 && t('gallery.wordsBedrooms', { count: facts.bedrooms }),
        facts.bathrooms > 0 && t('gallery.wordsBathrooms', { count: facts.bathrooms }),
        facts.people > 0 && t('gallery.wordsPeople', { count: facts.people }),
      ]
        .filter(Boolean)
        .join(' '),
    }),
  )

  const cards = found.length === 0 ? (
    <Typography
      variant="body2"
      color="text.secondary"
      role="status"
      sx={{ gridColumn: '1 / -1', py: 3, textAlign: 'center' }}
    >
      {t('gallery.none')}
    </Typography>
  ) : found.map(({ plan, style, facts, price }) => (
    <PlanCard
      key={plan.key}
      plan={plan}
      label={plan.translate ? t(plan.name) : plan.name}
      style={t(`houseStyle.${style}`)}
      facts={facts}
      price={price}
      onClick={() => {
        // Open, it would sit over the plan just picked.
        setView('hidden')
        if (plan.savedId) {
          onOpenSaved?.()
          navigate(`/design/${plan.savedId}`)
        }
        else onLoadPlan(plan.floors ?? plan.state, plan.finish ?? DEFAULT_FINISH)
      }}
    />
  ))

  if (layout) {
    // Shut, it is one icon in the corner, wherever the open panel was put: the
    // panel's own place is remembered for when it opens again.
    if (view === 'hidden') {
      return (
        <Box
          {...FIXED_PANEL}
          sx={{
            position: 'absolute',
            left: 12,
            bottom: 12,
            zIndex: 5, // like the fixed menus, so no panel can bury it
          }}
        >
          {hint && (
            <Box
              sx={{
                position: 'absolute',
                bottom: '100%',
                left: 0,
                // Of the window: a % here would be of the icon.
                width: 'min(480px, calc(100vw - 411px))',
                pb: 1,
                pointerEvents: 'none',
              }}
            >
              {hint}
            </Box>
          )}
          <Paper
            elevation={6}
            sx={{ borderRadius: 2, overflow: 'hidden' }}
          >
            <Box sx={{ p: 0.5, bgcolor: 'action.hover' }}>
              <RailButton
                label={t('gallery.title')}
                text={t('gallery.short')}
                Icon={HomeWorkIcon}
                expanded={false}
                tip="right"
                onClick={() => {
                  layout.raise('gallery')
                  setView('full')
                }}
              />
              <RailButton
                label={t('request.open')}
                text={t('request.short')}
                Icon={AddPhotoAlternateOutlinedIcon}
                tip="right"
                onClick={onSendPhoto}
              />
            </Box>
          </Paper>
        </Box>
      )
    }

    const moved = layout.rects.gallery !== undefined
    // Over an open panel the hints would run across the drawing, so there they
    // only show while the sheet is empty.
    const empty = currentFloors.every((floor) => floor.walls.length === 0)
    return (
      <>
      {moved && hint && (
        <Box sx={{ position: 'absolute', bottom: 16, left: 16, maxWidth: '55%', pointerEvents: 'none' }}>
          {hint}
        </Box>
      )}
      <FloatingPanel
        id="gallery"
        layout={layout}
        defaults={{
          left: 12,
          bottom: 12,
          width: CORNER_WIDTH,
          // Never up into the storey buttons.
          maxHeight: 'min(520px, 62vh, calc(100vh - 245px))',
        }}
        above={
          !moved && empty && hint && (
            // No room for both between the storey buttons and the panel.
            <Box sx={{ '@media (max-height: 790px)': { display: 'none' } }}>{hint}</Box>
          )
        }
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, flexShrink: 0 }}>
          <ButtonBase
            aria-label={t('gallery.title')}
            aria-expanded
            onClick={() => setView('hidden')}
            sx={{ flexGrow: 1, minWidth: 0, height: 44, gap: 1, justifyContent: 'flex-start' }}
          >
            <KeyboardArrowUpIcon
              fontSize="small"
              color="action"
              sx={{ transform: 'rotate(180deg)' }}
            />
            <Typography variant="subtitle2" noWrap>
              {t('gallery.title')}
            </Typography>
          </ButtonBase>
          {sendPhoto}
        </Box>
        <Box sx={{ px: 1.5, pb: 1, flexShrink: 0 }}>{search}</Box>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(132px, 1fr))', // the rooms on one line
            gap: 1,
            px: 1.5,
            pb: 1.5,
            minHeight: 0,
            overflowY: 'auto',
            // Doubled to outrank the card's own fixed width.
            '&& > *': { width: '100%', minWidth: 0 },
          }}
        >
          {cards}
        </Box>
      </FloatingPanel>
      </>
    )
  }

  return (
    <Paper
      elevation={0}
      square
      sx={{
        position: 'relative',
        zIndex: 4, // over the toolbar and the dock when open
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        px: { xs: 1, sm: 2 },
        borderTop: 1,
        borderColor: 'divider',
      }}
    >
      {/* The handle: click to open or close, drag for the steps between. */}
      <ButtonBase
        aria-label={t('gallery.title')}
        aria-expanded={view !== 'hidden'}
        onPointerDown={(e) => {
          dragFrom.current = e.clientY
          dragged.current = false
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (dragFrom.current === null) return
          const dy = dragFrom.current - e.clientY // positive = dragged upward
          if (Math.abs(dy) < DRAG_STEP) return
          dragged.current = true
          step(dy > 0 ? 1 : -1)
          dragFrom.current = e.clientY // re-anchor, so a long drag keeps stepping
        }}
        onPointerUp={() => {
          dragFrom.current = null
        }}
        onPointerCancel={() => {
          dragFrom.current = null
        }}
        onClick={(e) => {
          // A drag already acted. `detail` is 0 for a keyboard press, which
          // never has a drag before it.
          if (dragged.current && e.detail !== 0) return
          setView(view === 'hidden' ? 'row' : 'hidden')
        }}
        sx={{
          flexGrow: 1,
          minWidth: 0,
          height: 40,
          gap: 1,
          justifyContent: 'flex-start',
          touchAction: 'none', // the browser would take the drag for itself
        }}
      >
        <KeyboardArrowUpIcon
          fontSize="small"
          color="action"
          sx={{ transform: view === 'hidden' ? 'none' : 'rotate(180deg)', transition: 'transform 120ms' }}
        />
        <Typography variant="subtitle2" noWrap>
          {t('gallery.title')}
        </Typography>
        <Typography
          variant="caption"
          color="text.secondary"
          noWrap
          sx={{ display: { xs: 'none', md: 'block' } }}
        >
          {view === 'hidden' ? t('gallery.hiddenHint') : t('gallery.hint')}
        </Typography>
      </ButtonBase>
      {sendPhoto}

      {view !== 'hidden' && (
        <Paper
          elevation={8}
          square
          sx={{ position: 'absolute', left: 0, right: 0, bottom: '100%', px: 2, py: 1.5 }}
        >
          <Box sx={{ mb: 1.5, maxWidth: 480 }}>{search}</Box>
          <Box
            sx={{
              display: 'flex',
              gap: 1.5,
              // One row that scrolls sideways, or every plan at once. The
              // cards keep their own width, so they match in both.
              ...(view === 'full'
                ? { flexWrap: 'wrap', maxHeight: '60vh', overflowY: 'auto' }
                : { overflowX: 'auto', pb: 1, '::-webkit-scrollbar': { height: 8 } }),
            }}
          >
            {cards}
          </Box>
        </Paper>
      )}
    </Paper>
  )
}
