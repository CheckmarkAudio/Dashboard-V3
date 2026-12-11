import { flushSync } from 'react-dom'
import type { NavigateFunction } from 'react-router-dom'

let transitionSequence = 0

export function navigateWithTransition(navigate: NavigateFunction, href: string) {
  const go = () => { navigate(href) }
  let explicitReducedMotion = false
  try { explicitReducedMotion = localStorage.getItem('checkmark-reduce-motion') === 'true' } catch { /* Storage may be unavailable. */ }
  const canTransition = typeof document !== 'undefined'
    && typeof document.startViewTransition === 'function'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    && !explicitReducedMotion
  if (!canTransition) {
    go()
    return
  }
  const sequence = ++transitionSequence
  document.documentElement.dataset.projectTransition = 'true'
  const transition = document.startViewTransition(() => { flushSync(go) })
  // A skipped animation must never prevent navigation or leave transition styling active.
  void transition.finished.catch(() => {}).finally(() => {
    if (sequence === transitionSequence) delete document.documentElement.dataset.projectTransition
  })
}
