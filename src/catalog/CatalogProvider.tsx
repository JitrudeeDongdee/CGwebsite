import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { catalogRepository } from './repository'
import { PRODUCTS } from './products'
import { PROJECTS } from './projects'
import { supabaseEnabled } from '../supabase/client'
import type { Product, ProductCategory, Project } from './types'

// The bundled seed, split synchronously the same way `seedRepository` does. Used
// as the FIRST-RENDER value so the client paints real cards immediately instead
// of collapsing into skeletons — see the CLS note on `useState` below.
const kindOf = (p: Project) => p.kind ?? 'project'
const SEED_PRODUCTS = PRODUCTS
const SEED_PROJECTS = PROJECTS.filter((p) => kindOf(p) === 'project')
const SEED_COMMUNITY = PROJECTS.filter((p) => kindOf(p) === 'community')

/**
 * The community rows the page was prerendered with, inlined into its HTML by
 * `scripts/prerender.mjs` as `<script id="cg-community">`. Read synchronously so
 * the CommunitySection paints at its real height on the FIRST client render —
 * even when the boot snapshot (`boot/snapshot.ts`) loses its 3 s race under a
 * slow network.
 *
 * Without it that path fell back to the bundled `SEED_COMMUNITY`, a DIFFERENT set
 * from live (community is not category-filtered on `/home/:service`, so it always
 * shows all of them). The Supabase fetch then swapped the real rows in and the
 * section collapsed ~0.4 of the viewport — the whole CLS on `/home`, and the one
 * thing that still measured 0.401 on prod after PR #92. Preview, where the
 * snapshot wins the race, was already 0; prod lost the race under contention.
 */
function readInlineCommunity(): Project[] | null {
  if (typeof document === 'undefined') return null
  const el = document.getElementById('cg-community')
  if (!el?.textContent) return null
  try {
    return JSON.parse(el.textContent) as Project[]
  } catch {
    return null
  }
}

/**
 * Loads the catalog once for the whole app and hands it to pages **synchronously**,
 * so the listing/filtering code stays exactly as it was when the content was a
 * bundled array.
 *
 * Two deliberate choices:
 *
 *  - It starts from the seed rather than an empty array, so the first paint has
 *    content instead of a spinner, and a route that renders before the fetch
 *    resolves still looks right.
 *  - If the fetch fails — or comes back empty — it KEEPS the seed. A free-tier
 *    Supabase project that paused, a network blip, or a project with nothing
 *    published yet then degrades to slightly stale content instead of an empty
 *    shop. `source` says which one you are looking at, so this can never be
 *    mistaken for the real thing.
 */
interface CatalogValue {
  products: Product[]
  projects: Project[]
  /** Public-benefit works & donations — kept apart from the portfolio `projects`. */
  community: Project[]
  loading: boolean
  /** Set when the remote fetch failed and the seed is being shown instead. */
  error: Error | null
  source: 'seed' | 'supabase'
}

const CatalogContext = createContext<CatalogValue | null>(null)

/** The catalogue as it was at build time. The prerenderer passes it because
 *  `useEffect` never runs in Node; the browser passes the same rows (from
 *  `boot/snapshot.ts`) so its first render matches the static page, and then
 *  fetches the live ones. */
export interface InitialCatalog {
  products: Product[]
  projects: Project[]
  community: Project[]
}

