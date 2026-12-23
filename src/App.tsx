import { Suspense, lazy } from 'react'
import { Navigate, Outlet, Route, Routes, useParams } from 'react-router-dom'
import Box from '@mui/material/Box'
import { HomePage } from './pages/HomePage'
import { MarketingLayout } from './marketing/MarketingLayout'
import { SiteHeader } from './ui/SiteHeader'
import { RouteAnalytics } from './analytics/RouteAnalytics'
import { CookieConsent } from './consent/CookieConsent'
import { RouteFallback } from './ui/RouteFallback'
import { AdminGuard } from './admin/AdminGuard'
import { AdminLayout } from './admin/AdminLayout'

/**
 * Everything except the landing page is code-split.
 *
 * The big win is `DesignerPage`: it is the ONLY route that reaches three.js /
 * react-three-fiber / drei (via `Scene3D`), which is most of the bundle. Someone
 * reading the marketing site should never download a 3D engine they don't open.
 * `HomePage` stays eager on purpose — it is what `/` redirects to, so lazy-loading
 * it would just add a round trip before the first paint.
 */
const DesignerPage = lazy(() => import('./pages/DesignerPage').then((m) => ({ default: m.DesignerPage })))
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })))
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })))
// The admin screens ship in production now: they talk to Supabase directly as
// the signed-in staff user, so there is no dev-only server behind them any more.
// `AdminGuard` decides what a visitor sees; RLS decides what they can change.
// They stay lazy so the marketing bundle does not carry them.
const AdminPortfolioListPage = lazy(() => import('./pages/AdminPortfolioListPage').then((m) => ({ default: m.AdminPortfolioListPage })))
const AdminPortfolioEditPage = lazy(() => import('./pages/AdminPortfolioEditPage').then((m) => ({ default: m.AdminPortfolioEditPage })))
const AdminProductListPage = lazy(() => import('./pages/AdminProductListPage').then((m) => ({ default: m.AdminProductListPage })))
const AdminProductEditPage = lazy(() => import('./pages/AdminProductEditPage').then((m) => ({ default: m.AdminProductEditPage })))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })))
const AdminLoginPage = lazy(() => import('./pages/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage })))
const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage })))
const AdminCompanyPage = lazy(() => import('./pages/AdminCompanyPage').then((m) => ({ default: m.AdminCompanyPage })))
const AdminCertificatesPage = lazy(() => import('./pages/AdminCertificatesPage').then((m) => ({ default: m.AdminCertificatesPage })))
const AdminMessagesPage = lazy(() => import('./pages/AdminMessagesPage').then((m) => ({ default: m.AdminMessagesPage })))
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })))
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })))
const ContactPage = lazy(() => import('./pages/ContactPage').then((m) => ({ default: m.ContactPage })))
const PrivacyPage = lazy(() => import('./pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })))
const ProductsPage = lazy(() => import('./pages/ProductsPage').then((m) => ({ default: m.ProductsPage })))
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })))
const PortfolioPage = lazy(() => import('./pages/PortfolioPage').then((m) => ({ default: m.PortfolioPage })))
const ProjectDetailPage = lazy(() => import('./pages/ProjectDetailPage').then((m) => ({ default: m.ProjectDetailPage })))
const CommunityPage = lazy(() => import('./pages/CommunityPage').then((m) => ({ default: m.CommunityPage })))
const ArticlesPage = lazy(() => import('./pages/ArticlesPage').then((m) => ({ default: m.ArticlesPage })))
const ArticleDetailPage = lazy(() => import('./pages/ArticleDetailPage').then((m) => ({ default: m.ArticleDetailPage })))
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })))

/**
 * Chrome for the app routes (designer / admin / login): the shared `SiteHeader`
 * plus a fixed-height column the designer's own scroll lives inside. Marketing
 * routes use `MarketingLayout`, which mounts the SAME header — so the top bar is
 * one unified component everywhere.
 */
