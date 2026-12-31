import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import { DOCK_STRIP as STRIP } from './toolbarSpace'

/**
 * The decorate menu's frame on a screen too narrow for `FloatingPanel`: the
 * menu stays docked at the bottom, and its top edge (beside the toolbar also
 * its left edge and that corner) can be pulled.
 */

interface Size {
  w: number
  h: number
}
/** `phone` has the menu across the whole width, `beside` next to the toolbar. */
type Band = 'phone' | 'beside'
type Sizes = Partial<Record<Band, Size>>

/** -1 = that edge is pulled, 0 = that axis is still. The other edges never move. */
type Handle = readonly [-1 | 0, -1 | 0]

const KEY = 'cg:designer-dock-size'
const GAP = 8
const MIN: Record<Band, Size> = { phone: { w: 0, h: 150 }, beside: { w: 240, h: 150 } }

/** On a screen too short for anything else: the categories still show. */
const LEAST = STRIP + 60

const clamp = (value: number, min: number, max: number) => Math.max(Math.min(min, max), Math.min(max, value))

function read(): Sizes {
  const out: Sizes = {}
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Size | undefined> | null
    for (const band of ['phone', 'beside'] as const) {
      const size = saved?.[band]
      if (size && size.w > 0 && size.h > 0 && Number.isFinite(size.w + size.h)) out[band] = { w: size.w, h: size.h }
    }
  } catch {
    /* blocked or corrupt storage: the default size */
  }
  return out
}

/**
 * `want`, cut down to what leaves the view card and the toolbar clear. The
 * toolbar stands against the menu and is pushed along by it, so it is the
 * toolbar that meets the card first.
 */
function fit(frame: HTMLElement, band: Band, want: Size): Size {
  const row = frame.parentElement
  const drawing = row?.offsetParent
  if (!row || !(drawing instanceof HTMLElement)) return want
  const bar = frame.previousElementSibling as HTMLElement | null
  const card = drawing.querySelector<HTMLElement>('[data-fixed-panel]')
  const edge = row.offsetLeft
  const right = drawing.clientWidth - edge
  const bottom = row.offsetTop + row.offsetHeight
  const cardRight = card ? card.offsetLeft + card.offsetWidth + GAP : 0
  const cardBottom = card ? card.offsetTop + card.offsetHeight + GAP : 0
  /** The highest something may reach that starts this far from the left. */
  const top = (left: number) => (left < cardRight ? Math.max(cardBottom, GAP) : GAP)

  if (band === 'phone') {
    const room = Math.min(
      bottom - top(edge),
      bar ? bottom - bar.offsetHeight - GAP - top(right - bar.offsetWidth) : Infinity,
    )
    return { w: right - edge, h: clamp(want.h, MIN.phone.h, Math.max(LEAST, room)) }
  }
  const barLeft = bar && bottom - bar.offsetHeight < cardBottom ? Math.max(edge, cardRight) : edge
  const w = clamp(want.w, MIN.beside.w, right - barLeft - (bar ? bar.offsetWidth + GAP : 0))
  return { w, h: clamp(want.h, MIN.beside.h, Math.max(LEAST, bottom - top(right - w))) }
}

interface DockFrameProps {
  band: Band
  /** Open at its normal size; shut or expanded it lays itself out. */
  sizable: boolean
  /** Can style itself on `[data-sized=true] &`, once its size is set from here. */
  children: ReactNode
}

