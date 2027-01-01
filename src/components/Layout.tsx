import InstallApp from './app/InstallApp'
import QuickKeys from './QuickKeys'
import MediaShortcut from './media/MediaShortcut'
import { useDesktopWorkspace } from '../hooks/useDesktopWorkspace'
import WorkbenchHeader from './workbench/WorkbenchHeader'
import './workbench/Workbench.css'
import './app/PhoneWorkspace.css'
import './app/WorkspaceMenu.css'
import AppNavigation, { ConnectionStatus } from './app/AppNavigation'
import QuickSend from './messages/QuickSend'
import SamplePreviewBadge from './SamplePreviewBadge'
import { Suspense, useState, useRef, useEffect, type ComponentType } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { useRouteAnnounce } from '../hooks/useRouteAnnounce'
import { useQuickKeyListener } from '../hooks/useQuickKeyListener'
import { usePresenceHeartbeat } from '../lib/presence/usePresenceHeartbeat'
import { APP_ROUTES } from '../app/routes'
import ErrorBoundary from './ErrorBoundary'
import WorkspaceJump from './WorkspaceJump'
import NotificationsBell from './notifications/NotificationsBell'
import CommunicationNotifier from './communication/CommunicationNotifier'
import { DmDockProvider } from './messages/DmDockContext'
import DmDock from './messages/DmDock'
import FlywheelDemoBadge from './flywheel/FlywheelDemoBadge'
import ForcePasswordChangeModal from './auth/ForcePasswordChangeModal'
import MemberAvatar from './members/MemberAvatar'
import type { LucideProps } from 'lucide-react'
import {
  LayoutDashboard, Users, Calendar, Settings, Gauge,
  X, ChevronDown, ClipboardList, CheckSquare,
  BarChart3, Briefcase, MessageSquare, Sun, Moon,
  Loader2, FolderUp, FolderKanban, Palette, CalendarClock, CalendarOff, SunMedium, ListChecks,
} from 'lucide-react'

/**
 * Shared fallback for the route-level Suspense boundary. Kept minimal
 * and centered so the header/nav stay fixed and only the page area
 * shows a spinner while a lazy route chunk streams in. The fallback
 * role/aria-label lets screen readers announce the loading state.
 */
function RouteLoadingFallback() {
  return (
    <div
      className="flex items-center justify-center py-24 text-text-light"
      role="status"
      aria-live="polite"
      aria-label="Loading page"
    >
      <Loader2 size={22} className="animate-spin text-gold" aria-hidden="true" />
    </div>
  )
}

type NavLinkDef = {
  to: string
  icon: ComponentType<LucideProps>
  label: string
}

function NavItem({ link, onNavigate }: { link: NavLinkDef; onNavigate: () => void }) {
  const location=useLocation()
  const view=new URLSearchParams(location.search).get('view')
  const queryView=new URLSearchParams(link.to.split('?')[1]).get('view')
  const activeView=queryView?view===queryView:!['mine','time-off','today','requests'].includes(view??'')
  return (
    <NavLink
      aria-current={activeView?"page":false}
      to={link.to}
      end={link.to === '/' || link.to === '/admin'}
      onClick={onNavigate}
      className="menu-destination focus-ring"
    >
      <link.icon size={18} strokeWidth={1.9} aria-hidden="true" />
      {link.label}
    </NavLink>
  )
}

/* ── Menu-Sidebar v5.2 — Main menu ──
   Note: "Content" was renamed to "Forum" in April 2026 to reflect what
   the page actually is (team discussion channels) rather than the more
   generic original name. The route URL stays as `/content` so existing
   bookmarks still work. */
const mainLinks: NavLinkDef[] = [
  { to: '/daily?view=today', icon: SunMedium, label: 'Today' },
  { to: '/calendar?view=mine', icon: CalendarClock, label: 'My schedule' },
  { to: APP_ROUTES.member.calendar, icon: Calendar, label: 'Calendar' },
  { to: APP_ROUTES.member.booking, icon: Briefcase, label: 'Booking' },
  { to: APP_ROUTES.member.clients, icon: Users, label: 'Clients' },
  { to: APP_ROUTES.member.content, icon: MessageSquare, label: 'Forum' },
  { to: '/calendar?view=time-off', icon: CalendarOff, label: 'Request time off' },
  { to: APP_ROUTES.member.overview, icon: LayoutDashboard, label: 'Overview' },
  { to: APP_ROUTES.member.tasks, icon: CheckSquare, label: 'Tasks' },
  { to: APP_ROUTES.member.projects, icon: FolderKanban, label: 'Projects' },
  // 2026-05-14 — Media tab. Visible to all logged-in members.
  // Uploads go to the per-member subfolder under the shared
  // "Checkmark Media" Drive folder via the upload-to-drive edge fn.
  // 2026-05-17 — label shortened from "Add Media" to "Media" per
  // user direction (cleaner nav read; the page still handles upload
  // as its primary action so the route key stays `addMedia`).
  { to: APP_ROUTES.member.addMedia, icon: FolderUp, label: 'Media' },
]

