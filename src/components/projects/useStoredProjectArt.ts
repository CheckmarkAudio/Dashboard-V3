import { useCallback, useSyncExternalStore } from 'react'
import { getStoredProjectArt, setStoredProjectArt, subscribeProjectArt } from '../../lib/projectArtStore'

export function useStoredProjectArt(projectId: string | undefined): {
  storedId: string | null
  setArtId: (artId: string | 'auto') => void
} {
  const storedId = useSyncExternalStore(
    subscribeProjectArt,
    () => (projectId ? getStoredProjectArt(projectId) : null),
    () => null,
  )
  const setArtId = useCallback((artId: string | 'auto') => {
    if (projectId) setStoredProjectArt(projectId, artId)
  }, [projectId])
  return { storedId, setArtId }
}
