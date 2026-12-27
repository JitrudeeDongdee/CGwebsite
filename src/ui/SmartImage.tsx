import { useCallback, useState, type ReactNode } from 'react'
import Box from '@mui/material/Box'
import Skeleton from '@mui/material/Skeleton'
import { markShown, wasShown } from './imageMemory'

/**
 * Put in front of every `sizes`. A phone with a very sharp screen (3x) would work
 * out that it needs the 1600px copy of a photo 390px wide; at that size nobody can
 * tell it from the 960px one, which is less than half the download.
 */
const SHARP_PHONE = '(max-width: 600px) and (min-resolution: 2.5dppx) 80vw'

/**
 * Renders an <img> at `src`, falling back to `fallback` if the file is missing
 * (404 / load error) or no src is given. Real photos are dropped into `public/`
 * under a fixed naming convention (team/ceo.jpg, products/<slug>.jpg,
 * portfolio/<slug>.jpg) and appear automatically — no code change needed.
 *
 * While the bytes are in flight the slot shows `preview`, a blurred miniature of
 * the photo, and the photo fades in over it: blurred, then sharp. Without one it
 * shows a grey shimmer. A picture that has been on screen before is shown at once.
 *
 * On the static page the same fade is done by the rule and script that
 * `scripts/prerender.mjs` puts in the head, so it does not wait for the app.
 */
export function SmartImage({
  src,
  alt = '',
  fallback,
  sx,
  eager = false,
  intrinsicWidth,
  intrinsicHeight,
  srcSet,
  sizes,
  preview,
}: {
  src?: string
  alt?: string
  fallback: ReactNode
  sx?: object
  /** Load immediately instead of lazily — for above-the-fold slots (the hero),
   *  and so a 404 fires its error promptly to trigger a fallback chain. */
  eager?: boolean
  /** Intrinsic size, written to the `width`/`height` ATTRIBUTES (not CSS) so the
   *  browser reserves the right box before the file arrives. CSS still drives
   *  the rendered size — these only give the aspect ratio. */
  intrinsicWidth?: number
  intrinsicHeight?: number
  /** Responsive candidates (e.g. `"<medium> 960w, <full> 1600w"`). `src` stays
   *  the always-valid full URL, so if the browser picks a candidate that 404s,
   *  `onError` still falls back through this component's chain. */
  srcSet?: string
  /** `sizes` for the `srcSet` above — the slot's rendered width per breakpoint. */
  sizes?: string
  /** A tiny data URL of the photo (`previewFor`), drawn blurred until it loads. */
  preview?: string
}) {
  // An absolute URL (Supabase Storage) is used as-is; a bare path is relative
  // to the deployed base, the way files in public/ have always been.
  const base = import.meta.env.BASE_URL
  const full = src ? (/^https?:\/\//i.test(src) ? src : `${base}${src.replace(/^\//, '')}`) : undefined

  // Which address failed, not whether one did: a product's photo arrives after
  // the page, and must be tried even if the stand-in before it was missing.
  const [failed, setFailed] = useState<string>()
  const [seen] = useState(() => full !== undefined && wasShown(full))
  const [loaded, setLoaded] = useState(seen)
  // The preview stays under the photo until the fade is over, then goes.
  const [settled, setSettled] = useState(seen)
  // A new photo in the same slot (another colour or size of a product) starts over.
  const [current, setCurrent] = useState(full)
  if (current !== full) {
    const known = full !== undefined && wasShown(full)
    setCurrent(full)
    setLoaded(known)
    setSettled(known)
  }

  const show = useCallback(() => {
    if (full) markShown(full)
    setLoaded(true)
  }, [full])

  // A cached image is already `complete` before React can attach `onLoad`, so
  // mark it loaded on mount — otherwise it would stay faded out forever.
  const imgRef = useCallback((el: HTMLImageElement | null) => {
    if (el && el.complete && el.naturalWidth > 0) show()
  }, [show])

  if (!full || failed === full) return <>{fallback}</>

  return (
    <Box sx={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      {preview && !settled && (
        <Box
          aria-hidden
          // `style`, not `sx`: a class per photo would copy every one of them
          // into the page's stylesheet.
          style={{ backgroundImage: `url(${preview})` }}
          sx={{
            position: 'absolute', inset: 0, backgroundSize: 'cover', backgroundPosition: 'center',
            // Scaled up because a blur fades out towards its own edges.
            filter: 'blur(12px)', transform: 'scale(1.12)',
          }}
        />
      )}
      {!preview && !loaded && (
        <Skeleton
          variant="rectangular"
          animation="wave"
          sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
        />
      )}
      <Box
        component="img"
        ref={imgRef}
        src={full}
        // Only emit srcSet for an absolute (Storage) src — a bare public/ path
        // has no size variants, and the caller passes the resolved URLs anyway.
        srcSet={srcSet}
        sizes={srcSet ? `${SHARP_PHONE}, ${sizes ?? '100vw'}` : undefined}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        // Attributes, not CSS: with both present the browser computes the aspect
        // ratio and reserves the space before the bytes arrive, so the text below
        // does not jump when the photo lands. `width:100%` in sx still decides how
        // big it actually renders.
        width={intrinsicWidth}
        height={intrinsicHeight}
        // The hero image is what a visitor waits for; everything else can queue.
        fetchPriority={eager ? 'high' : undefined}
        // `sync` for one already on screen, or it blinks out for a frame.
        decoding={seen ? 'sync' : 'async'}
        data-fade=""
        onLoad={show}
        onTransitionEnd={() => setSettled(true)}
        onError={() => setFailed(full)}
        sx={{
          width: '100%', height: '100%', objectFit: 'cover', display: 'block',
          position: 'relative',
          // In the static page a photo is never hidden by its own style: until
          // the app runs there would be nothing to bring it back.
          opacity: loaded || import.meta.env.SSR ? 1 : 0, transition: 'opacity .5s ease',
          ...sx,
        }}
      />
    </Box>
  )
}
