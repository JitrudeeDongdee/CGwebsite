import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import Paper from '@mui/material/Paper'
import type { SxProps, Theme } from '@mui/material/styles'
import { nearestFree, othersThan, roomToGrow, settlePanels, type Area } from './panelFit'
import type { FloatingLayout, PanelId, PanelRect } from './useFloatingLayout'

/** One plain style object, not the array or function forms `sx` also takes. */
type Styles = Exclude<SxProps<Theme>, ((theme: Theme) => unknown) | readonly unknown[]>

/** -1 = the left/top edge moves, 1 = the right/bottom edge, 0 = that axis is still. */
type Handle = readonly [-1 | 0 | 1, -1 | 0 | 1]
const HANDLES: Handle[] = [
  [0, -1], [0, 1], [-1, 0], [1, 0],
  [-1, -1], [1, -1], [-1, 1], [1, 1],
]

interface Start {
  handle: Handle | null
  x: number
  y: number
  w: number
  h: number
  cw: number
  ch: number
  rect: PanelRect | undefined
  /** The other menus, which it may not cover. */
  others: Area[]
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

interface FloatingPanelProps {
  id: PanelId
  layout: FloatingLayout
  /** Where it sits, and how large it may get, until the visitor moves it. */
  defaults: Styles
  /** Shut: sizes to its contents and cannot be resized. */
  collapsed?: boolean
  min?: { w: number; h: number }
  /** Floats above the panel without being part of its size. */
  above?: ReactNode
  /** Can style itself on `[data-sized=true] &`, once a size has been chosen. */
  children: ReactNode
}

/**
 * A menu over the drawing that can be dragged by its grip and resized from any
 * edge or corner, never out of the drawing or over another menu. Double-clicking the grip puts it back.
 */
export function FloatingPanel({
  id,
  layout,
  defaults,
  collapsed = false,
  min = { w: 200, h: 140 },
  above,
  children,
}: FloatingPanelProps) {
  const { t } = useTranslation()
  const el = useRef<HTMLDivElement>(null)
  // The gesture in progress. Held here and only handed to the layout on
  // release, so a drag re-renders this panel and not the whole designer.
  const [live, setLive] = useState<PanelRect | null>(null)
  // Refs: read by the same gesture that writes them (see MEMORY.md).
  const start = useRef<(Start & { px: number; py: number }) | null>(null)
  const latest = useRef<PanelRect | null>(null)

  // Kept inside the drawing and off the other menus: after every render, and
  // when the drawing or another menu changes without one here.
  useLayoutEffect(() => {
    const parent = el.current?.offsetParent
    if (parent instanceof HTMLElement) settlePanels(parent)
  })
  useLayoutEffect(() => {
    const parent = el.current?.offsetParent
    if (!(parent instanceof HTMLElement)) return
    const settle = () => settlePanels(parent)
    const sizes = new ResizeObserver(settle)
    const watch = () => {
      sizes.disconnect()
      sizes.observe(parent)
      for (const menu of parent.querySelectorAll('[data-fixed-panel], [data-panel]')) sizes.observe(menu)
    }
    watch()
    const menus = new MutationObserver(watch)
    menus.observe(parent, { childList: true })
    return () => {
      sizes.disconnect()
      menus.disconnect()
    }
  }, [])

  const rect = live ?? layout.rects[id]
  const sized = !collapsed && rect?.w !== undefined

  const snapshot = (handle: Handle | null): Start | null => {
    const node = el.current
    const parent = node?.offsetParent
    if (!node || !(parent instanceof HTMLElement)) return null
    return {
      handle,
      x: node.offsetLeft,
      y: node.offsetTop,
      w: node.offsetWidth,
      h: node.offsetHeight,
      cw: parent.clientWidth,
      ch: parent.clientHeight,
      rect: layout.rects[id],
      others: othersThan(node, parent),
    }
  }

  const resolve = (s: Start, dx: number, dy: number): PanelRect => {
    if (!s.handle) {
      const { x, y } = nearestFree({ x: s.x + dx, y: s.y + dy, w: s.w, h: s.h }, s.others, s.cw, s.ch)
      return { ...s.rect, x, y }
    }
    const [hx, hy] = s.handle
    // Room to grow on the side being pulled; the opposite edge stays put.
    const wanted = Math.max(min.w, s.w + hx * dx)
    const room = roomToGrow(s, s.handle, wanted, s.others, s.cw, s.ch)
    const w = clamp(wanted, Math.min(min.w, room.w), room.w)
    const h = clamp(s.h + hy * dy, Math.min(min.h, room.h), room.h)
    return {
      w,
      h,
      x: hx < 0 ? s.x + s.w - w : s.x,
      y: hy < 0 ? s.y + s.h - h : s.y,
    }
  }

  const finish = () => {
    if (latest.current) layout.place(id, latest.current)
    start.current = null
    latest.current = null
    setLive(null)
  }

  const gesture = (handle: Handle | null) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return
      const s = snapshot(handle)
      if (!s) return
      start.current = { ...s, px: e.clientX, py: e.clientY }
      latest.current = null
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const s = start.current
      if (!s) return
      const dx = e.clientX - s.px
      const dy = e.clientY - s.py
      // A click on the grip is not a move.
      if (!latest.current && Math.hypot(dx, dy) < 3) return
      latest.current = resolve(s, dx, dy)
      setLive(latest.current)
    },
    onPointerUp: finish,
    onPointerCancel: finish,
  })

  const onKeyDown = (e: KeyboardEvent) => {
    const step = {
      ArrowLeft: [-16, 0],
      ArrowRight: [16, 0],
      ArrowUp: [0, -16],
      ArrowDown: [0, 16],
    }[e.key]
    if (!step || (e.shiftKey && collapsed)) return
    const s = snapshot(e.shiftKey ? [step[0] ? 1 : 0, step[1] ? 1 : 0] : null)
    if (!s) return
    e.preventDefault()
    layout.place(id, resolve(s, step[0], step[1]))
  }

  const moved: Styles = rect
    ? {
        left: rect.x,
        top: rect.y,
        right: 'auto',
        bottom: 'auto',
        ...(sized && { width: rect.w, height: rect.h, minWidth: 0, maxWidth: '100%', maxHeight: '100%' }),
      }
    : {}

  return (
    <Box
      ref={el}
      data-panel={id}
      data-sized={sized}
      onPointerDownCapture={() => layout.raise(id)}
      sx={[
        { position: 'absolute', display: 'flex', flexDirection: 'column' },
        defaults,
        moved,
        { zIndex: 3 + layout.order.indexOf(id) },
      ]}
    >
      {above && (
        <Box sx={{ position: 'absolute', bottom: '100%', left: 0, right: 0, pb: 1, pointerEvents: 'none' }}>
          {above}
        </Box>
      )}
      <Paper
        elevation={6}
        sx={{
          display: 'flex',
          flexDirection: 'column',
          flex: '1 1 auto',
          minHeight: 0,
          borderRadius: 2,
          overflow: 'hidden',
        }}
      >
        <Box
          role="button"
          tabIndex={0}
          aria-label={t('panels.move')}
          title={t('panels.move')}
          {...gesture(null)}
          onDoubleClick={() => layout.place(id, null)}
          onKeyDown={onKeyDown}
          sx={{
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: 16,
            cursor: live ? 'grabbing' : 'grab',
            touchAction: 'none',
            bgcolor: 'action.hover',
            '&:hover > span, &:focus-visible > span': { bgcolor: 'primary.main' },
          }}
        >
          <Box
            component="span"
            sx={{
              width: 28,
              height: 4,
              borderRadius: 2,
              bgcolor: 'text.disabled',
            }}
          />
        </Box>
        <Box
          sx={{
            flex: '1 1 auto',
            minHeight: 0,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {children}
        </Box>
      </Paper>

      {!collapsed &&
        HANDLES.map(([hx, hy]) => {
          const corner = hx !== 0 && hy !== 0
          return (
            <Box
              key={`${hx}${hy}`}
              data-handle={`${hx},${hy}`}
              {...gesture([hx, hy])}
              sx={{
                position: 'absolute',
                touchAction: 'none',
                // Mostly outside the panel, clear of its scrollbar and buttons.
                ...(hx === 0 ? { left: 8, right: 8 } : { width: corner ? 14 : 8, [hx < 0 ? 'left' : 'right']: -5 }),
                ...(hy === 0 ? { top: 8, bottom: 8 } : { height: corner ? 14 : 8, [hy < 0 ? 'top' : 'bottom']: -5 }),
                cursor: corner ? (hx === hy ? 'nwse-resize' : 'nesw-resize') : hx ? 'ew-resize' : 'ns-resize',
                // The one corner that shows it can be pulled.
                ...(hx === 1 &&
                  hy === 1 && {
                    borderRight: 3,
                    borderBottom: 3,
                    borderColor: 'text.disabled',
                    borderBottomRightRadius: 10,
                    '&:hover': { borderColor: 'primary.main' },
                  }),
              }}
            />
          )
        })}
    </Box>
  )
}
