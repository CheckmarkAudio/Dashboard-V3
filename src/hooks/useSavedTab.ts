import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'

// Persist only explicit selections. Opening a deep link shouldn't change a preference.
export function useSavedTab<T extends string>(scope: string, fallback: T, choices: readonly T[], initial?: T) {
  const { user } = useAuth()
  const key = 'checkmark:tab:' + (user?.id ?? 'guest') + ':' + scope
  function read() {
    if (initial !== undefined) return initial
    try {
      const stored = localStorage.getItem(key)
      return choices.find(choice => choice === stored) ?? fallback
    } catch { return fallback }
  }
  const [state, setState] = useState(() => ({ key, value:read() }))
  if (state.key !== key) setState({ key, value:read() })
  function choose(value: T) {
    setState({ key, value })
    try { localStorage.setItem(key, value) } catch { /* Keep this view usable without storage. */ }
  }
  return [state.value, choose] as const
}
