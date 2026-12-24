/**
 * Cloudflare Pages middleware — runs before every request to this project.
 * It does three things: the host redirect below, a real 404 for a missing
 * /assets/ or /textures/ file (see `isHtml`), and a long cache for bundles.
 *
 * Consolidates SEO onto the custom domain: a visit to the PRODUCTION pages.dev
 * host is 301-redirected to thaidongdee.com (same path + query), so Google
 * doesn't index two copies of the site competing with each other.
 *
 * Why here and not a Cloudflare Redirect Rule: Redirect/Bulk rules only apply to
 * a zone you own (thaidongdee.com). `*.pages.dev` is Cloudflare's own zone, so
 * the only place that can 301 it is the Pages app itself — this middleware.
 *
 * Deliberately matches ONLY the exact production host `thai-dd.pages.dev`:
 * preview deployments (`<hash>.thai-dd.pages.dev`, `<branch>.thai-dd.pages.dev`)
 * must keep working on pages.dev for testing, and the custom domain passes
 * straight through.
 */

const PRODUCTION_PAGES_HOST = 'thai-dd.pages.dev'
const CANONICAL_HOST = 'thaidongdee.com'

/**
 * Nothing under /assets/ or /textures/ is a page, so HTML there is the `/* /index.html 200`
 * rule in _redirects answering for a file this deployment does not have. That
 * happens for a moment during every deploy, when the new page names a bundle the
 * answering edge has not received. Passed through, the browser caches that HTML
 * as the script for hours and the site stays blank, so it is a 404 instead, and
 * never stored: the next reload asks again.
 */
const isHtml = (response: Response) =>
  (response.headers.get('content-type') ?? '').includes('text/html')

/** Folders of files, never pages. */
const FILE_FOLDERS = ['/assets/', '/textures/']

type Ctx = { request: Request; next: () => Promise<Response> }

export const onRequest = async (context: Ctx): Promise<Response> => {
  const url = new URL(context.request.url)
  if (url.hostname === PRODUCTION_PAGES_HOST) {
    url.hostname = CANONICAL_HOST
    url.protocol = 'https:'
    url.port = ''
    return Response.redirect(url.toString(), 301)
  }
  const response = await context.next()
  if (FILE_FOLDERS.some((folder) => url.pathname.startsWith(folder)) && isHtml(response)) {
    return new Response('Not found', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }
  // A bundle's name is a hash of its content, so it can never change. The host's
  // default made every returning visitor ask again about ~40 files after 4 hours.
  // Set here rather than in _headers because only here is it known that the
  // answer is the file and not the HTML handled above.
  if (response.status === 200 && url.pathname.startsWith('/assets/')) {
    const kept = new Response(response.body, response)
    kept.headers.set('Cache-Control', 'public, max-age=31536000, immutable')
    return kept
  }
  return response
}
