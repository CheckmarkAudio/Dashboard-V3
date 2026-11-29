import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './contexts/AuthContext'
import { TaskProvider } from './contexts/TaskContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { PresenceProvider } from './contexts/PresenceContext'
import { ToastProvider } from './components/Toast'
import { mark as perfMark } from './lib/perfTrace'
import App from './App'
import './index.css'
import './appearance.css'
import './components/app/AppShell.css'
import { AppearanceProvider } from './contexts/AppearanceContext'
import { startInstallPromptCapture } from './lib/installPrompt'
import { startViewportTracking } from './lib/viewportHeight'
import './components/app/PhoneSheets.css'
import './components/app/PhoneDeclutter.css'

// Earliest possible timestamp — fires before React mounts so the flush
// report can show every downstream checkpoint as an offset from here.
// No-op in production unless `localStorage.debugPerf = '1'`. See
// `src/lib/perfTrace.ts` for the full contract.
perfMark('app:bootstrap')

// Chrome fires beforeinstallprompt once, usually before sign-in; keep it for the Install app button.
startInstallPromptCapture()
startViewportTracking()

// Detect a Supabase password-recovery link BEFORE React mounts and
// before supabase-js strips the hash from the URL. We persist the
// intent into sessionStorage so AuthContext can reliably pick it up
// regardless of whether its useEffect runs before or after the hash
// is consumed. Without this, there's a race where users click the
// recovery email, supabase-js consumes the token silently, and the
// app defaults them to the login page instead of the "set your
// password" flow.
if (typeof window !== 'undefined') {
  const hash = window.location.hash ?? ''
  const search = window.location.search ?? ''
  // type=recovery → forgot-password reset link
  // type=invite   → new member account setup link
  if (
    hash.includes('type=recovery') || search.includes('type=recovery') ||
    hash.includes('type=invite')   || search.includes('type=invite')
  ) {
    try {
      window.sessionStorage.setItem('pending_password_recovery', '1')
    } catch {
      // sessionStorage can throw in privacy-mode browsers; the
      // onAuthStateChange listener still catches it.
    }
  }

  // Flywheel DEMO preview flag — capture `?flywheel-demo=1` HERE, before
  // React mounts and before the preview auto-login redirect can strip the
  // query string. Persisting to sessionStorage means every flywheel read
  // (and the DEMO badge) picks it up regardless of later navigation.
  // `?flywheel-demo=0` clears it. Off by default → real users never trip it.
  try {
    const demo = new URLSearchParams(search).get('flywheel-demo')
    if (demo === '1') window.sessionStorage.setItem('flywheel-demo', '1')
    else if (demo === '0') window.sessionStorage.removeItem('flywheel-demo')
  } catch {
    // privacy-mode browsers — demo simply stays off
  }
}

// Phase 3.1 — react-query cache layer.
// One client for the whole app. Defaults tuned for an admin dashboard:
//   * `staleTime: 30s` — most data doesn't change within a page-to-page
//     navigation, so re-visits should hit the cache instead of refetching.
//   * `gcTime: 5min` — keep data around for a while after the last
//     observer unmounts, so quick back-navigation is instant.
//   * `refetchOnWindowFocus: false` — dashboards that refetch on every
//     alt-tab feel busy; we rely on explicit invalidation after mutations.
//   * `retry: 1` — one retry on transient failures, then surface the error.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
})

// Phase 4.4 — derive the router basename from Vite's BASE_URL so it
// can't drift from `vite.config.ts`'s `base`. BASE_URL always has a
// trailing slash; BrowserRouter's basename must not, so strip it.
const BASENAME = import.meta.env.BASE_URL.replace(/\/$/, '')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={BASENAME}>
      <QueryClientProvider client={queryClient}>
        {/* AuthProvider wraps ThemeProvider as of 2026-05-13 — the
            theme now syncs to per-profile preferences via
            useAuth(), so it must mount inside the auth context.
            ThemeProvider still works pre-sign-in; it falls back to
            localStorage until profile resolves. */}
        <AuthProvider>
          <ThemeProvider>
          <AppearanceProvider>
            <PresenceProvider>
              <TaskProvider>
                <ToastProvider>
                  <App />
                </ToastProvider>
              </TaskProvider>
            </PresenceProvider>
          </AppearanceProvider>
          </ThemeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
)

// Offline handling is isolated from auth and private data; never register in sample/dev mode.
if (import.meta.env.PROD && import.meta.env.BASE_URL === '/' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
      console.warn('Offline reconnect screen unavailable. Online app use is unaffected.')
    })
  })
}
