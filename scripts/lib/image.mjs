import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Returns `body` as a JPEG, downscaled to `maxWidth` only when it is wider —
 * `sips -Z` would otherwise UPSCALE a small image, producing a bigger file with
 * no extra detail (measured: a 1066px Facebook preview came back as a 1600px
 * JPEG, 3x the bytes). The format conversion always runs, so a pasted PNG
 * screenshot isn't stored as `.jpg` while actually being a PNG.
 * Falls back to the original bytes wherever sips isn't available.
 */
export function downscaleJpeg(body, maxWidth) {
  const work = mkdtempSync(join(tmpdir(), 'tdd-img-'))
  const raw = join(work, 'raw')
  const out = join(work, 'out.jpg')
  try {
    writeFileSync(raw, body)
    const info = execFileSync('sips', ['-g', 'pixelWidth', raw], { stdio: ['ignore', 'pipe', 'pipe'] }).toString()
    const width = Number(/pixelWidth:\s*(\d+)/.exec(info)?.[1] ?? 0)
    const resize = width > maxWidth ? ['-Z', String(maxWidth)] : []

    execFileSync('sips', [...resize, '-s', 'format', 'jpeg', '-s', 'formatOptions', '82', raw, '--out', out], {
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    return readFileSync(out)
  } catch {
    return body
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

/**
 * The copy of a photo a page loads: WebP, at most `width` wide, and no taller than
 * it is wide (`src/supabase/storage.ts` says why). Never enlarged.
 *
 * Quality 70 looks the same as the JPEG next to it at 1.5x zoom, on a photo full
 * of grit and one of lights at night; 75 and 80 only made bigger files.
 */
export async function webCopy(body, width) {
  const { default: sharp } = await import('sharp')
  // `autoOrient` first: a phone stores a portrait photo as landscape plus a note.
  const { data, info } = await sharp(body).autoOrient().toBuffer({ resolveWithObject: true })
  const w = Math.min(width, info.width)
  const h = Math.min(w, Math.round((w * info.height) / info.width))
  return sharp(data).resize(w, h, { fit: 'cover' }).webp({ quality: 70 }).toBuffer()
}
