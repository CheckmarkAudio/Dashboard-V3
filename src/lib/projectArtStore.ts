const STORAGE_KEY = 'checkmark-project-art-v1'

type ArtMap = Record<string, string>

const listeners = new Set<() => void>()

function readMap(): ArtMap {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as ArtMap
  } catch {
    return {}
  }
}

function writeMap(map: ArtMap): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Private mode or full storage — the pick still works for this session
    // via the in-memory map if a caller kept it, but we can't persist it.
  }
  listeners.forEach((listener) => listener())
}

export function getStoredProjectArt(projectId: string): string | null {
  const value = readMap()[projectId]
  return value && value !== 'auto' ? value : null
}

export function setStoredProjectArt(projectId: string, artId: string | 'auto'): void {
  const map = readMap()
  if (!artId || artId === 'auto') delete map[projectId]
  else map[projectId] = artId
  writeMap(map)
}

export function subscribeProjectArt(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