export function DockFrame({ band, sizable, children }: DockFrameProps) {
  const { t } = useTranslation()
  const el = useRef<HTMLDivElement>(null)
  const [sizes, setSizes] = useState<Sizes>(read)
  // The gesture in progress, handed over on release: a drag re-renders this
  // frame and not the whole menu.
  const [live, setLive] = useState<Size | null>(null)
  // Refs: read by the same gesture that writes them (see MEMORY.md).
  const start = useRef<(Size & { handle: Handle; px: number; py: number }) | null>(null)
  const latest = useRef<Size | null>(null)

  const size = sizable ? (live ?? sizes[band]) : undefined

  // What was chosen is kept; what is shown is what fits right now.
  const settle = useCallback(() => {
    const node = el.current
    if (!node) return
    const put = (now: Size | null) => {
      node.dataset.sized = String(Boolean(now))
      node.style.width = now && band === 'beside' ? `${now.w}px` : ''
      node.style.height = now ? `${now.h}px` : ''
    }
    if (!sizable) return put(null)
    if (size) return put(fit(node, band, size))
    // Its own size, unless the screen is too short for that. Measuring it
    // must not move what has been scrolled to.
    const list = node.firstElementChild?.lastElementChild
    const scrolled = list?.scrollTop ?? 0
    put(null)
    const own = { w: node.offsetWidth, h: node.offsetHeight }
    const room = fit(node, band, own)
    if (room.w < own.w || room.h < own.h) put({ w: Math.min(own.w, room.w), h: Math.min(own.h, room.h) })
    if (list && list.scrollTop !== scrolled) list.scrollTop = scrolled
  }, [band, size, sizable])

  useLayoutEffect(settle)
  useLayoutEffect(() => {
    const row = el.current?.parentElement
    const drawing = row?.offsetParent
    if (!row || !drawing) return
    const watch = new ResizeObserver(settle)
    // The row changes with the toolbar in it, the card with the view.
    for (const node of [drawing, row, drawing.querySelector('[data-fixed-panel]')]) if (node) watch.observe(node)
    return () => watch.disconnect()
  }, [settle])

  const choose = (next: Size | null) => {
    const all = { ...sizes, [band]: next ?? undefined }
    setSizes(all)
    try {
      localStorage.setItem(KEY, JSON.stringify(all))
    } catch {
      /* the size just will not survive a reload */
    }
  }

  const finish = () => {
    if (latest.current) choose(latest.current)
    start.current = null
    latest.current = null
    setLive(null)
  }

  const gesture = (handle: Handle) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      const node = el.current
      // One finger at a time: a second would restart the pull from its own place.
      if (e.button !== 0 || !e.isPrimary || !node) return
      start.current = { handle, w: node.offsetWidth, h: node.offsetHeight, px: e.clientX, py: e.clientY }
      latest.current = null
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const s = start.current
      if (!s || !e.isPrimary || !el.current) return
      const dx = e.clientX - s.px
      const dy = e.clientY - s.py
      // A click on the grip is not a pull.
      if (!latest.current && Math.hypot(dx, dy) < 3) return
      latest.current = fit(el.current, band, { w: s.w + s.handle[0] * dx, h: s.h + s.handle[1] * dy })
      setLive(latest.current)
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onDoubleClick: () => choose(null),
  })

  const onKeyDown = (e: KeyboardEvent) => {
    const step = {
      ArrowUp: [0, 16],
      ArrowDown: [0, -16],
      ArrowLeft: [16, 0],
      ArrowRight: [-16, 0],
    }[e.key]
    const node = el.current
    if (!step || !node || (step[0] && band === 'phone')) return
    e.preventDefault()
    choose(fit(node, band, { w: node.offsetWidth + step[0], h: node.offsetHeight + step[1] }))
  }

  const bar = { position: 'absolute', borderRadius: 2, bgcolor: live ? 'primary.main' : 'text.disabled' } as const
  const lit = { '&:hover > span, &:focus-visible > span': { bgcolor: 'primary.main' } }
  // Each reaches over the gap outside the menu as well, for a finger.
  const reach = GAP + STRIP

  return (
    <Box
      ref={el}
      sx={
        sizable
          ? { position: 'relative', display: 'flex', flexDirection: 'column', flexShrink: 0, width: { xs: '100%', sm: 'auto' } }
          : { display: 'contents' }
      }
    >
      {children}
      {sizable && (
        <>
          <Box
            role="button"
            tabIndex={0}
            aria-label={t('panels.resize')}
            title={t('panels.resize')}
            data-handle="0,-1"
            {...gesture([0, -1])}
            onKeyDown={onKeyDown}
            sx={{ position: 'absolute', top: -GAP, left: 0, right: 0, height: reach, cursor: 'ns-resize', touchAction: 'none', outline: 'none', ...lit }}
          >
            <Box component="span" sx={{ ...bar, width: 36, height: 4, left: 'calc(50% - 18px)', top: GAP + 6 }} />
          </Box>
          {band === 'beside' && (
            <>
              <Box
                data-handle="-1,0"
                title={t('panels.resize')}
                {...gesture([-1, 0])}
                sx={{ position: 'absolute', left: -GAP, top: 0, bottom: 0, width: reach, cursor: 'ew-resize', touchAction: 'none', ...lit }}
              >
                <Box component="span" sx={{ ...bar, width: 4, height: 36, top: 'calc(50% - 18px)', left: GAP + 6 }} />
              </Box>
              <Box
                data-handle="-1,-1"
                title={t('panels.resize')}
                {...gesture([-1, -1])}
                sx={{
                  position: 'absolute',
                  left: -GAP,
                  top: -GAP,
                  width: 40,
                  height: 40,
                  // Not over the first category under it.
                  clipPath: `polygon(0 0, 100% 0, 100% ${reach}px, ${reach}px ${reach}px, ${reach}px 100%, 0 100%)`,
                  cursor: 'nwse-resize',
                  touchAction: 'none',
                  '&:hover > span': { borderColor: 'primary.main' },
                }}
              >
                <Box
                  component="span"
                  sx={{
                    position: 'absolute',
                    left: GAP + 5,
                    top: GAP + 5,
                    width: 12,
                    height: 12,
                    borderTop: 3,
                    borderLeft: 3,
                    borderColor: live ? 'primary.main' : 'text.disabled',
                    borderTopLeftRadius: 6,
                  }}
                />
              </Box>
            </>
          )}
        </>
      )}
    </Box>
  )
}
