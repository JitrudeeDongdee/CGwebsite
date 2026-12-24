import { lazy, useState, type ComponentType } from 'react'
import { matchPath } from 'react-router-dom'

/**
 * `React.lazy` for a route, except that the code can be fetched BEFORE the page
 * is rendered, and a page whose code is here renders at once.
 *
 * With plain `lazy` the first render always shows the Suspense fallback, even
 * when the file has already arrived. On a prerendered page that meant: the
 * finished page, then a spinner in its place, then the same page again.
 */
const pages: { patterns: string[]; start: () => Promise<unknown> }[] = []

export function lazyPage(patterns: string[], load: () => Promise<ComponentType>): ComponentType {
  let ready: ComponentType | null = null
  let pending: Promise<ComponentType> | null = null
  const start = () => {
    pending ??= load().then(
      (page) => (ready = page),
      (error) => {
        // Let the next attempt ask the network again.
        pending = null
        throw error
      },
    )
    return pending
  }
  const Deferred = lazy(() => start().then((page) => ({ default: page })))
  pages.push({ patterns, start })

  return function LazyPage() {
    // Decided once per mount: swapping `Deferred` for the page itself on a later
    // render would throw the page's state away.
    const [Page] = useState<ComponentType>(() => ready ?? Deferred)
    return <Page />
  }
}

/** Fetches the code for a URL. Resolves at once for a page that is not lazy. */
export async function preloadPage(pathname: string): Promise<void> {
  await pages.find((p) => p.patterns.some((pattern) => matchPath(pattern, pathname)))?.start()
}
