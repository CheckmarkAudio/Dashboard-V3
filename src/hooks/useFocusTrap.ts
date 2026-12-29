import { useLayoutEffect, useRef, type RefObject } from 'react'

const FOCUSABLE = 'a[href], button:not(:disabled), textarea:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])'

export function useFocusTrap(
  containerRef: RefObject<HTMLElement | null>,
  active: boolean,
  initialFocusRef?: RefObject<HTMLElement | null>,
) {
  const previousFocus = useRef<HTMLElement | null>(null)

  useLayoutEffect(() => {
    if (!active) return
    previousFocus.current = document.activeElement as HTMLElement

    const container = containerRef.current
    if (!container) return

    const focusableElements = () => Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter(element => element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible')

    const initial = initialFocusRef?.current
    initial?.focus()
    const focusFrame = initial ? undefined : requestAnimationFrame(() => {
      focusableElements()[0]?.focus()
    })

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.defaultPrevented) return
      const current = document.activeElement?.closest('[role="dialog"],dialog')
      if (current && current !== container.closest('[role="dialog"],dialog') && !current.contains(container)) return
      const focusables = focusableElements()
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (!first || !last) {
        e.preventDefault()
        return
      }

      if (initialFocusRef && !container.contains(document.activeElement)) {
        e.preventDefault()
        const target = e.shiftKey ? last : first
        target.focus()
        return
      }

      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus() }
      } else {
        if (document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      if (focusFrame !== undefined) cancelAnimationFrame(focusFrame)
      document.removeEventListener('keydown', handleKeyDown)
      previousFocus.current?.focus()
    }
  }, [active, containerRef, initialFocusRef])
}
