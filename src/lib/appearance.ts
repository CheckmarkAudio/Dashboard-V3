export type PortalStyle = 'classic' | 'soft-gold' | 'studio'
// New preference generation makes the approved redesign everyone's starting point.
// Older choices remain stored for rollback; choices made after rollout are respected.
export const APPEARANCE_KEY = 'checkmark-portal-style-v2'
export function isPortalStyle(value: unknown): value is PortalStyle {
  return value === 'classic' || value === 'soft-gold' || value === 'studio'
}
export function resolvePortalStyle(value: unknown): PortalStyle {
  return isPortalStyle(value) ? value : 'soft-gold'
}

// Colors belong to this browser or desktop profile, independently of the mobile layout and display mode.
export const PALETTE_KEY = 'checkmark.workspace.palette.v1'
export const palettes = [
  { id: 'original', name: 'Original', note: 'Walnut, linen and soft blue' },
  { id: 'headliner', name: 'Headliner', note: 'Default · Charcoal, cream and yellow' },
  { id: 'cool', name: 'Cool Mist', note: 'Sea glass, lilac and slate' },
  { id: 'warm', name: 'Warm Oak', note: 'Apricot, sand and terracotta' },
  { id: 'rich', name: 'Rich Color', note: 'Coral, iris and deep teal' },
  { id: 'night', name: 'Dark Studio', note: 'Midnight, pine and copper' },
] as const
export type Palette = typeof palettes[number]['id']
export function resolvePalette(value: unknown): Palette {
  return palettes.find(({ id }) => id === value)?.id ?? 'headliner'
}

export function resolveThemePreference(value: unknown): 'light' | 'dark' | 'system' {
  return value === 'light' || value === 'system' ? value : 'dark'
}
