import { Suspense, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom'
import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import Divider from '@mui/material/Divider'
import Link from '@mui/material/Link'
import { SiteHeader, Brand } from '../ui/SiteHeader'
import { RouteFallback } from '../ui/RouteFallback'
import { contactHref, contactLabel, contactValue, footerChannels } from '../content/contact'
import { trackContactClick } from '../analytics/ga'
import { CookieSettingsLink } from '../consent/CookieConsent'
import { takeScroll } from '../boot/handover'
import { ensureMarketingI18n } from './i18n'

ensureMarketingI18n()

export function MarketingLayout() {
  const { pathname } = useLocation()
  const scrollRef = useRef<HTMLDivElement>(null)

  // The marketing shell scrolls inside its own container (body is locked for the
  // designer), so route changes don't reset the browser's scroll — reset it here,
  // otherwise clicking a card mid-page lands the next page mid-page too.
  // On the first load it goes to where the visitor had scrolled the static page.
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ top: takeScroll() })
  }, [pathname])

  return (
    <Box ref={scrollRef} data-page-scroll sx={{ height: '100vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', bgcolor: 'background.default' }}>
      <SiteHeader />
      <Box component="main" sx={{ flexGrow: 1 }}>
        <Suspense fallback={<RouteFallback />}>
          <Outlet />
        </Suspense>
      </Box>
      <MarketingFooter />
    </Box>
  )
}

/** Room under the footer on the home pages, where `FloatingServiceBar` stays on
 *  screen and would otherwise sit on top of the last lines. */
const FLOATING_BAR_CLEARANCE = { xs: 15, md: 17 }

/** One footer entry: an in-app route (`to`), an external/protocol link (`href`), or plain text. */
type FooterLink = { label: string; to?: string; href?: string; onClick?: () => void }

function MarketingFooter() {
  const { t, i18n } = useTranslation()
  const { pathname } = useLocation()
  const lang = i18n.resolvedLanguage === 'en' ? 'en' : 'th'

  const col = (head: string, items: FooterLink[]) => (
    <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
      <Typography sx={{ fontWeight: 600, fontSize: 14, mb: 0.5 }}>{head}</Typography>
      {items.map((it) =>
        it.to || it.href ? (
          <Link
            key={it.label}
            {...(it.to ? { component: RouterLink, to: it.to } : { href: it.href })}
            onClick={it.onClick}
            variant="body2"
            underline="hover"
            color="text.secondary"
            // A 20px-tall link is a hard target for a thumb. Padding the row out
            // to ~40px on touch widths costs nothing on desktop, where the
            // footer keeps its tighter rhythm.
            sx={{ display: 'inline-block', py: { xs: 0.75, md: 0 }, minHeight: { xs: 32, md: 'auto' } }}
          >
            {it.label}
          </Link>
        ) : (
          <Typography key={it.label} variant="body2" color="text.secondary">
            {it.label}
          </Typography>
        ),
      )}
    </Stack>
  )

  const services: FooterLink[] = [
    { label: t('mkt.home.svc1'), to: '/home/house' },
    { label: t('mkt.home.svc2'), to: '/home/electronics' },
    { label: t('mkt.home.svc3'), to: '/home/furniture' },
    { label: t('mkt.home.svc4'), to: '/home/rental' },
  ]
  const company: FooterLink[] = [
    { label: t('mkt.nav.about'), to: '/about' },
    { label: t('mkt.nav.work'), to: '/portfolio' },
    { label: t('mkt.nav.articles'), to: '/articles' },
    { label: t('mkt.nav.models'), to: '/products?category=house' },
    { label: t('mkt.nav.contact'), to: '/contact' },
  ]
  // Contact details come from `src/content/contact.json` — the single place to edit them.
  const contact: FooterLink[] = footerChannels(lang).map((c) => {
    const value = contactValue(c, lang)
    return {
      label: c.kind === 'email' ? value : `${contactLabel(c, lang, t)} ${value}`,
      href: contactHref(c, lang),
      // A tel:/LINE/mailto click leaves the site, so it is never a page_view —
      // unmeasured, the footer's contact details look like dead weight.
      onClick: () => trackContactClick(c.kind, 'footer'),
    }
  })

  return (
    <Box component="footer" sx={{ borderTop: 1, borderColor: 'divider', pt: 5, pb: pathname.startsWith('/home') ? FLOATING_BAR_CLEARANCE : 5, mt: 4 }}>
      <Box sx={{ maxWidth: 1180, mx: 'auto', px: 3 }}>
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr 1fr', md: '1.6fr 1fr 1fr 1fr' } }}>
          <Stack spacing={1.5}>
            <Brand />
            <Typography variant="body2" color="text.secondary" sx={{ maxWidth: '26em' }}>
              {t('mkt.footer.tagline')}
            </Typography>
          </Stack>
          {col(t('mkt.footer.servicesHead'), services)}
          {col(t('mkt.footer.companyHead'), company)}
          {col(t('mkt.footer.contactHead'), contact)}
        </Box>
        <Divider sx={{ my: 3 }} />
        <Stack direction="row" sx={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
            <Typography variant="caption" color="text.secondary">© 2567 Thai Dongdee Engineering. {t('mkt.footer.rights')}.</Typography>
            {/* PDPA: withdrawing consent must be as easy as giving it, so the
                reopen control sits on every page, not inside a settings screen. */}
            <Typography variant="caption" component={RouterLink} to="/privacy" sx={{ color: 'text.secondary', textDecoration: 'underline' }}>
              {t('mkt.privacy.title')}
            </Typography>
            <Typography variant="caption" component="span" sx={{ color: 'text.secondary' }}>
              <CookieSettingsLink />
            </Typography>
            <Typography
              variant="caption"
              component="a"
              href="https://jitrudee.thaidongdee.com/en/"
              target="_blank"
              rel="noopener noreferrer"
              sx={{ color: 'text.secondary', textDecoration: 'underline' }}
            >
              {t('mkt.footer.madeBy')} jitrudee.thaidongdee.com
            </Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary">{t('mkt.placeholderNote')}</Typography>
        </Stack>
      </Box>
    </Box>
  )
}
