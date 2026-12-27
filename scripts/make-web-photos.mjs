/**
 * Makes the WebP copies that pages load (`web/400|960|1600/<path>`) for photos in
 * the `catalog` bucket that lack one.
 *
 *   pnpm run images:web [--dry-run] [--force]
 *
 * Uploads make their own copies (scripts/lib/storage.mjs, src/admin/client.ts), so
 * this is for photos from before that, one whose copies failed, and one uploaded
 * from Safari, which can only store JPEG copies. Until it runs those still show,
 * from the full-size file. It only ever writes under `web/`, so it is safe to run
 * again at any time.
 *
 * Needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (CLI only — the key bypasses RLS
 * and must never reach the browser).
 */
import { BUCKET, WEB_WIDTHS, credentials, isCopy, putWebCopies, storageConfigured, webPath } from './lib/storage.mjs'

const dryRun = process.argv.includes('--dry-run')
const force = process.argv.includes('--force')

if (!storageConfigured()) {
  console.error('images:web: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set')
  process.exit(1)
}
const { url, key } = credentials()

/** Every object under `prefix`. The list API is per folder, so this walks the tree. */
async function walk(prefix = '') {
  const files = []
  const folders = []
  for (let offset = 0; ; offset += 100) {
    const response = await fetch(`${url}/storage/v1/object/list/${BUCKET}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix, limit: 100, offset, sortBy: { column: 'name', order: 'asc' } }),
    })
    if (!response.ok) throw new Error(`list ${prefix} failed: ${response.status} ${await response.text()}`)
    const page = await response.json()
    for (const entry of page) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name
      // A folder has no id; a real object does.
      if (entry.id) files.push({ path, type: entry.metadata?.mimetype })
      else if (path !== 'thumbs' && path !== 'medium') folders.push(path)
    }
    if (page.length < 100) break
  }
  return [...files, ...(await Promise.all(folders.map(walk))).flat()]
}

const all = await walk()
const done = new Set(all.filter((o) => o.path.startsWith('web/') && o.type === 'image/webp').map((o) => o.path))
const photos = all.map((o) => o.path).filter((path) => !isCopy(path) && /\.(jpe?g|png|webp|avif)$/i.test(path))
const queue = photos
  .map((path) => ({ path, widths: WEB_WIDTHS.filter((width) => force || !done.has(webPath(path, width))) }))
  .filter(({ widths }) => widths.length > 0)
console.log(`images:web: ${photos.length} photos, ${queue.length} need copies`)

let made = 0
let failed = 0
let before = 0
let after = 0
async function worker() {
  for (let job = queue.shift(); job; job = queue.shift()) {
    if (dryRun) {
      console.log(`  would make ${job.widths.join(', ')} of ${job.path}`)
      continue
    }
    try {
      const response = await fetch(`${url}/storage/v1/object/public/${BUCKET}/${job.path}`)
      if (!response.ok) throw new Error(`download ${response.status}`)
      const body = Buffer.from(await response.arrayBuffer())
      after += await putWebCopies(job.path, body, job.widths)
      before += body.length
      made += 1
    } catch (e) {
      console.warn(`  ! ${job.path}: ${e.message}`)
      failed += 1
    }
  }
}
await Promise.all(Array.from({ length: 6 }, worker))

const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1)
if (!dryRun) console.log(`images:web: ${made} done, ${failed} failed (${mb(before)} MB of photos, ${mb(after)} MB of copies)`)
if (failed > 0) process.exitCode = 1
