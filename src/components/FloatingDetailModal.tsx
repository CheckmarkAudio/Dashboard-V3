import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useFocusTrap } from '../hooks/useFocusTrap'

/**
 * FloatingDetailModal — shared overlay for "click-to-expand" details.
 *
 * Used by:
 *  - Admin Assign page: template preview / editor / duplicate / assign wizard
 *  - Member/Admin widgets: click a widget title → expanded widget content
 *
 * PR #10 — stacked-modal hardening.
 * Multiple modals open at once (preview → editor, etc.) previously
 * shared `z-[60]` and both listened for Escape at the document level.
 * That caused two failure modes:
 *   1. Click targets ambiguous — clicking what felt like the outer
 *      modal's backdrop often hit the inner modal's backdrop instead.
 *   2. A single Escape keypress fired onClose on every open modal.
 *
 * Fix: module-level stack tracks mount order. Each modal computes its
 * z-index from stack depth (60 + depth × 10) so later-opened modals
 * visually layer on top. Escape closes only the topmost modal.
 *
 * Dismisses via:
 *  - Escape key (ONLY if this modal is topmost)
 *  - X button in the top-right corner
 *  - Clicking the dimmed backdrop outside the panel
 */

// Module-level stack of active modal ids. Mount order preserved; id
// removed on unmount. No cross-file coordination needed.
const modalStack: string[] = []

interface FloatingDetailModalProps {
  onClose: () => void
  title?: string
  wrapTitle?: boolean
  /** Small uppercase label above the title (e.g. "Checklist · Intern"). */
  eyebrow?: string
  /** Custom header node replaces the default title/eyebrow block. */
  header?: ReactNode
  /** Optional footer action bar rendered flush with the bottom. */
  footer?: ReactNode
  /** Max width of the floating panel. Defaults to 560px. */
  maxWidth?: number | string
  ariaLabel?: string
  /** Opt into focus containment and restoration, starting at this field. */
  initialFocusRef?: RefObject<HTMLElement | null>
  /** Keep the dialog open while a write is in flight. */
  locked?: boolean
  children: ReactNode
}

