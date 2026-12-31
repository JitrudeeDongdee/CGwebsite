/**
 * The room the fixed toolbar takes on a wide screen, so that what sits under
 * or beside it can keep clear. Pixels, floor buttons included at their most
 * (two storeys); the drawing starts 49px down, under the site header.
 */
export const TOOLBAR = {
  /** Shorter than this and it lies down. */
  short: '(max-height: 825px)',
  /** Slides down from the top edge once the dock below has its full height. */
  top: 'clamp(12px, calc(100vh - 892px), 47px)',
  /** What is left for the dock under it, standing and lying. */
  dockUnderStanding: 'calc(100vh - 474px)',
  dockUnderLying: 'calc(100vh - 170px)',
  /** Clear of it from the right edge, and from the top when it lies down. */
  beside: 100,
  under: 109,
} as const

/** The strips inside a docked menu that its resize grips are drawn on. */
export const DOCK_STRIP = 16
