/**
 * Keeps the menus over the drawing inside it and off each other.
 *
 * Works on the elements themselves: a panel's place is partly CSS (its
 * default corner) and partly the visitor's, and only the laid-out result says
 * whether two of them touch.
 */

export interface Area {
  x: number
  y: number
  w: number
  h: number
}

/** On a menu that never moves; the movable ones keep clear of it. */
export const FIXED_PANEL = { 'data-fixed-panel': '' }

const GAP = 8
/** Placed in this order; each keeps clear of the ones before it. */
const PRIORITY = ['dock', 'gallery']
const OWN = ['left', 'top', 'right', 'bottom', 'width', 'height', 'min-width', 'max-width', 'max-height']

const areaOf = (el: HTMLElement): Area => ({
  x: el.offsetLeft,
  y: el.offsetTop,
  w: el.offsetWidth,
  h: el.offsetHeight,
})

const touches = (a: Area, b: Area, gap = 0) =>
  a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

function menus(parent: HTMLElement, selector: string): HTMLElement[] {
  return [...parent.querySelectorAll<HTMLElement>(selector)].filter(
    (el) => el.offsetParent === parent && el.offsetWidth > 0,
  )
}

/** Everything `self` must not cover, where it stands right now. */
export function othersThan(self: HTMLElement, parent: HTMLElement): Area[] {
  return menus(parent, '[data-fixed-panel], [data-panel]')
    .filter((el) => el !== self)
    .map(areaOf)
}

/**
 * The free place nearest to `want`. Shrinks it only when there is no gap
 * large enough anywhere.
 */
export function nearestFree(want: Area, others: Area[], cw: number, ch: number): Area {
  const edges = (size: number, near: (o: Area) => number, far: (o: Area) => number) =>
    [...new Set([0, size, ...others.flatMap((o) => [near(o) - GAP, far(o) + GAP])])]
      .filter((v) => v >= 0 && v <= size)
      .sort((a, b) => a - b)
  const xs = edges(cw, (o) => o.x, (o) => o.x + o.w)
  const ys = edges(ch, (o) => o.y, (o) => o.y + o.h)

  let best: Area | null = null
  let bestKept = 0
  let bestAway = Infinity
  for (const left of xs) {
    for (const right of xs) {
      if (right <= left) continue
      for (const top of ys) {
        for (const bottom of ys) {
          if (bottom <= top) continue
          const w = Math.min(want.w, right - left)
          const h = Math.min(want.h, bottom - top)
          const kept = w * h
          if (kept < bestKept) continue
          const x = clamp(want.x, left, right - w)
          const y = clamp(want.y, top, bottom - h)
          const away = Math.hypot(x - want.x, y - want.y)
          if (kept === bestKept && away >= bestAway) continue
          const room = { x: left, y: top, w: right - left, h: bottom - top }
          if (others.some((o) => touches(room, o))) continue
          best = { x, y, w, h }
          bestKept = kept
          bestAway = away
        }
      }
    }
  }
  return best ?? want
}

/** How far a panel can grow each way before it meets something. */
export function roomToGrow(
  from: Area,
  handle: readonly [number, number],
  width: number,
  others: Area[],
  cw: number,
  ch: number,
): { w: number; h: number } {
  const [hx, hy] = handle
  const right = from.x + from.w
  const bottom = from.y + from.h
  let w = hx < 0 ? right : cw - from.x
  for (const o of others) {
    if (o.y >= bottom || o.y + o.h <= from.y) continue
    if (hx > 0 && o.x >= right) w = Math.min(w, o.x - GAP - from.x)
    if (hx < 0 && o.x + o.w <= from.x) w = Math.min(w, right - o.x - o.w - GAP)
  }
  w = Math.max(w, from.w)
  // The height is limited by what the NEW width would run into.
  const wide = clamp(width, 0, w)
  const x0 = hx < 0 ? right - wide : from.x
  let h = hy < 0 ? bottom : ch - from.y
  for (const o of others) {
    if (o.x >= x0 + wide || o.x + o.w <= x0) continue
    if (hy > 0 && o.y >= bottom) h = Math.min(h, o.y - GAP - from.y)
    if (hy < 0 && o.y + o.h <= from.y) h = Math.min(h, bottom - o.y - o.h - GAP)
  }
  return { w, h: Math.max(h, from.h) }
}

/**
 * Puts every movable panel where its own styles ask, or as near to it as
 * leaves it whole and clear. What it changes is inline and is taken off again
 * first, so a panel goes back by itself once there is room.
 */
export function settlePanels(parent: HTMLElement) {
  const cw = parent.clientWidth
  const ch = parent.clientHeight
  if (!cw || !ch) return
  const panels = menus(parent, '[data-panel]').sort(
    (a, b) => PRIORITY.indexOf(a.dataset.panel ?? '') - PRIORITY.indexOf(b.dataset.panel ?? ''),
  )
  for (const el of panels) for (const name of OWN) el.style.removeProperty(name)

  const taken = menus(parent, '[data-fixed-panel]').map(areaOf)
  for (const [el, want] of panels.map((el) => [el, areaOf(el)] as const)) {
    const inside = want.x >= 0 && want.y >= 0 && want.x + want.w <= cw && want.y + want.h <= ch
    if (inside && !taken.some((o) => touches(want, o))) {
      taken.push(want)
      continue
    }
    const free = nearestFree(want, taken, cw, ch)
    const set = (name: string, value: string) => el.style.setProperty(name, value)
    set('left', `${free.x}px`)
    set('top', `${free.y}px`)
    set('right', 'auto')
    set('bottom', 'auto')
    set('min-width', '0')
    set('max-width', 'none')
    set('max-height', 'none')
    set('width', `${free.w}px`)
    set('height', `${free.h}px`)
    taken.push(free)
  }
}

/**
 * The largest part of the drawing no menu covers. Worked out from the edges of
 * the menus: whatever is largest starts and ends at some of them.
 */
export function clearArea(parent: HTMLElement): Area {
  const [cw, ch] = [parent.clientWidth, parent.clientHeight]
  const taken = [
    ...menus(parent, '[data-fixed-panel], [data-panel]').map(areaOf),
    ...[...parent.querySelectorAll<HTMLElement>('[data-docked]')].map((el) => {
      const [a, b] = [el.getBoundingClientRect(), parent.getBoundingClientRect()]
      return { x: a.x - b.x, y: a.y - b.y, w: a.width, h: a.height }
    }),
  ]
  const xs = [0, cw, ...taken.flatMap((o) => [o.x, o.x + o.w])]
  const ys = [0, ch, ...taken.flatMap((o) => [o.y, o.y + o.h])]
  let best: Area = { x: 0, y: 0, w: cw, h: ch }
  let most = -1
  for (const x of xs) for (const y of ys) for (const right of xs) for (const foot of ys) {
    const area = { x, y, w: right - x, h: foot - y }
    if (area.w <= 0 || area.h <= 0) continue
    // Square room counts for more than a long strip of the same size.
    const score = Math.min(area.w, area.h) ** 2 + area.w * area.h * 0.25
    if (score > most && !taken.some((o) => touches(area, o))) {
      best = area
      most = score
    }
  }
  return best
}
