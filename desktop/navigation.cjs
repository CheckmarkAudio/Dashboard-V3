const APP_ORIGIN = 'https://cm-audio.vercel.app'
function navigationTarget(value) {
  try {
    const url = new URL(value)
    if (url.origin === APP_ORIGIN) return 'app'
    return url.protocol === 'https:' ? 'external' : 'blocked'
  } catch { return 'blocked' }
}
module.exports = { APP_ORIGIN, navigationTarget }
