import AudioWordmark, { HeadsetMark } from './AudioWordmark'
import QuickKeys from './QuickKeys'
import MediaShortcut from './media/MediaShortcut'
import { useDesktopWorkspace } from '../hooks/useDesktopWorkspace'
import WorkbenchHeader from './workbench/WorkbenchHeader'
import './workbench/Workbench.css'
import './app/PhoneWorkspace.css'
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
  Loader2, FolderUp, FolderKanban, Palette,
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

/**
 * Single nav entry in the sidebar. Lifts the link styling out of Layout so
 * hover / active / focus states stay in one place, and so keyboard focus
 * gets the gold `focus-ring` treatment automatically.
 */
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
      className={({ isActive }) =>
        [
          'workspace-nav-item relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 focus-ring',
          isActive && activeView
            ? 'bg-white/[0.08] text-gold before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:w-[3px] before:h-5 before:rounded-r-full before:bg-gold'
            : 'text-text-muted hover:bg-white/[0.04] hover:text-text',
        ].join(' ')
      }
    >
      <link.icon size={17} strokeWidth={2} aria-hidden="true" />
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
  { to: '/daily?view=today', icon: CheckSquare, label: 'Today' },
  { to: '/calendar?view=mine', icon: Calendar, label: 'My schedule' },
  { to: '/calendar?view=time-off', icon: Calendar, label: 'Request time off' },
  { to: APP_ROUTES.member.overview, icon: LayoutDashboard, label: 'Overview' },
  { to: APP_ROUTES.member.tasks, icon: CheckSquare, label: 'Tasks' },
  { to: APP_ROUTES.member.projects, icon: FolderKanban, label: 'Projects' },
  { to: APP_ROUTES.member.calendar, icon: Calendar, label: 'Calendar' },
  { to: APP_ROUTES.member.booking, icon: Briefcase, label: 'Booking' },
  { to: APP_ROUTES.member.content, icon: MessageSquare, label: 'Forum' },
  // 2026-05-14 — Media tab. Visible to all logged-in members.
  // Uploads go to the per-member subfolder under the shared
  // "Checkmark Media" Drive folder via the upload-to-drive edge fn.
  // 2026-05-17 — label shortened from "Add Media" to "Media" per
  // user direction (cleaner nav read; the page still handles upload
  // as its primary action so the route key stays `addMedia`).
  { to: APP_ROUTES.member.addMedia, icon: FolderUp, label: 'Media' },
]

const phoneMoreLinks = mainLinks.filter(({to}) =>
  to !== APP_ROUTES.member.tasks && to !== APP_ROUTES.member.projects && to !== APP_ROUTES.member.addMedia
)

/* ── Menu-Sidebar v5.2 — Admin menu ──
   "Flywheel" removed in April 2026; everything merged into Analytics.
   Same chart content now lives under /admin/health. */
