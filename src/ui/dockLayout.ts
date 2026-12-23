/**
 * The right-hand side of the designer is shared by the toolbar (top) and the
 * catalogue dock (bottom). These are the two numbers they have to agree on.
 */

/** From `sm` up, a window this short cannot hold the upright toolbar AND the
 *  dock under it, so the bar lies down along the top instead. A phone keeps it
 *  upright: lying down it would run into the plan/3D toggle. */
export const SHORT_SCREEN = '@media (min-width: 600px) and (max-height: 720px)'

/** Height the dock's panel must leave free: site header, the upright toolbar
 *  (~310px) and the gaps round it. */
export const TOOLBAR_CLEARANCE = 400
