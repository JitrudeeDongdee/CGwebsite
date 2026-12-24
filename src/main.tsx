import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './i18n'
import './index.css'
import App from './App.tsx'
import { AppThemeProvider } from './theme/AppThemeProvider'
import { AuthProvider } from './auth/AuthProvider'
import { CatalogProvider } from './catalog/CatalogProvider'
import { CompanyProvider } from './company/CompanyProvider'
import { loadSnapshot } from './boot/snapshot'
import { adoptImages, rememberScroll } from './boot/handover'
import { preloadPage } from './routing/lazyPage'
import { setPreviews } from './ui/imageMemory'

/** Pages a visitor is likely to open next; fetched once this one has settled. */
const NEXT_PAGES = ['/products', '/products/x', '/portfolio', '/portfolio/x/x', '/about', '/contact', '/articles', '/articles/x']

/**
 * There is already something on screen: the static page, or the splash in
 * index.html. It stays until the app can draw the whole page in one go, so
 * nothing is ever replaced by a spinner.
 */
async function start() {
  const root = document.getElementById('root')!
  const [snapshot] = await Promise.all([
    loadSnapshot(),
    // A failed download is retried by the page itself.
    preloadPage(window.location.pathname).catch(() => {}),
  ])
  if (snapshot) setPreviews(snapshot.previews)
  adoptImages(root)
  rememberScroll(root)

  createRoot(root).render(
    <StrictMode>
      <AppThemeProvider>
        <AuthProvider>
          <CatalogProvider initial={snapshot?.catalog}>
            <CompanyProvider initial={snapshot?.company}>
              <BrowserRouter>
                <App />
              </BrowserRouter>
            </CompanyProvider>
          </CatalogProvider>
        </AuthProvider>
      </AppThemeProvider>
    </StrictMode>,
  )

  // Static pages only: the designer has three.js to fetch and needs the line.
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
  if (!snapshot || saveData) return
  const fetchNext = () =>
    window.setTimeout(() => NEXT_PAGES.forEach((path) => void preloadPage(path).catch(() => {})), 1500)
  if (document.readyState === 'complete') fetchNext()
  else window.addEventListener('load', fetchNext, { once: true })
}

void start()
