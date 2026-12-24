import type { InitialCatalog } from '../catalog/CatalogProvider'
import type { InitialCompany } from '../company/CompanyProvider'

/**
 * The content the static pages were built from, in one file shared by all of
 * them (written by `scripts/prerender.mjs`).
 *
 * The app starts from it, so its first render is the page already on screen.
 * Without it the app started from the seed bundled in the code, which is older
 * content, and the page visibly changed once Supabase answered.
 */
export interface SiteSnapshot {
  catalog: InitialCatalog
  company: InitialCompany
  previews: Record<string, string>
}

/** Longest the static page waits for it. After that the bundled seed will do. */
const PATIENCE_MS = 3000

/** `undefined` on a page that was not prerendered, or when the file is late. */
export async function loadSnapshot(): Promise<SiteSnapshot | undefined> {
  const link = document.getElementById('site-snapshot') as HTMLLinkElement | null
  if (!link) return undefined
  try {
    const response = await fetch(link.href, { signal: AbortSignal.timeout(PATIENCE_MS) })
    return response.ok ? ((await response.json()) as SiteSnapshot) : undefined
  } catch {
    return undefined
  }
}
