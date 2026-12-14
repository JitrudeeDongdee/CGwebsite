/**
 * Notifies IndexNow of the site's URLs after a PRODUCTION build, so new/changed
 * pages get crawled sooner. Runs from the "postbuild" script, after `dist/` and
 * its sitemap exist.
 *
 * ⚠️ IndexNow reaches **Bing, Yandex, Seznam and Naver** — NOT Google. Google is
 * not an IndexNow participant and has no equivalent general-purpose submit API
 * (its Indexing API is JobPosting/BroadcastEvent only). Google is reached the way
 * it always was: the sitemap's <lastmod> and Search Console. One POST to
 * api.indexnow.org propagates to every participating engine, so we submit once.
 *
 * ── Safety shape (non-negotiable) ───────────────────────────────────────────
 * This step must NEVER fail or meaningfully slow the build. A missing key, no
 * SITE_URL, a missing sitemap, a network error or a non-2xx response all print a
 * clear one-line notice and **exit 0**. It wraps everything in try/catch and
 * carries no runtime dependencies (plain `fetch`, Node 18+). A deploy that failed
 * *because the pinger failed* would be strictly worse than no pinger.
 *
 * ── When it runs ─────────────────────────────────────────────────────────────
 * Production only, detected the same way scripts/generate-seo-files.mjs does:
 * CF_PAGES_BRANCH / WORKERS_CI_BRANCH === "main". A preview or local build skips
 * with a printed notice (it would otherwise submit the preview host, or nothing).
 * Pass --dry-run to parse + report without POSTing (used in verification).
 *
 * Minor accepted race: Cloudflare publishes `dist/` a few seconds AFTER the build
 * finishes, so at the instant we POST the new pages may not be live yet. IndexNow
 * crawling is delayed by minutes to hours, so the engines fetch well after the
 * deploy is live — this is fine.
 *
 * The key is `public/<key>.txt`, a PUBLIC ownership-verification file by design
 * (not a secret), committed to the repo and deployed to the site root. The two
 * must stay in step: KEY below is the body of that file and half of its name.
 */
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const PRODUCTION_BRANCH = 'main'
const DRY_RUN = process.argv.includes('--dry-run')

/** The IndexNow key — must equal both the body and the stem of public/<key>.txt. */
const KEY = 'a7f3c9e1b4d28650f1e3a9c7d5b20486'

/** Everything runs inside this; any throw is caught and turns into a clean exit 0. */
async function main() {
  // Pages calls it CF_PAGES_BRANCH, Workers Builds calls it WORKERS_CI_BRANCH.
  const branch = process.env.CF_PAGES_BRANCH ?? process.env.WORKERS_CI_BRANCH
  // Only a CI build carries a branch var; a local/GitHub build has none. We only
  // want to ping a real production deploy, so (unlike the SEO script, which treats
  // "no branch" as production) a missing branch here means "not a prod deploy —
  // skip", because there is nowhere public that this build is being deployed to.
  const isProduction = branch === PRODUCTION_BRANCH
  if (!isProduction && !DRY_RUN) {
    console.log(
      `[indexnow] not a production deploy (branch=${branch ?? 'none'}) — skipped. ` +
        'Run `pnpm run indexnow -- --dry-run` to test.',
    )
    return
  }

  // Same origin logic as the SEO script: SITE_URL wins, else the stable
  // <project>.pages.dev derived from CF_PAGES_URL.
  const site = canonicalSite()
  if (!site) {
    console.warn('[indexnow] no SITE_URL and no CF_PAGES_URL — nothing to submit, skipped.')
    return
  }
  const host = new URL(site).host

  const urls = readSitemapUrls(site)
  if (urls.length === 0) {
    console.warn(
      '[indexnow] no sitemap found (dist/sitemap.xml or public/sitemap.xml) or it was empty — skipped.\n' +
        '           The sitemap is written by scripts/generate-seo-files.mjs (prebuild).',
    )
    return
  }

  const keyLocation = `${site}/${KEY}.txt`
  const body = { host, key: KEY, keyLocation, urlList: urls }

  if (DRY_RUN) {
    console.log(
      `[indexnow] DRY RUN — would POST ${urls.length} URL(s) to api.indexnow.org\n` +
        `           host=${host} keyLocation=${keyLocation}\n` +
        `           first: ${urls[0]}\n` +
        `           last:  ${urls[urls.length - 1]}`,
    )
    return
  }

  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
  })
  // 200 = accepted, 202 = accepted (pending key validation). Anything else is a
  // notice, not a failure — we never throw past this point.
  if (res.ok) {
    console.log(`[indexnow] submitted ${urls.length} URL(s) for ${host} → ${res.status}`)
  } else {
    console.warn(`[indexnow] submit returned ${res.status} ${await res.text().catch(() => '')} — ignored.`)
  }
}

/**
 * The canonical origin, mirroring scripts/generate-seo-files.mjs: SITE_URL wins;
 * otherwise CF_PAGES_URL with the per-deployment label stripped on a prod build
 * so we never ping the throwaway `<hash>.<project>.pages.dev` host.
 */
function canonicalSite() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/+$/, '')
  const raw = process.env.CF_PAGES_URL
  if (!raw) return ''
  const url = raw.replace(/\/+$/, '')
  return url.replace(/^(https?:\/\/)[^.]+\.([^.]+\.pages\.dev)$/, '$1$2')
}

/**
 * The URL list, read from the built sitemap (dist/ first, then public/). We parse
 * the <loc> tags rather than rebuilding the route list, so this stays the single
 * source of truth and never drifts from what was actually published. Only URLs on
 * our own host are submitted — IndexNow rejects a list that mixes hosts.
 */
function readSitemapUrls(site) {
  const path = ['dist/sitemap.xml', 'public/sitemap.xml'].map((p) => join(root, p)).find((p) => existsSync(p))
  if (!path) return []
  const xml = readFileSync(path, 'utf8')
  const host = new URL(site).host
  const urls = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].trim())
  return [...new Set(urls)].filter((u) => {
    try {
      return new URL(u).host === host
    } catch {
      return false
    }
  })
}

try {
  await main()
} catch (err) {
  // Best-effort: a thrown error here must not break the build.
  console.warn(`[indexnow] skipped after error: ${err?.message ?? err}`)
}
process.exit(0)