export function CatalogProvider({
  children,
  initial,
}: {
  children: ReactNode
  initial?: InitialCatalog
}) {
  // ⚠️ First render MUST paint real content, not an empty array. The prerendered
  // HTML carries the full catalog (full page height, footer at the bottom). On the
  // client `createRoot` re-renders from scratch; if it started empty + `loading`,
  // the catalog sections below the hero would collapse for a frame and the footer
  // would jump up ~0.4 of the viewport — a 0.401 layout shift (the whole CLS on
  // /home, measured on PSI). Seeding synchronously from the bundle (same data the
  // old async seed loaded, just one tick earlier) keeps the height stable; the live
  // Supabase rows then swap in over the top. No bundle cost — `products.ts` /
  // `projects.ts` are already in the main chunk via `repository.ts`.
  const [products, setProducts] = useState<Product[]>(initial?.products ?? SEED_PRODUCTS)
  const [projects, setProjects] = useState<Project[]>(initial?.projects ?? SEED_PROJECTS)
  const [community, setCommunity] = useState<Project[]>(
    () => initial?.community ?? readInlineCommunity() ?? SEED_COMMUNITY,
  )
  // Never a blank/skeleton first frame now: `initial` (prerender) or the seed is
  // always present, so nothing is ever "loading" from the layout's point of view.
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [source, setSource] = useState<'seed' | 'supabase'>(initial ? 'supabase' : 'seed')

  useEffect(() => {
    if (!supabaseEnabled) return
    let cancelled = false

    void (async () => {
      try {
        const [p, j, c] = await Promise.all([
          catalogRepository.listProducts(),
          catalogRepository.listProjects(),
          catalogRepository.listCommunity(),
        ])
        if (cancelled) return
        // An empty catalog is never something worth rendering: it means the
        // project exists but nothing is published yet (or the wrong project is
        // configured). Keep the seed and say so, rather than turning the live
        // site into an empty shop. Once real rows are published this branch
        // stops firing.
        if (p.length === 0 && j.length === 0) {
          console.warn('[catalog] Supabase returned no published rows — keeping the bundled seed.')
          return
        }
        // Functional updates: the effect runs once, so reading `products` from
        // its closure would see the initial value, not what the seed loaded.
        setProducts((prev) => (p.length > 0 ? p : prev))
        setProjects((prev) => (j.length > 0 ? j : prev))
        // Community content is optional and small; show whatever is published,
        // and an empty result simply hides its section rather than being an error.
        setCommunity(c)
        setSource('supabase')
      } catch (e) {
        if (cancelled) return
        // Keep whatever is already on screen; just record why it is stale.
        setError(e instanceof Error ? e : new Error(String(e)))
        console.error('[catalog] falling back to the bundled seed:', e)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [])

  const value = useMemo<CatalogValue>(
    () => ({ products, projects, community, loading, error, source }),
    [products, projects, community, loading, error, source],
  )
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}

export function useCatalog(): CatalogValue {
  const ctx = useContext(CatalogContext)
  if (!ctx) throw new Error('useCatalog must be used inside <CatalogProvider>')
  return ctx
}

// --- the helpers the pages used to import from products.ts / projects.ts ---
// Same signatures, now reading whatever the provider loaded.

/** A product belongs to a category if it's the primary one or one of the extras. */
export function productInCategory(product: Product, cat: ProductCategory): boolean {
  return product.category === cat || (product.extraCategories ?? []).includes(cat)
}

export function useProductsByCategory(cat: ProductCategory | 'all'): Product[] {
  const { products } = useCatalog()
  return useMemo(
    () => (cat === 'all' ? products : products.filter((p) => productInCategory(p, cat))),
    [products, cat],
  )
}

export function useProduct(ref: string | undefined): Product | undefined {
  const { products } = useCatalog()
  // The URL segment is a slug when the row has one, else its id — same rule as
  // projects, so a product with no slug still has a working page.
  return useMemo(
    () => products.find((p) => (p.slug && p.slug === ref) || p.id === ref),
    [products, ref],
  )
}

/** Resolves the URL segment, which is a slug when the row has one, else its id. */
export function useProject(ref: string | undefined): Project | undefined {
  const { projects } = useCatalog()
  return useMemo(
    () => projects.find((p) => (p.slug && p.slug === ref) || p.id === ref),
    [projects, ref],
  )
}

/** Public-benefit works & donations (kind = 'community'), newest first as loaded. */
export function useCommunity(): Project[] {
  return useCatalog().community
}

/** One community item by its slug-or-id URL segment. */
export function useCommunityItem(ref: string | undefined): Project | undefined {
  const { community } = useCatalog()
  return useMemo(
    () => community.find((p) => (p.slug && p.slug === ref) || p.id === ref),
    [community, ref],
  )
}

/** The product a project links to, looked up by id. */
export function useProductById(id: string | undefined): Product | undefined {
  const { products } = useCatalog()
  return useMemo(() => (id ? products.find((p) => p.id === id) : undefined), [products, id])
}

/** The published projects delivered with a given product. */
export function useProjectsForProduct(productId: string | undefined): Project[] {
  const { projects } = useCatalog()
  return useMemo(
    () => (productId ? projects.filter((project) => project.productId === productId) : []),
    [projects, productId],
  )
}

/** The card the service home page leads with: the best seller, else the first featured. */
export function useHeroProduct(cat: ProductCategory): Product | undefined {
  const products = useProductsByCategory(cat)
  return useMemo(
    () => products.find((p) => p.bestSeller) ?? products.find((p) => p.featured) ?? products[0],
    [products],
  )
}
