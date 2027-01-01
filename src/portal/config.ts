// A valid origin selects the authenticated staff inbox. Otherwise the member
// route only uses the in-memory walkthrough. Never fall back on a failed login.
export const portalOrigin = __SAMPLE_BUILD__
  ? ''
  : (import.meta.env.VITE_CLIENT_PORTAL_ORIGIN as string | undefined) || ''
export const hasPortal =
  /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(portalOrigin) ||
  (import.meta.env.DEV && /^http:\/\/127\.0\.0\.1:\d+$/.test(portalOrigin))
