/**
 * Publishes the *visible* viewport (above the iOS keyboard, below browser chrome) as CSS variables so phone
 * sheets and dialogs can size to what the user can actually see:
 *   --app-vh      visible height in px (falls back to 100dvh in CSS)
 *   --app-vv-top  how far the visual viewport is scrolled from the layout viewport (iOS shifts it with the keyboard)
 */
export function startViewportTracking(): void {
  if (typeof window === 'undefined') return
  const root = document.documentElement
  const update = () => {
    const vv = window.visualViewport
    root.style.setProperty('--app-vh', `${Math.round(vv ? vv.height : window.innerHeight)}px`)
    root.style.setProperty('--app-vv-top', `${Math.max(0, Math.round(vv ? vv.offsetTop : 0))}px`)
  }
  update()
  window.addEventListener('resize', update)
  window.visualViewport?.addEventListener('resize', update)
  window.visualViewport?.addEventListener('scroll', update)
}