/* ── Menu-Sidebar v5.2 — Admin menu ──
   "Flywheel" removed in April 2026; everything merged into Analytics.
   Same chart content now lives under /admin/health. */
const adminShortcuts: NavLinkDef[] = [
  // Label renamed from "Hub" → "Dashboard" per product direction.
  // The underlying route (APP_ROUTES.admin.hub = /admin) is unchanged
  // so existing links/bookmarks still work; only the UI label shifts.
  // Admin Dashboard — Gauge icon reads as "metrics / control view,"
  // matches what the page actually is (admin widget grid for ops
  // oversight). Distinct from the Overview icon (LayoutDashboard)
  // so the two don't look identical in the top nav.
  { to: APP_ROUTES.admin.hub, icon: Gauge, label: 'Admin dashboard' },
  { to: APP_ROUTES.admin.templates, icon: ListChecks, label: 'Assign tasks' },
]
const adminLinks: NavLinkDef[] = [
  { to: '/admin?view=requests', icon: ClipboardList, label: 'Review requests' },
  // PR #49 — Members nav link points at `admin.members`
  // (`/admin/my-team`). Both `/admin/team` and `/admin/my-team`
  // now render the same TeamManager component (the legacy
  // read-only MyTeam.tsx was retired in this PR). Keeping the
  // friendlier `/admin/my-team` URL as the canonical link so saved
  // bookmarks still work — the route just renders the new
  // table-styled interactive Members admin page.
  { to: APP_ROUTES.admin.members, icon: Users, label: 'Members' },
  // PR #64 — Clients menu retired. Client management moved into the
  // Booking page (`/sessions`) as a Bookings ↔ Clients toggle so the
  // top nav stays focused on top-level surfaces.
  { to: APP_ROUTES.admin.analytics, icon: BarChart3, label: 'Analytics' },
]
const appearanceLink: NavLinkDef = { to: '/appearance', icon: Palette, label: 'Appearance' }
const settingsLink: NavLinkDef = { to: APP_ROUTES.admin.settings, icon: Settings, label: 'Settings' }

// Keep the four permanent phone tabs out of the sheet. On narrow desktop
// windows the header tabs can scroll, so the menu also offers those pages.
const messagesLink: NavLinkDef = { to: APP_ROUTES.member.messages, icon: MessageSquare, label: 'Messages' }
const primaryPages = new Set<string>([APP_ROUTES.member.projects, APP_ROUTES.member.tasks, APP_ROUTES.member.addMedia])
const menuLinks = [...mainLinks.filter(link => !primaryPages.has(link.to)), appearanceLink]
const desktopLinks = [...menuLinks, ...mainLinks.filter(link => primaryPages.has(link.to)), messagesLink]

