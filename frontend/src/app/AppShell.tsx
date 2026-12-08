import { Navigate, NavLink, Outlet, useLocation, useNavigation } from 'react-router'
import { ConfirmHost } from '../components/ConfirmHost'
import { Toaster } from '../components/Toaster'
import { SheetHost } from '../devices/SheetHost'
import { useFailureToasts } from '../devices/useFailureToasts'
import { useReducedMotion } from '../lib/useReducedMotion'
import { MusicEngine } from '../music/useMusic'
import { useLayout } from './LayoutContext'
import { LinkBanner } from './LinkBanner'
import { NAV_ITEMS, type NavItem } from './nav'
import { StatusStrip } from './StatusStrip'
import { useRoom } from '../state/room'

function NavEntry({ item }: { item: NavItem }) {
  const Icon = item.icon
  return (
    <NavLink to={item.to} end={item.to === '/'} className="nav-item" aria-label={item.label}>
      <Icon aria-hidden="true" />
      <span className="nav-item__label">{item.label}</span>
    </NavLink>
  )
}

export function AppShell() {
  const { mode, orientation } = useLayout()
  const location = useLocation()
  const loading = useNavigation().state === 'loading'
  const phonePortrait = mode === 'phone' && orientation === 'portrait'
  const fixedHome = location.pathname === '/' && mode !== 'phone'
  useFailureToasts()
  const reducedMotion = useReducedMotion()
  const setupDone = useRoom((s) => s.system?.setupComplete ?? true)
  if (!setupDone) return <Navigate to="/setup" replace />
  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {mode === 'desktop' ? (
        <header className="topbar">
          <span className="topbar__brand">ROOM OS</span>
          <nav className="topbar__nav" aria-label="Main">
            {NAV_ITEMS.map((item) => (
              <NavEntry key={item.to} item={item} />
            ))}
          </nav>
          <div className="topbar__status">
            <StatusStrip inline />
          </div>
        </header>
      ) : !phonePortrait ? (
        <nav className="rail" aria-label="Main">
          <span className="rail__brand">ROOM OS</span>
          {NAV_ITEMS.map((item) => (
            <NavEntry key={item.to} item={item} />
          ))}
        </nav>
      ) : null}
      <div className="main">
        {mode !== 'desktop' && !phonePortrait ? <StatusStrip /> : null}
        <LinkBanner />
        <main
          id="main"
          className={`content${fixedHome ? ' content--fixed' : ''}`}
          tabIndex={-1}
          aria-busy={loading || undefined}
        >
          {loading ? <div className="route-progress" aria-hidden="true" /> : null}
          <Outlet />
        </main>
      </div>
      {phonePortrait ? (
        <nav className="tabbar" aria-label="Main">
          {NAV_ITEMS.filter((i) => i.phone).map((item) => (
            <NavEntry key={item.to} item={item} />
          ))}
        </nav>
      ) : null}
      <SheetHost />
      <ConfirmHost />
      <Toaster />
      <MusicEngine reducedMotion={reducedMotion} />
    </div>
  )
}
