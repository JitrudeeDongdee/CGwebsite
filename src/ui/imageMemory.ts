/**
 * What the page already knows about its pictures. Two small lookups shared by
 * `SmartImage` and the code that starts the app (`src/boot/`).
 */

/** Pictures that have been on screen, by the URL in `src`. One of these is shown
 *  straight away: fading it in again would read as the page loading twice. */
const shown = new Set<string>()

export const markShown = (src: string) => void shown.add(src)
export const wasShown = (src: string) => shown.has(src)

/**
 * A 16px copy of each cover, as base64 WebP (about 120 characters). It comes with
 * the page, so it is there before the photo is, and it is drawn blurred until the
 * photo arrives. Made at build time by `scripts/prerender.mjs`; a photo uploaded
 * since the last deploy has none and shows the grey shimmer instead.
 */
let previews: Record<string, string> = {}

export const setPreviews = (next: Record<string, string>) => {
  previews = next
}

/** `path` is the catalog path (`portfolio/foo.jpg`), never a resolved URL. */
export function previewFor(path?: string): string | undefined {
  const data = path ? previews[path.replace(/^\/+/, '')] : undefined
  return data ? `data:image/webp;base64,${data}` : undefined
}