const adminLinks: NavLinkDef[] = [
  // Label renamed from "Hub" → "Dashboard" per product direction.
  // The underlying route (APP_ROUTES.admin.hub = /admin) is unchanged
  // so existing links/bookmarks still work; only the UI label shifts.
  // Admin Dashboard — Gauge icon reads as "metrics / control view,"
  // matches what the page actually is (admin widget grid for ops
  // oversight). Distinct from the Overview icon (LayoutDashboard)
  // so the two don't look identical in the top nav.
  { to: APP_ROUTES.admin.hub, icon: Gauge, label: 'Admin dashboard' },
  { to: '/admin?view=requests', icon: ClipboardList, label: 'Review requests' },
  { to: APP_ROUTES.admin.templates, icon: ClipboardList, label: 'Assign' },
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
  useFocusTrap(drawerRef, sidebarOpen)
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

  /* Shared destinations for the desktop rail and mobile drawer. */
  const renderSidebar = (id: string) => (
    <div className="flex flex-col h-full">
      <nav className="flex-1 px-3 pt-4 pb-3 space-y-0.5 overflow-y-auto" aria-label="Main navigation">
        <p className="px-3 pt-2 pb-2 text-label">Workspace</p>
        {(desktop ? mainLinks : phoneMoreLinks).map(link => (
          <NavItem key={link.to} link={link} onNavigate={closeDrawer} />
        ))}

        {canAccessAdmin && (
          <>
            <div className="pt-4 pb-1">
              <button
                type="button"
                onClick={() => setAdminExpanded(!adminExpanded)}
                className="flex items-center gap-2 px-3 w-full focus-ring rounded-md"
                aria-expanded={adminExpanded}
                aria-controls={id}
              >
                <span className="text-label">Admin tools</span>
                <ChevronDown
                  size={12}
                  aria-hidden="true"
                  className={`ml-auto text-text-light transition-transform duration-200 ${adminExpanded ? 'rotate-180' : ''}`}
                />
              </button>
            </div>
            {adminExpanded && (
              <div id={id} className="space-y-0.5 animate-slide-up">
                {adminLinks.filter(({ to }) => desktop ||
                  (to !== APP_ROUTES.admin.hub && to !== APP_ROUTES.admin.templates)
                ).map(link => (
                  <NavItem key={link.to} link={link} onNavigate={closeDrawer} />
                ))}
                <div className="mx-3 my-1.5 border-t border-border/40" />
                <NavItem link={settingsLink} onNavigate={closeDrawer} />
              </div>
            )}
          </>
        )}
      </nav>
    </div>
  )

  return (
    <DmDockProvider>
    <div
      className={desktop ? "workbench-shell" : "dashboard-shell workspace-shell phone-workspace"}
    >
      <a href="#main-content" className="skip-link">Skip to main content</a>

      <div className="workspace-body">
      {desktop && <WorkbenchHeader openMenu={() => setSidebarOpen(true)} links={[...mainLinks, { to: '/messages', icon: MessageSquare, label: 'Messages' }, appearanceLink, ...(canAccessAdmin ? [...adminLinks, settingsLink] : [])]} />}

      {/* Keep the phone tools mounted so closing More preserves message drafts. */}
      {(!desktop || sidebarOpen) && (
        <div hidden={!sidebarOpen} className="workspace-mobile-drawer fixed inset-0 z-50" ref={drawerRef} role={sidebarOpen ? "dialog" : undefined} aria-modal={sidebarOpen || undefined} aria-label="Navigation menu">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" role="presentation" onClick={closeDrawer} />
          <aside className="relative w-[220px] bg-surface h-full shadow-2xl animate-slide-in">
            <button type="button" onClick={closeDrawer} className="phone-close absolute top-4 right-4 p-1.5 rounded-lg hover:bg-surface-hover text-text-muted"
              aria-label="Close navigation menu"><X size={20} /></button>
            {!desktop && <>
              <div className="phone-wordmark"><HeadsetMark/><AudioWordmark/></div>
              <SamplePreviewBadge/>
              <WorkspaceJump links={[...mainLinks, { to:'/messages', icon:MessageSquare, label:'Messages' }, appearanceLink, ...(canAccessAdmin ? [...adminLinks, settingsLink,
                { to: APP_ROUTES.admin.templateLibrary, icon: ClipboardList, label: 'Template library' },
                { to: APP_ROUTES.admin.assignClassic, icon: ClipboardList, label: 'Classic assignment tools' },
              ] : [])]}/>
              <div className="phone-account">
                <button className="focus-ring" onClick={() => profile?.id && navigate(`/profile/${profile.id}`)} disabled={!profile?.id}>
                  <MemberAvatar member={profile} size="sm" />
                  <span><strong>{profile?.display_name ?? 'Your profile'}</strong><small>{appRole} · Account</small></span>
                </button>
                <NotificationsBell/>
              </div>
              {canAccessAdmin && (
                <nav className="phone-admin-links" aria-label="Admin shortcuts">
                  <NavLink className="focus-ring" to={APP_ROUTES.admin.hub} end onClick={closeDrawer}>
                    <Gauge size={18} aria-hidden="true"/>Admin
                  </NavLink>
                  <NavLink className="focus-ring" to={APP_ROUTES.admin.templates} onClick={closeDrawer}>
                    <ClipboardList size={17} aria-hidden="true"/>Assign tasks
                  </NavLink>
                </nav>
              )}
              <QuickSend/>
            </>}
            {renderSidebar('mobile-admin-nav')}
            <NavItem link={appearanceLink} onNavigate={closeDrawer} />
            <button type="button" className="p-3 focus-ring" onClick={toggleTheme}>{!desktop && (resolvedTheme === 'dark' ? <Sun size={16}/> : <Moon size={16}/>)} {resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
            {!desktop && <>
              <div className="phone-shortcuts"><QuickKeys/><MediaShortcut/></div>
            </>}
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
      {!desktop && <AppNavigation openMenu={() => setSidebarOpen(true)} />}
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
