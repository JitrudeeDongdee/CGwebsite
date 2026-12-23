import { useCallback, useState } from 'react'

export type PanelId = 'view' | 'gallery' | 'toolbar' | 'dock'

/**
 * Where a visitor has put a panel, in pixels from the drawing's top-left.
 * A field left out keeps the panel's own default, so a panel that has only
 * been moved still sizes itself to its contents.
 */
export interface PanelRect {
  x: number
  y: number
  w?: number
  h?: number
  /** For panels of buttons, which grow as a whole rather than reflow. */
  scale?: number
  /** The toolbar lying down instead of standing up. */
  row?: boolean
}

type Rects = Partial<Record<PanelId, PanelRect>>

const KEY = 'cg:designer-panels'
const IDS: PanelId[] = ['view', 'gallery', 'toolbar', 'dock']

const size = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined

function read(): Rects {
  const out: Rects = {}
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown> | null
    for (const id of IDS) {
      const rect = saved?.[id] as Record<string, unknown> | undefined
      if (!rect || !Number.isFinite(rect.x) || !Number.isFinite(rect.y)) continue
      const scale = size(rect.scale)
      out[id] = {
        x: rect.x as number,
        y: rect.y as number,
        w: size(rect.w),
        h: size(rect.h),
        scale: scale && Math.min(2, Math.max(0.75, scale)),
        row: typeof rect.row === 'boolean' ? rect.row : undefined,
      }
    }
  } catch {
    /* blocked or corrupt storage — the default layout */
  }
  return out
}

/** The designer's panel layout, remembered per browser. */
export function useFloatingLayout() {
  const [rects, setRects] = useState<Rects>(read)
  /** Back to front, by when each was last touched. */
  const [order, setOrder] = useState<PanelId[]>(IDS)

  const save = useCallback((change: (current: Rects) => Rects) => {
    setRects((current) => {
      const next = change(current)
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        /* the layout just will not survive a reload */
      }
      return next
    })
  }, [])

  const place = useCallback(
    (id: PanelId, rect: PanelRect | null) =>
      save((current) => ({ ...current, [id]: rect ?? undefined })),
    [save],
  )
  const reset = useCallback(() => save(() => ({})), [save])

  const raise = useCallback(
    (id: PanelId) =>
      setOrder((current) =>
        current[current.length - 1] === id ? current : [...current.filter((x) => x !== id), id],
      ),
    [],
  )

  return { rects, order, raise, place, reset, customised: IDS.some((id) => rects[id]) }
}

export type FloatingLayout = ReturnType<typeof useFloatingLayout>
