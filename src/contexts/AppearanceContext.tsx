import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react'
import { useDesktopWorkspace } from '../hooks/useDesktopWorkspace'
import workspaceCss from '../workspace.css?inline'
import '../palettes.css'
import { PALETTE_KEY, resolvePalette, type Palette, APPEARANCE_KEY, resolvePortalStyle, type PortalStyle } from '../lib/appearance'

const AppearanceContext = createContext<{ palette: Palette; setPalette: (value: Palette) => void; style: PortalStyle; setStyle: (style: PortalStyle) => void; reducedMotion: boolean; setReducedMotion: (value: boolean) => void } | null>(null)

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const desktop = useDesktopWorkspace()
  const [palette, setPaletteState] = useState<Palette>(() => {
    try {
      const stored = localStorage.getItem(PALETTE_KEY)
      if (import.meta.env.DEV && __SAMPLE_BUILD__ && stored === null) return 'headliner'
      return resolvePalette(stored)
    } catch { return 'original' }
  })
  useLayoutEffect(() => {
    document.documentElement.dataset.palette = palette
  }, [palette])
  function setPalette(next: Palette) {
    setPaletteState(next)
    try { localStorage.setItem(PALETTE_KEY, next) } catch { /* Retain the in-memory choice. */ }
  }
  const [style, setStyleState] = useState<PortalStyle>(() => {
    try { return resolvePortalStyle(localStorage.getItem(APPEARANCE_KEY)) } catch { return 'soft-gold' }
  })
  const [reducedMotion, setMotionState] = useState(() => {
    try { return localStorage.getItem('checkmark-reduce-motion') !== 'false' } catch { return true }
  })
  useLayoutEffect(() => {
    document.documentElement.dataset.portalStyle = style
    document.documentElement.dataset.reduceMotion = String(reducedMotion)
    if (style === 'classic' && !desktop) return
    const sheet = document.createElement('style')
    sheet.dataset.portalStylesheet = style
    sheet.textContent = workspaceCss
    document.head.appendChild(sheet)
    return () => sheet.remove()
  }, [style, reducedMotion, desktop])
  const setStyle = (next: PortalStyle) => {
    setStyleState(next)
    try { localStorage.setItem(APPEARANCE_KEY, next) } catch { /* Browser-only preference. */ }
  }
  const setReducedMotion = (next: boolean) => {
    setMotionState(next)
    try { localStorage.setItem('checkmark-reduce-motion', String(next)) } catch { /* Browser-only preference. */ }
  }
  return <AppearanceContext.Provider value={{ palette, setPalette, style, setStyle, reducedMotion, setReducedMotion }}>{children}</AppearanceContext.Provider>
}

export function useAppearance() {
  const value = useContext(AppearanceContext)
  if (!value) throw new Error('AppearanceProvider is required')
  return value
}
