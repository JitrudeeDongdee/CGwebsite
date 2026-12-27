import { supabase } from './client'

/**
 * Where catalog images live once Supabase is configured: a public bucket, so a
 * plain <img src> works with no signing and no request per image.
 * Created by supabase/migrations/20260907090000_catalog_storage.sql.
 */
export const CATALOG_BUCKET = 'catalog'

/**
 * Resolves an image path to a URL the browser can load.
 *
 * The SAME relative path (`portfolio/ban-chaiyaphum-2f.jpg`) works in both
 * worlds: it's a key in the Storage bucket when Supabase is configured, and a
 * file under `public/` when it isn't. That keeps a fresh checkout, CI and a
 * preview build rendering without any Supabase project at all — the seed
 * catalog and the committed images just keep working.
 *
 * An absolute URL is passed through untouched, so a row can point anywhere.
 * Anything missing returns undefined and `SmartImage` shows its placeholder.
 */
export function imageUrl(path?: string): string | undefined {
  if (!path) return undefined
  if (/^https?:\/\//i.test(path)) return path

  const clean = path.replace(/^\/+/, '')
  if (!supabase) return `${import.meta.env.BASE_URL}${clean}`

  return supabase.storage.from(CATALOG_BUCKET).getPublicUrl(clean).data.publicUrl
}

/**
 * The copies of a photo that pages load, at `web/<width>/<path>`:
 * `portfolio/foo.jpg` -> `web/960/portfolio/foo.jpg`.
 *
 * They are WebP, about a third of the JPEG they come from. The name keeps the
 * photo's own extension, so a copy can be found from the path alone; the real
 * format is the object's Content-Type (JPEG where the browser that uploaded it
 * cannot write WebP).
 *
 * Every copy is cropped to at most a square, around the centre. All slots that
 * show one are wider than tall and use `object-fit: cover`, so the rest of a tall
 * phone photo was downloaded and never seen. For the whole picture, use `imageUrl`.
 *
 * ⚠️ The same rule is implemented for the CLI in `scripts/lib/storage.mjs`
 * (scripts are plain .mjs and cannot import this module). Change both.
 */
export const WEB_WIDTHS = [400, 960, 1600] as const
export type WebWidth = (typeof WEB_WIDTHS)[number]

/** Where the copy of `path` lives, or undefined for somebody else's image. */
export function webPath(path: string | undefined, width: WebWidth): string | undefined {
  if (!path || /^https?:\/\//i.test(path)) return undefined
  return `web/${width}/${path.replace(/^\/+/, '')}`
}

/**
 * Everything made from an upload, for deleting along with it. `thumbs/` and
 * `medium/` are the JPEG copies written until December 2026; nothing reads them.
 */
export function copiesOf(path: string): string[] {
  const clean = path.replace(/^\/+/, '')
  return [...WEB_WIDTHS.map((width) => `web/${width}/${clean}`), `thumbs/${clean}`, `medium/${clean}`]
}

/**
 * URL of the 400px copy, for card-sized slots.
 *
 * Storage answers 404 for a copy that was never made rather than serving the
 * original, so **every caller must handle the error** and swap in
 * `imageUrl(path)`. `pnpm run images:web` makes the missing ones.
 */
export function thumbUrl(path?: string): string | undefined {
  return imageUrl(webPath(path, 400) ?? path)
}

/**
 * The copies of a photo as a `srcset`, for a slot whose width changes a lot
 * between a phone and a desktop. The browser picks; `src` must stay the full
 * file, which always exists.
 */
export function photoSrcSet(path?: string): string | undefined {
  if (!webPath(path, 400)) return undefined
  return WEB_WIDTHS.map((width) => `${imageUrl(webPath(path, width))} ${width}w`).join(', ')
}

/**
 * Certificate scans and PDFs (see the company_info migration). Separate from
 * `catalog` because that bucket only accepts images.
 */
export const DOCUMENTS_BUCKET = 'documents'

/** Public URL of a file in the documents bucket, or undefined without Supabase. */
export function documentUrl(path: string): string | undefined {
  if (!path) return undefined
  if (/^https?:\/\//i.test(path)) return path
  return supabase?.storage.from(DOCUMENTS_BUCKET).getPublicUrl(path.replace(/^\/+/, '')).data.publicUrl
}
