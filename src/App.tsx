import { lazy, Suspense } from 'react'
import AppUpdatePrompt from './components/app/AppUpdatePrompt'
import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/PortalLayout'
import ProtectedRoute from './components/ProtectedRoute'
import ErrorBoundary from './components/ErrorBoundary'
import RecoveryGate from './components/auth/RecoveryGate'
import Login from './pages/Login'
import { APP_ROUTES, DEPRECATED_MEMBER_ROUTES } from './app/routes'
import { MEMBER_ROUTES } from './features/member/routes'
import { ADMIN_ROUTES } from './features/admin/routes'

const StudentBooking=lazy(()=>import('./pages/StudioRooms'))
const ProjectListDraft = import.meta.env.DEV ? lazy(() => import('./preview/ProjectListDraft')) : null
const DesktopDraft = import.meta.env.DEV ? lazy(() => import('./preview/DesktopWorkspaceDraft')) : null

export default function App() {
  return (
    <ErrorBoundary label="Checkmark Workspace">
      {/*
        RecoveryGate intercepts ALL route rendering when the user is
        mid-password-recovery (just clicked the email link). It renders
        a locked "Set your password" form so the user can finish the
        flow without being bounced to /login or the dashboard. When no
        recovery is pending, it transparently renders its children.
      */}
      <AppUpdatePrompt />
      <RecoveryGate>
        <Routes>
          {ProjectListDraft && <Route path="/project-list-draft" element={<Suspense fallback={<div>Loading draft…</div>}><ProjectListDraft /></Suspense>} />}
          {DesktopDraft && <Route path="/desktop-draft" element={<Suspense fallback={<div>Loading draft…</div>}><DesktopDraft /></Suspense>} />}
          <Route path="/studio-request" element={<Suspense fallback={<p>Loading rooms…</p>}><StudentBooking guest/></Suspense>}/>
          <Route path={APP_ROUTES.auth.login} element={<Login />} />
          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            {MEMBER_ROUTES.map((route) => (
              route.index
                ? <Route key="member-index" index element={route.element} />
                : <Route key={route.path} path={route.path} element={route.element} />
            ))}

            {/* Deprecated member routes — redirect to Overview */}
            {DEPRECATED_MEMBER_ROUTES.map(path => (
              <Route key={path} path={path} element={<Navigate to={APP_ROUTES.member.overview} replace />} />
            ))}

            {ADMIN_ROUTES.map((route) => (
              <Route
                key={route.path}
                path={route.path}
                element={
                  <ProtectedRoute requiredCapabilities={['view_admin_app']}>
                    {route.element}
                  </ProtectedRoute>
                }
              />
            ))}
          </Route>
          <Route path="*" element={<Navigate to={APP_ROUTES.member.overview} replace />} />
        </Routes>
      </RecoveryGate>
    </ErrorBoundary>
  )
}
