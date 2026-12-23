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
  scale: number
  row: boolean
  rect: PanelRect | undefined
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

interface FloatingPanelProps {
  id: PanelId
  layout: FloatingLayout
  /** Where it sits, and how large it may get, until the visitor moves it. */
  defaults: Styles
  /**
   * What resizing does. `box`: any width and height, contents reflow (they can
   * style themselves on `[data-sized=true] &`). `scale`: grows as a whole.
   * `strip`: as `scale`, and pulled wider than it is tall it lies down.
   */
  resize: 'box' | 'scale' | 'strip'
  /** `strip` only: lying down by default. */
  row?: boolean
  /** Shut: sizes to its contents and cannot be resized. */
  collapsed?: boolean
  /** Keep a chosen width while shut. */
  keepWidth?: boolean
  min?: { w: number; h: number }
  /** Floats above the panel without being part of its size. */
  above?: ReactNode
  children: ReactNode | ((row: boolean) => ReactNode)
}

/**
 * A menu over the drawing that can be dragged by its grip and resized from any
 * edge or corner. Double-clicking the grip puts it back.
 */
export function FloatingPanel({
  id,
  layout,
  defaults,
  resize,
  row: defaultRow = false,
  collapsed = false,
  keepWidth = false,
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
  const [box, setBox] = useState({ w: 0, h: 0, cw: 0, ch: 0 })

  // Its own size and the drawing's, to keep it on screen when either changes.
  useLayoutEffect(() => {
    const node = el.current
    const parent = node?.offsetParent
    if (!node || !parent) return
    const measure = () =>
      setBox({
        w: node.offsetWidth,
        h: node.offsetHeight,
        cw: parent.clientWidth,
        ch: parent.clientHeight,
      })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    observer.observe(parent)
    return () => observer.disconnect()
  }, [])

  const rect = live ?? layout.rects[id]
  const row = rect?.row ?? defaultRow
  const scale = rect?.scale ?? 1
  const sized = resize === 'box' && !collapsed && rect?.w !== undefined

  const snapshot = (handle: Handle | null): Start | null => {
    const node = el.current
    const parent = node?.offsetParent
    if (!node || !parent) return null
    return {
      handle,
      x: node.offsetLeft,
      y: node.offsetTop,
      w: node.offsetWidth,
      h: node.offsetHeight,
      cw: parent.clientWidth,
      ch: parent.clientHeight,
      scale,
      row,
      rect: layout.rects[id],
    }
  }

  const resolve = (s: Start, dx: number, dy: number): PanelRect => {
    if (!s.handle) {
      return {
        ...s.rect,
        x: clamp(s.x + dx, 0, Math.max(0, s.cw - s.w)),
        y: clamp(s.y + dy, 0, Math.max(0, s.ch - s.h)),
      }
    }
    const [hx, hy] = s.handle
    // Room to grow on the side being pulled; the opposite edge stays put.
    const roomW = hx < 0 ? s.x + s.w : s.cw - s.x
    const roomH = hy < 0 ? s.y + s.h : s.ch - s.y
    let w = s.w + hx * dx
    let h = s.h + hy * dy
    let extra: Partial<PanelRect>
    if (resize === 'box') {
      w = clamp(w, Math.min(min.w, roomW), roomW)
      h = clamp(h, Math.min(min.h, roomH), roomH)
      extra = { w, h }
    } else {
      const natural = { w: s.w / s.scale, h: s.h / s.scale }
      const lying = resize === 'strip' ? w > h : s.row
      const flipped = lying !== s.row
      if (flipped) [natural.w, natural.h] = [natural.h, natural.w]
      const byW = w / natural.w
      const byH = h / natural.h
      // Follow whichever edge is being pulled; once it has turned, its length.
      const wanted = flipped
        ? lying ? byW : byH
        : Math.abs(byW - s.scale) > Math.abs(byH - s.scale) ? byW : byH
      const next = Math.max(0.75, Math.min(2, wanted, s.cw / natural.w, s.ch / natural.h))
      w = natural.w * next
      h = natural.h * next
      extra = { scale: next, row: resize === 'strip' ? lying : undefined }
    }
    return {
      ...extra,
      x: clamp(hx < 0 ? s.x + s.w - w : s.x, 0, Math.max(0, s.cw - w)),
      y: clamp(hy < 0 ? s.y + s.h - h : s.y, 0, Math.max(0, s.ch - h)),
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
        left: live ? rect.x : clamp(rect.x, 0, Math.max(0, box.cw - box.w)),
        top: live ? rect.y : clamp(rect.y, 0, Math.max(0, box.ch - box.h)),
        right: 'auto',
        bottom: 'auto',
        ...(sized && { width: rect.w, height: rect.h, minWidth: 0, maxWidth: '100%', maxHeight: '100%' }),
        ...(collapsed && keepWidth && rect.w && { width: rect.w, maxWidth: '100%' }),
      }
    : {}
  const sideGrip = resize === 'strip' && row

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
          flexDirection: sideGrip ? 'row' : 'column',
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
            ...(sideGrip ? { width: 16 } : { height: 16 }),
            cursor: live ? 'grabbing' : 'grab',
            touchAction: 'none',
            bgcolor: 'action.hover',
            '&:hover > span, &:focus-visible > span': { bgcolor: 'primary.main' },
          }}
        >
          <Box
            component="span"
            sx={{
              ...(sideGrip ? { width: 4, height: 22 } : { width: 28, height: 4 }),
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
            zoom: scale,
          }}
        >
          {typeof children === 'function' ? children(row) : children}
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
