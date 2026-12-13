const APP_ORIGIN = 'https://cm-audio.vercel.app'
function navigationTarget(value) {
  try {
    const url = new URL(value)
    if (url.origin === APP_ORIGIN) return 'app'
    return url.protocol === 'https:' ? 'external' : 'blocked'
  } catch { return 'blocked' }
}
function allowPermission(permission, requestingUrl) {
  return permission === 'clipboard-sanitized-write' && navigationTarget(requestingUrl) === 'app'
}
module.exports = { APP_ORIGIN, navigationTarget, allowPermission }
