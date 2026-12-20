import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import createCache from '@emotion/cache'
import { CacheProvider } from '@emotion/react'
import './i18n'
import './index.css'
import App from './App.tsx'
import { AppThemeProvider } from './theme/AppThemeProvider'
import { AuthProvider } from './auth/AuthProvider'
import { CatalogProvider, type InitialCatalog } from './catalog/CatalogProvider'
import { CompanyProvider, type InitialCompany } from './company/CompanyProvider'

declare global {
  interface Window {
    /** Build-time catalogue + company facts, embedded by scripts/prerender.mjs
     *  so the client's first render matches the prerendered HTML and can hydrate
     *  it instead of throwing it away. Absent in dev (empty #root → createRoot). */
    __CG_DATA__?: { catalog?: InitialCatalog; company?: InitialCompany }
  }
}

const container = document.getElementById('root')!
// The SAME Emotion cache key the prerenderer uses (entry-server.tsx:
// `createCache({ key: 'mui' })`), so the server-inserted <style> tags are
// recognised and hydrated in place rather than duplicated.
const cache = createCache({ key: 'mui' })
const data = window.__CG_DATA__

const app = (
  <StrictMode>
    <CacheProvider value={cache}>
      <AppThemeProvider>
        <AuthProvider>
          <CatalogProvider initial={data?.catalog}>
            <CompanyProvider initial={data?.company}>
              <BrowserRouter>
                <App />
              </BrowserRouter>
            </CompanyProvider>
          </CatalogProvider>
        </AuthProvider>
      </AppThemeProvider>
    </CacheProvider>
  </StrictMode>
)

// Production serves prerendered HTML inside #root → hydrate it: keep the DOM,
// attach React to it, no full re-render and no 0.40 "whole tree removed" layout
// shift. Dev (and any build without prerender) serves an empty #root → render
// fresh. The default first paint is Thai + light, which matches the prerendered
// HTML; a returning visitor who chose English or dark still sees a one-frame
// correction, exactly as before.
if (container.hasChildNodes()) {
  hydrateRoot(container, app)
} else {
  createRoot(container).render(app)
}
