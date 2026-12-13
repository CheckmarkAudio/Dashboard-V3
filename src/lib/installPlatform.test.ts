import assert from 'node:assert/strict'
import test from 'node:test'
import { detectInstallEnvironment, isStandaloneDisplay, shareableAppUrl } from './installPlatform.ts'

const SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
const CHROME_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.6723.37 Mobile/15E148 Safari/604.1'
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.10.100'
const PIXEL = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
const EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0'

test('iPhone Safari gets the visual Share guide', () => {
  assert.deepEqual(detectInstallEnvironment({ userAgent: SAFARI_IPHONE }), { os: 'ios', browser: 'safari', tablet: false, needsSafari: false })
})
test('iPadOS Safari reports as a Mac but is treated as a tablet', () => {
  const env = detectInstallEnvironment({ userAgent: MAC_CHROME.replace('Chrome/130.0.0.0 ', 'Version/18.1 '), platform: 'MacIntel', maxTouchPoints: 5 })
  assert.equal(env.os, 'ios'); assert.equal(env.tablet, true); assert.equal(env.needsSafari, false)
})
test('real Macs are desktops', () => {
  assert.equal(detectInstallEnvironment({ userAgent: MAC_CHROME, platform: 'MacIntel', maxTouchPoints: 0 }).os, 'desktop')
})
test('iOS Chrome and in-app browsers are told to open Safari', () => {
  assert.deepEqual(detectInstallEnvironment({ userAgent: CHROME_IPHONE }), { os: 'ios', browser: 'other-ios', tablet: false, needsSafari: true })
  assert.deepEqual(detectInstallEnvironment({ userAgent: INSTAGRAM }), { os: 'ios', browser: 'in-app', tablet: false, needsSafari: true })
})
test('Android and desktop Chrome/Edge are detected', () => {
  assert.deepEqual(detectInstallEnvironment({ userAgent: PIXEL }), { os: 'android', browser: 'chrome', tablet: false, needsSafari: false })
  assert.equal(detectInstallEnvironment({ userAgent: EDGE }).browser, 'edge')
})
test('standalone detection covers display-mode and iOS navigator.standalone', () => {
  assert.equal(isStandaloneDisplay(() => false, true), true)
  assert.equal(isStandaloneDisplay(query => query === '(display-mode: standalone)'), true)
  assert.equal(isStandaloneDisplay(() => false, false), false)
})
test('shared link never carries the URL hash', () => {
  assert.equal(shareableAppUrl({ origin: 'https://cm-audio.vercel.app' }), 'https://cm-audio.vercel.app/')
})

test('native desktop wrapper hides installation controls', () => {
  assert.equal(isStandaloneDisplay(() => false, false, 'Mozilla/5.0 CheckmarkWorkspaceDesktop/1.0'), true)
})
