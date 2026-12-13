import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { useToast } from './Toast'

export type ContextAction = { label: string; run: () => void | Promise<unknown>; danger?: boolean; disabled?: boolean }
type MenuState = { x: number; y: number; actions: ContextAction[]; target: HTMLElement }
const MenuContext = createContext<(event: MouseEvent<HTMLElement>, actions: ContextAction[]) => void>(() => {})
export const useWorkspaceContextMenu = () => useContext(MenuContext)
export const copyText = (text: string) => navigator.clipboard.writeText(text)

// Leave editable text, selected text, links, and media to the browser. This
// preserves native clipboard permissions, text undo, and attachment actions.
export function usesNativeMenu(target: HTMLElement) {
  return Boolean(target.closest('input, textarea, [contenteditable]:not([contenteditable="false"]), a, img, video, audio') || window.getSelection()?.toString())
}

export default function WorkspaceContextMenu({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<MenuState | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const { toast } = useToast()
  const location = useLocation()
  const close = (restore = false) => {
    if (restore && menu?.target.isConnected) menu.target.focus({ preventScroll: true })
    setMenu(null)
  }
  useEffect(() => { setMenu(null) }, [location])
  useEffect(() => {
    if (!menu) return
    const dismiss = (event: Event) => {
      if (!ref.current?.contains(event.target as Node)) setMenu(null)
    }
    const clear = () => setMenu(null)
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('scroll', dismiss, true)
    window.addEventListener('resize', clear)
    window.addEventListener('blur', clear)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('scroll', dismiss, true)
      window.removeEventListener('resize', clear)
      window.removeEventListener('blur', clear)
    }
  }, [menu])
  useLayoutEffect(() => {
    if (!menu || !ref.current) return
    const node = ref.current
    const bounds = node.getBoundingClientRect()
    node.style.left = `${Math.max(8, Math.min(menu.x, window.innerWidth - bounds.width - 8))}px`
    node.style.top = `${Math.max(8, Math.min(menu.y, window.innerHeight - bounds.height - 8))}px`
    node.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  }, [menu])
  const open = (event: MouseEvent<HTMLElement>, actions: ContextAction[]) => {
    if (event.defaultPrevented || usesNativeMenu(event.target as HTMLElement) || !actions.length) return
    event.preventDefault()
    event.stopPropagation()
    const bounds = event.currentTarget.getBoundingClientRect()
    setMenu({ x: event.clientX || bounds.left + 16, y: event.clientY || bounds.top + 16, actions, target: event.currentTarget })
  }
  return <MenuContext.Provider value={open}>
    <div style={{ display: 'contents' }} onContextMenu={(event) => {
      const actions: ContextAction[] = []
      const seen = new Set<string>()
      document.querySelectorAll<HTMLButtonElement>('button[data-context-add]').forEach(button => {
        const label = button.dataset.contextAdd!
        if (button.disabled || !button.getClientRects().length || seen.has(label)) return
        seen.add(label)
        actions.push({ label, run: () => button.click() })
      })
      actions.push({ label: 'Copy page link', run: () => copyText(window.location.href) })
      open(event, actions)
    }}>{children}</div>
    {menu && createPortal(<div ref={ref} role="menu" aria-label="Quick actions"
      className="fixed z-[200] min-w-48 max-w-[calc(100vw-16px)] max-h-[calc(100vh-16px)] overflow-y-auto rounded-xl border border-border bg-surface p-1.5 text-text shadow-xl"
      style={{ left: menu.x, top: menu.y }} onContextMenu={event => event.preventDefault()}
      onKeyDown={event => {
        const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
        if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); close(true) }
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
          event.preventDefault()
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
          buttons[next]?.focus()
        }
      }}>
      {menu.actions.map(action => <button key={action.label} type="button" role="menuitem" disabled={action.disabled}
        className={`block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-hover focus:bg-surface-hover focus:outline-none disabled:opacity-40 ${action.danger ? 'text-red-500' : ''}`}
        onClick={() => {
          close(true)
          Promise.resolve().then(action.run).catch(() => toast('Action failed. Please try again.', 'error'))
        }}>{action.label}</button>)}
    </div>, document.body)}
  </MenuContext.Provider>
}
