import { markShown } from '../ui/imageMemory'

/**
 * The app replaces the static page rather than hydrating it (see
 * `src/entry-server.tsx`). These carry over what the visitor would otherwise
 * see being lost: pictures that have loaded, and how far down they scrolled.
 */

/** Requests kept going across the swap. Removing an <img> cancels its download,
 *  and the app's copy of it would start from the first byte again. */
const inFlight: HTMLImageElement[] = []

export function adoptImages(root: HTMLElement) {
  for (const img of root.querySelectorAll<HTMLImageElement>('img[data-fade]')) {
    const src = img.getAttribute('src')
    if (!src) continue
    if (img.complete && img.naturalWidth > 0) {
      markShown(src)
    } else if (img.currentSrc && img.getBoundingClientRect().top < window.innerHeight) {
      const same = new Image()
      same.src = img.currentSrc
      inFlight.push(same)
    }
  }
  // Only the static page needs the rule that hides a picture until it loads;
  // `SmartImage` does its own from here.
  document.documentElement.classList.remove('fade-img')
}

let scrollTop = 0

export function rememberScroll(root: HTMLElement) {
  scrollTop = root.querySelector('[data-page-scroll]')?.scrollTop ?? 0
}

/** The remembered position, once. Zero from then on. */
export function takeScroll(): number {
  const top = scrollTop
  scrollTop = 0
  return top
}