/** Admin chrome: the shared header, with the collapsible sidebar under it. */
function AdminShell() {
  return (
    <Box sx={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <SiteHeader />
      <AdminLayout />
    </Box>
  )
}

function AppShell() {
  return (
    <Box
      sx={{
        height: '100vh',
        // The designer does not scroll, so its bottom edge has to be the
        // VISIBLE one: 100vh runs under a phone browser's own toolbar.
        '@supports (height: 100dvh)': { height: '100dvh' },
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <SiteHeader />
      <Suspense fallback={<RouteFallback />}>
        <Outlet />
      </Suspense>
    </Box>
  )
}

/** `/services/:service` → `/home/:service` (the route these pages used to live at). */
function ServiceRedirect() {
  const { service } = useParams()
  return <Navigate to={`/home/${service}`} replace />
}

function App() {
  return (
    <>
      {/* Reports SPA route changes to GA4; inert unless VITE_GA_ID is set. */}
      <RouteAnalytics />
      {/* Shown on every route, the designer included — consent is site-wide. */}
      <CookieConsent />
    <Routes>
      <Route element={<MarketingLayout />}>
        {/* The contracting line is the landing page — `/home` is an alias for it. */}
        <Route path="/home" element={<Navigate to="/home/contracting" replace />} />
        {/* Each service line gets the same home layout with its own content. */}
        <Route path="/home/:service" element={<HomePage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/products/:slug" element={<ProductDetailPage />} />
        <Route path="/portfolio" element={<PortfolioPage />} />
        {/* The category is in the path so the page can show service-specific CTAs. */}
        <Route path="/portfolio/:service/:slug" element={<ProjectDetailPage />} />
        {/* Links made before that change (and any typed by hand) still resolve. */}
        <Route path="/portfolio/:slug" element={<ProjectDetailPage />} />
        {/* Public-benefit works & donations — its own public page (reads published
            community rows through the anon client, so it works in production too). */}
        <Route path="/community" element={<CommunityPage />} />
            <Route path="/articles" element={<ArticlesPage />} />
            <Route path="/articles/:slug" element={<ArticleDetailPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        {/* The signed-in user's own profile settings (redirects to /login if not). */}
        <Route path="/account" element={<ProfilePage />} />
        {/* An unknown path is NOT the home page. Redirecting it there made every
            typo a 200 that duplicated the landing page in the index. Inside the
            marketing layout so the visitor still has the nav to recover with. */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route element={<AppShell />}>
        <Route path="/design" element={<DesignerPage />} />
        {/* A built-in template, opened in the designer for ANYONE — no sign-in
            and no plan lookup (that path, `/design/:planId`, needs a Supabase
            row owned by the viewer). Templates load from code, so a logged-out
            reader following the article's 3D link sees the house. Two path
            segments, so it never collides with `/design/:planId`. */}
        <Route path="/design/t/:templateId" element={<DesignerPage />} />
        {/* The same editor, opened on a saved plan. The id is in the URL so
            a design can be reopened rather than redrawn, and so the browser's
            own back/forward move between plans. */}
        <Route path="/design/:planId" element={<DesignerPage />} />
        <Route path="/login" element={<LoginPage />} />
        {/* Staff sign-in sits OUTSIDE AdminGuard on purpose: inside it, the
            guard would redirect to a page it is itself guarding. */}
        <Route path="/admin/login" element={<AdminLoginPage />} />
      </Route>

      {/* Every /admin screen behind one guard, so a new one cannot be added
          unprotected by forgetting to wrap it. The list screens are for scanning
          and publishing; each editor is its own screen. */}
      <Route
        element={
          <AdminGuard>
            <AdminShell />
          </AdminGuard>
        }
      >
        <Route path="/admin" element={<AdminDashboardPage />} />
        <Route path="/admin/leads" element={<AdminPage />} />
        <Route path="/admin/messages" element={<AdminMessagesPage />} />
        <Route path="/admin/users" element={<AdminUsersPage />} />
        <Route path="/admin/company" element={<AdminCompanyPage />} />
        <Route path="/admin/certificates" element={<AdminCertificatesPage />} />
        <Route path="/admin/products" element={<AdminProductListPage />} />
        <Route path="/admin/products/edit" element={<AdminProductEditPage />} />
        <Route path="/admin/products/edit/:id" element={<AdminProductEditPage />} />
        <Route path="/admin/portfolio" element={<AdminPortfolioListPage />} />
        <Route path="/admin/portfolio/edit" element={<AdminPortfolioEditPage />} />
        <Route path="/admin/portfolio/edit/:id" element={<AdminPortfolioEditPage />} />
        {/* Same two screens, in "community" mode (chosen by the path). */}
        <Route path="/admin/community" element={<AdminPortfolioListPage />} />
        <Route path="/admin/community/edit" element={<AdminPortfolioEditPage />} />
        <Route path="/admin/community/edit/:id" element={<AdminPortfolioEditPage />} />
      </Route>

      {/* Old service URLs, before they moved under /home. */}
      <Route path="/services/:service" element={<ServiceRedirect />} />

      {/* Landing on / goes to the marketing home; the designer tool lives at /design. */}
      <Route path="/" element={<Navigate to="/home/contracting" replace />} />
    </Routes>
    </>
  )
}

export default App