export default function FloatingDetailModal({
  onClose,
  title,
  wrapTitle = false,
  eyebrow,
  header,
  footer,
  maxWidth = 640,
  ariaLabel,
  initialFocusRef,
  locked = false,
  children,
}: FloatingDetailModalProps) {
  const id = useId()
  // Track this modal's depth in the stack. `depth` re-reads the stack
  // after mount so z-index + backdrop opacity match reality.
  const [depth, setDepth] = useState(0)

  // Push on mount, pop on unmount. Set initial depth for render.
  useEffect(() => {
    modalStack.push(id)
    setDepth(modalStack.length - 1)
    return () => {
      const idx = modalStack.lastIndexOf(id)
      if (idx >= 0) modalStack.splice(idx, 1)
    }
  }, [id])

  // Close on Escape — but ONLY if this modal is at the top of the stack.
  // Otherwise a single keystroke collapses the whole tower.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (modalStack[modalStack.length - 1] !== id) return
      e.stopPropagation()
      if (!locked) onClose()
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose, id, locked])

  // Lock body scroll while the modal is open. Safe with nested modals —
  // each push/pop on the stack toggles independently, but the body
  // stays hidden as long as any modal is open.
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      // Only restore once the stack is empty. Otherwise a sub-modal
      // closing would let the body scroll behind the still-open parent.
      if (modalStack.length === 0) {
        document.body.style.overflow = prev
      }
    }
  }, [])

  // Autofocus the panel so keyboard users can tab inside immediately.
  const panelRef = useRef<HTMLDivElement | null>(null)
  useFocusTrap(panelRef, true, initialFocusRef ?? panelRef)
  useEffect(() => {
    if (!initialFocusRef) panelRef.current?.focus()
  }, [initialFocusRef])

  // Track where mouseDown fires so we don't close on text-selection
  // drags. Reported 2026-05-04: clicking into the +Add task title
  // field and dragging to select text would sometimes mouseUp on the
  // backdrop (because the cursor left the input bounds), triggering
  // the overlay's onClick={onClose} and dismissing the modal mid-edit.
  // Pattern: only close on click if BOTH mouseDown and the click
  // landed on the overlay container itself, not the panel.
  const mouseDownOnBackdropRef = useRef(false)

  // Derived stacking + chrome for nested modals:
  //   depth 0 (topmost root) = z-[60], full backdrop opacity
  //   depth 1 (first child)  = z-[70], lighter backdrop so parent peeks
  //   depth 2+               = z-[80]+, even lighter
  const zIndex = 60 + depth * 10
  const backdropOpacity =
    depth === 0 ? 'bg-black/60' : depth === 1 ? 'bg-black/40' : 'bg-black/30'

  // 2026-05-02 — portal to document.body so `position: fixed` is
  // viewport-relative again. Without this the modal renders as a
  // child of MyTasksCard → DashboardWidgetFrame → SortableWidget →
  // WorkspacePanel; the WorkspacePanel applies a `transform` for
  // carousel paging (PR #81), which makes it the containing block
  // for any `fixed` descendant. Result: the modal anchored to the
  // panel rather than the viewport. Same fix PR #72 applied to
  // SelfReportModal + NotificationsBell for the same reason.
  const overlay = (
    <div
      className={`app-dialog-overlay fixed inset-0 flex items-center justify-center p-4 ${backdropOpacity} backdrop-blur-sm animate-fade-in`}
      style={{ zIndex }}
      onMouseDown={(e) => {
        mouseDownOnBackdropRef.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        // Only close if BOTH the mouseDown AND the click landed on the
        // backdrop itself. Catches the text-selection-drag case where
        // mouseDown is inside an input and mouseUp lands on the
        // backdrop — the resulting click would otherwise dismiss the
        // modal mid-edit.
        if (!locked && e.target === e.currentTarget && mouseDownOnBackdropRef.current) {
          onClose()
        }
        mouseDownOnBackdropRef.current = false
      }}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel ?? title ?? 'Detail view'}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        // `90dvh` (dynamic viewport height) so the modal accounts for
        // mobile/desktop browser chrome (address bars, toolbars) and
        // never anchors off the visible viewport. dvh is supported on
        // every browser shipped after 2022; older browsers ignore it
        // and inherit no max-height (acceptable fallback).
        //
        // Skin pass 2026-05-06 — pulled the hand-rolled dark gradient
        // chrome (`border border-white/10 bg-gradient-to-b
        // from-[rgba(22,24,31,0.98)] to-[rgba(15,17,22,0.98)]
        // shadow-[0_22px_70px_rgba(0,0,0,0.55)]`) into the shared
        // `.modal-panel` class so the modal renders as a white card
        // with a soft border in light mode while preserving the
        // exact dark-mode appearance. Header/footer dividers also
        // moved to `.theme-divider` for the same reason. Close
        // button hover swapped to `hover:bg-surface-hover` (token-
        // backed). Per docs/light-dark-theme-handoff.md.
        className="relative w-full max-h-[90dvh] rounded-3xl modal-panel overflow-hidden flex flex-col outline-none focus:outline-none animate-slide-up"
        style={{ maxWidth: typeof maxWidth === 'number' ? `${maxWidth}px` : maxWidth }}
      >
        {/* Header */}
        {(header || title || eyebrow) && (
          <div className="px-6 pt-6 pb-4 border-b theme-divider flex items-start justify-between gap-4 shrink-0">
            <div className="min-w-0">
              {header ?? (
                <>
                  {eyebrow && (
                    <p className="text-[11px] uppercase tracking-[0.16em] text-gold/80 font-bold">
                      {eyebrow}
                    </p>
                  )}
                  {title && (
                    <h2 className={`mt-1 font-bold tracking-[-0.02em] text-text leading-tight ${wrapTitle
                      ? 'max-h-[20dvh] overflow-y-auto [overflow-wrap:anywhere] text-lg sm:text-[22px]'
                      : 'text-[22px] truncate'}`}>
                      {title}
                    </h2>
                  )}
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={locked}
              className="shrink-0 p-2 rounded-lg text-text-light hover:text-gold hover:bg-surface-hover transition-colors focus-ring disabled:opacity-50"
              aria-label="Close"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Body */}
        <div className="px-6 py-4 overflow-y-auto flex-1 min-h-0">{children}</div>

        {/* Optional footer */}
        {footer && (
          <div className="px-6 py-4 border-t theme-divider shrink-0">{footer}</div>
        )}
      </div>
    </div>
  )

  // Portal so `position: fixed` lands relative to the viewport,
  // not whatever transformed ancestor (carousel, sortable, etc.)
  // happens to be the modal's React parent.
  if (typeof document === 'undefined') return overlay
  return createPortal(overlay, document.body)
}
