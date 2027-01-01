// Hosted samples cannot contact the portal. An absent origin keeps the entire
// staff feature off, including navigation and API calls.
export const portalOrigin = __SAMPLE_BUILD__
  ? ''
  : (import.meta.env.VITE_CLIENT_PORTAL_ORIGIN as string | undefined) || ''
export const hasPortal =
  /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(portalOrigin) ||
  (import.meta.env.DEV && /^http:\/\/127\.0\.0\.1:\d+$/.test(portalOrigin))
