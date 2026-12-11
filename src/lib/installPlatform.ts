// Pure helpers (no DOM imports) so the install guide logic can be unit tested in Node.

export type InstallOs = 'ios' | 'android' | 'desktop'
export type InstallBrowser = 'safari' | 'chrome' | 'edge' | 'firefox' | 'other-ios' | 'in-app' | 'other'

export interface InstallEnvironment {
  os: InstallOs
  browser: InstallBrowser
  /** iPad (including iPadOS reporting itself as a Mac). Safari's Share button sits at the top there. */
  tablet: boolean
  /** iOS browsers other than Safari, and in-app browsers, cannot add to the Home Screen reliably. */
  needsSafari: boolean
}

interface Signals {
  userAgent: string
  platform?: string
  maxTouchPoints?: number
}

const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|Snapchat|LinkedInApp|TikTok|musical_ly|Twitter|Pinterest|GSA\/|\bwv\b/i

export function detectInstallEnvironment({ userAgent, platform = '', maxTouchPoints = 0 }: Signals): InstallEnvironment {
  const ua = userAgent || ''
  const ipadOs = platform === 'MacIntel' && maxTouchPoints > 1
  const ios = /iPhone|iPod|iPad/.test(ua) || ipadOs
  const tablet = /iPad/.test(ua) || ipadOs
  if (ios) {
    const inApp = IN_APP.test(ua) || !/Safari\//.test(ua) && /Mobile\//.test(ua)
    const otherIos = /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|Brave|YaBrowser/.test(ua)
    const browser: InstallBrowser = inApp ? 'in-app' : otherIos ? 'other-ios' : 'safari'
    return { os: 'ios', browser, tablet, needsSafari: browser !== 'safari' }
  }
  const android = /Android/.test(ua)
  const browser: InstallBrowser = /EdgA?\//.test(ua) ? 'edge'
    : /Firefox|FxiOS/.test(ua) ? 'firefox'
    : /Chrome|Chromium/.test(ua) ? 'chrome'
    : /Safari\//.test(ua) ? 'safari' : 'other'
  return { os: android ? 'android' : 'desktop', browser, tablet: false, needsSafari: false }
}

/** True when the page is already running as an installed app. */
export function isStandaloneDisplay(matches: (query: string) => boolean, iosStandalone?: boolean, userAgent = ''): boolean {
  return /CheckmarkWorkspaceDesktop\//.test(userAgent)
    || iosStandalone === true
    || ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some(mode => matches(`(display-mode: ${mode})`))
}

/** Link to hand to Safari: never include the hash, which can carry a one-time sign-in token. */
export function shareableAppUrl(location: { origin: string }): string {
  return `${location.origin}/`
}