export default function Layout() {
  const { profile, canAccessAdmin, appRole } = useAuth()
  const desktop = useDesktopWorkspace()
  const { resolved: resolvedTheme, toggle: toggleTheme } = useTheme()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [adminExpanded, setAdminExpanded] = useState(desktop)

  const navigate = useNavigate()
  const location = useLocation()
  useEffect(() => { setSidebarOpen(false) }, [location.key, desktop])
  usePresenceHeartbeat(profile?.id)
  const mainRef = useRef<HTMLElement>(null)
  useEffect(() => { mainRef.current?.scrollTo({ top: 0 }) }, [location.pathname])
  const drawerRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => { if (sidebarOpen) scrollRef.current?.scrollTo(0, 0) }, [sidebarOpen])
  const closeRef = useRef<HTMLButtonElement>(null)
  useFocusTrap(drawerRef, sidebarOpen, closeRef)
  useRouteAnnounce()
  useQuickKeyListener()

  useEffect(() => {
    if (!sidebarOpen) return
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      // Let an open search, notification or message dialog handle Escape first.
      if (e.target instanceof Element && e.target.closest('[role="dialog"]') !== drawerRef.current) return
      setSidebarOpen(false)
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [sidebarOpen])

  const closeDrawer = () => setSidebarOpen(false)

  const searchLinks = [...mainLinks, messagesLink, appearanceLink, ...(canAccessAdmin ? [...adminShortcuts, ...adminLinks, settingsLink,
    { to: APP_ROUTES.admin.templateLibrary, icon: ClipboardList, label: 'Template library' },
    { to: APP_ROUTES.admin.assignClassic, icon: ClipboardList, label: 'Classic assignment tools' },
  ] : [])]
  const destination = (link: NavLinkDef) => <NavItem key={link.to} link={link} onNavigate={closeDrawer} />

  return (
    <DmDockProvider>
    <div
      className={desktop ? "workbench-shell" : "dashboard-shell workspace-shell phone-workspace"}
    >
      <a href="#main-content" className="skip-link">Skip to main content</a>

      <div className="workspace-body">
      {desktop && <WorkbenchHeader openMenu={() => setSidebarOpen(true)} menuOpen={sidebarOpen} links={searchLinks} />}

      {/* Keep the phone tools mounted so dismissing the menu preserves drafts. */}
      {(!desktop || sidebarOpen) && (
        <div id="workspace-menu" hidden={!sidebarOpen} className="workspace-menu" ref={drawerRef}
          role={sidebarOpen ? "dialog" : undefined} aria-modal={sidebarOpen || undefined} aria-label="Navigation menu">
          <div className="menu-backdrop" role="presentation" onClick={closeDrawer} />
          <aside className="menu-panel">
            <header className="menu-heading">
              <strong>Menu</strong>
              {!desktop && <>
                <WorkspaceJump links={searchLinks}/>
                <NotificationsBell/>
              </>}
              <button ref={closeRef} type="button" className="focus-ring" onClick={closeDrawer}
                aria-label="Close navigation menu"><X size={21}/></button>
            </header>
            <div ref={scrollRef} className="menu-scroll">
              <nav className="menu-grid menu-pages" aria-label="Main navigation">
                {(desktop ? desktopLinks : menuLinks).map(destination)}
                {canAccessAdmin && adminShortcuts.map(destination)}
              </nav>
              {!desktop && <QuickSend/>}
              {canAccessAdmin && <section className="menu-section">
                <button type="button" className="menu-disclosure focus-ring" aria-expanded={adminExpanded}
                  aria-controls="workspace-admin-tools" onClick={() => setAdminExpanded(value => !value)}>
                  Admin tools <ChevronDown size={17} aria-hidden="true"/>
                </button>
                <nav hidden={!adminExpanded} id="workspace-admin-tools" className="menu-grid" aria-label="Admin tools">
                  {adminLinks.map(destination)}
                  {destination(settingsLink)}
                </nav>
              </section>}
              <div className="menu-section menu-utilities">
                {!desktop && <button type="button" className="menu-account focus-ring" disabled={!profile?.id}
                  onClick={() => profile?.id && navigate(`/profile/${profile.id}`)}>
                  <MemberAvatar member={profile} size="sm"/>
                  <span><strong>{profile?.display_name ?? 'Your profile'}</strong><small>{appRole} · Account</small></span>
                </button>}
                <button type="button" className="focus-ring" onClick={toggleTheme}>
                  {resolvedTheme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}
                  {resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}
                </button>
                {!desktop && <><QuickKeys/><MediaShortcut/><InstallApp/><SamplePreviewBadge/></>}
              </div>
            </div>
          </aside>
        </div>
      )}
      <ConnectionStatus />
      {/* Routed pages retain their existing state, permissions, and actions. */}
      <main ref={mainRef} id="main-content" className="workspace-main flex-1 flex flex-col min-w-0" tabIndex={-1}>
        <div className="workspace-content flex-1 p-4 lg:p-7">
          <div className={desktop ? "workbench-route" : "workspace-page-surface"}>
          <ErrorBoundary key={location.pathname} label="This page">
            <Suspense fallback={<RouteLoadingFallback />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
          </div>
        </div>
      </main>
      {!desktop && <AppNavigation menuOpen={sidebarOpen} openMenu={() => setSidebarOpen(true)} />}
      </div>

      <ForcePasswordChangeModal />

      {/* Lean 8 — global Troubleshooting button. Floats bottom-right
          on every signed-in page. The inline form on /content was
          retired in the same PR. */}

      {/* Messenger-style floating chat dock. Lives outside the routed
          <Outlet/> so open conversations follow the user page to page. */}
      <DmDock />

      {/* "DEMO DATA" badge — only renders when ?flywheel-demo=1 is active. */}
      <FlywheelDemoBadge />
      <CommunicationNotifier />
    </div>
    </DmDockProvider>
  )
}
