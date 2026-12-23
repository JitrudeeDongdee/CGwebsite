import { useEffect, useState } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import Box from '@mui/material/Box'
import Paper from '@mui/material/Paper'
import Typography from '@mui/material/Typography'
import { useTheme } from '@mui/material/styles'
import type { ProductCategory } from '../../catalog/types'
import type { Service } from './ServicesSection'

/**
 * A floating category switcher pinned to the bottom of the home page. It is on
 * screen whenever the ServicesSection strip at the top is not, whichever way the
 * user is scrolling, so there is always exactly one way to change service line.
 *
 * It covers the bottom of the page, so `MarketingLayout` gives the footer extra
 * room on the home pages (`FLOATING_BAR_CLEARANCE`).
 */
export function FloatingServiceBar({ services, cat }: { services: Service[]; cat: ProductCategory | null }) {
  const theme = useTheme()
  const [show, setShow] = useState(false)

  useEffect(() => {
    const strip = document.getElementById('services')
    if (!strip) return
    // An observer rather than a scroll listener: the page scrolls inside the
    // layout's own container, so the window never fires a scroll event.
    const observer = new IntersectionObserver(([entry]) => setShow(!entry.isIntersecting))
    observer.observe(strip)
    return () => observer.disconnect()
  }, [])

  return (
    <Box
      sx={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: theme.zIndex.appBar,
        display: 'flex',
        justifyContent: 'center',
        px: { xs: 1, md: 2 },
        pb: { xs: 1.5, md: 3 },
        // The wrapper never eats clicks; only the bar does.
        pointerEvents: 'none',
        transform: show ? 'translateY(0)' : 'translateY(170%)',
        transition: 'transform .28s ease',
      }}
    >
      <Paper
        elevation={6}
        sx={{
          pointerEvents: 'auto',
          display: 'flex',
          // Full-width bottom-nav on a phone (equal columns, room for labels);
          // a compact centred bar on desktop.
          width: { xs: '100%', md: 'auto' },
          justifyContent: 'space-around',
          gap: { xs: 0, md: 0.5 },
          p: { xs: 0.5, md: 0.75 },
          borderRadius: { xs: 4, md: 5 },
          border: 1,
          borderColor: 'divider',
        }}
      >
        {services.map((s) => {
          const active = s.cat === cat
          const activeBg = s.main ? 'secondary.main' : 'primary.main'
          const activeText = s.main ? 'secondary.main' : 'primary.main'
          return (
            <Box
              key={s.cat}
              component={RouterLink}
              to={`/home/${s.cat}`}
              aria-label={s.title}
              sx={{
                flex: { xs: 1, md: '0 0 auto' },
                minWidth: 0,
                width: { md: 76 },
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 0.5,
                px: { xs: 0.25, md: 0.5 },
                py: 0.75,
                borderRadius: 2,
                textDecoration: 'none',
                color: active ? activeText : 'text.secondary',
                transition: 'background-color .15s, color .15s',
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <Box
                sx={{
                  width: { xs: 34, md: 38 },
                  height: { xs: 34, md: 38 },
                  borderRadius: 999,
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                  bgcolor: active ? activeBg : 'action.selected',
                  color: active ? '#fff' : 'text.secondary',
                  '& svg': { fontSize: { xs: 18, md: 20 } },
                }}
              >
                {s.icon}
              </Box>
              <Typography
                sx={{
                  fontSize: { xs: 'min(10px, 2.65vw)', md: 11 },
                  lineHeight: 1.35,
                  fontWeight: active ? 700 : 500,
                  textAlign: 'center',
                  width: '100%',
                  // Thai has no word spaces, so force a wrap and cap at two lines
                  // (a long name like "สินค้าอิเล็กทรอนิกส์" otherwise overflows a
                  // ~62px phone column).
                  overflowWrap: 'anywhere',
                  display: '-webkit-box',
                  WebkitBoxOrient: 'vertical',
                  WebkitLineClamp: 2,
                  overflow: 'hidden',
                }}
              >
                {s.title}
              </Typography>
            </Box>
          )
        })}
      </Paper>
    </Box>
  )
}
