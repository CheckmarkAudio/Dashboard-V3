import { hasPortal } from '../../portal/config'
import { lazy, type ReactElement } from 'react'
import { useDesktopWorkspace } from '../../hooks/useDesktopWorkspace'
import { useAppearance } from '../../contexts/AppearanceContext'
import { APP_ROUTES } from '../../app/routes'

// Code-split member pages. Each lazy() call becomes its own JS chunk at
// build time, downloaded only when the route is first visited. Layout,
// Suspense, and the page shell stay in the main bundle so navigations
// feel instant and only the unique page payload streams in. Suspense
// fallback lives in Layout so every member route shares one loading
// boundary without reinitialising the header/nav on each nav.
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { useSavedTab } from '../../hooks/useSavedTab'
import { startPage } from '../../lib/today'

const PersonalWeek = lazy(()=>import('../../components/dashboard/MyScheduleWidget'))
const StudioRooms=lazy(()=>import('../../pages/StudioRooms'))
function CalendarPage() {
  const {key,search}=useLocation()
  const view=new URLSearchParams(search).get('view')
  if (view==='rooms') return <StudioRooms/>
  if (view!=='mine'&&view!=='time-off') return <StyledPage name="Calendar"><Calendar /></StyledPage>
  return <section className="mx-auto max-w-3xl space-y-5 p-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold">My schedule</h1>
      <Link className="underline focus-ring" to="/calendar">Calendar</Link>
      <Link className="rounded-lg bg-gold text-black px-3 py-3 font-bold focus-ring" to="/calendar?view=time-off">Request time off</Link>
    </div>
    <PersonalWeek key={key} timeOff={view==='time-off'}/>
  </section>
}
const Today = lazy(() => import('../../pages/Today'))
function Entry({ gallery = false }: { gallery?: boolean }) {
  const { search, hash } = useLocation()
  const params = new URLSearchParams(search)
  const { user } = useAuth()
  const [start] = useSavedTab<'today'|'projects'>('launch','today',['today','projects'])
  // Older PWA installations and the desktop wrapper still start on /projects?source=…
  if (gallery && (!['app','desktop'].includes(params.get('source') ?? '') ||
      params.has('project') || params.has('task') || params.has('view') || hash)) return <Projects/>
  if (!gallery && (hash || params.has('view'))) return <StyledPage name="Dashboard"><Dashboard /></StyledPage>
  if (!user) return <p role="status">Opening your workspace…</p>
  return <Navigate replace to={startPage(search,start)}/>
}
function Tasks() {
  const {search} = useLocation()
  const {profile} = useAuth()
  if (new URLSearchParams(search).get('view') !== 'today') return <DailyChecklist/>
  return profile ? <Today key={profile.id} owner={profile.id}/> :
    <div role="status" className="p-6">Waiting for your team profile. If access is missing, contact your studio admin.</div>
}
const Dashboard      = lazy(() => import('../../pages/Dashboard'))
const Profile        = lazy(() => import('../../pages/Profile'))
const DailyChecklist = lazy(() => import('../../pages/DailyChecklist'))
const Projects       = lazy(() => import('../../pages/Projects'))
const ClientHub = lazy(() => hasPortal ? import('../../portal/Staff') : import('../../portal/HubPreview'))
const Sessions       = lazy(() => import('../../pages/Sessions'))
const Calendar       = lazy(() => import('../../pages/Calendar'))
const Content        = lazy(() => import('../../pages/Content'))
const AddMedia       = lazy(() => import('../../pages/AddMedia'))

const Appearance = lazy(() => import('../../pages/Appearance'))
const classicPages = {
  Dashboard: lazy(() => import('../../pages/DashboardClassic')),
  Calendar: lazy(() => import('../../pages/CalendarClassic')),
  AddMedia: lazy(() => import('../../pages/AddMediaClassic')),
}
function StyledPage({ name, children }: { name: keyof typeof classicPages; children: ReactElement }) {
  const { style } = useAppearance()
  const desktop = useDesktopWorkspace()
  const Classic = classicPages[name]
  return !desktop && style === 'classic' ? <Classic /> : children
}

export interface FeatureRouteDef {
  path?: string
  index?: boolean
  element: ReactElement
}

export const MEMBER_ROUTES: FeatureRouteDef[] = [
  { path: APP_ROUTES.member.clients, element: <ClientHub /> },
  { path: "/appearance", element: <Appearance /> },
  { index: true, element: <Entry/> },
  { path: APP_ROUTES.member.overview, element: <StyledPage name="Dashboard"><Dashboard /></StyledPage> },
  { path: APP_ROUTES.member.profile,  element: <Profile /> },
  { path: APP_ROUTES.member.tasks,    element: <Tasks /> },
  { path: APP_ROUTES.member.projects, element: <Entry gallery /> },
  { path: APP_ROUTES.member.project, element: <Projects /> },
  { path: APP_ROUTES.member.booking,  element: <Sessions /> },
  { path: APP_ROUTES.member.calendar, element: <CalendarPage /> },
  { path: APP_ROUTES.member.content,  element: <Content /> },
  { path: APP_ROUTES.member.messages, element: <Content key="messages" messagesOnly /> },
  { path: APP_ROUTES.member.addMedia, element: <StyledPage name="AddMedia"><AddMedia /></StyledPage> },
]
