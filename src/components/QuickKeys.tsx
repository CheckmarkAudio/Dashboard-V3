import { useEffect, useState } from 'react'
import { Keyboard } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { useAuth } from '../contexts/AuthContext'
import { Modal } from './ui/Modal'
import { useToast } from './Toast'

const actions = [
  ['Projects', '/projects'], ['Tasks', '/daily'], ['Calendar', '/calendar'],
  ['Forum', '/content'], ['Messages', '/messages'], ['Media', '/add-media'],
  ['Add media', '.workspace-top-shortcut'], ['Add on this page', 'button[data-context-add]'],
  ['Compose message', '.workbench-quick-send textarea, .workspace-compose-shortcut'],
] as const
type Bindings = Record<string, string>
export default function QuickKeys() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()
  const key = 'checkmark.quickKeys.' + user?.id
  const [open, setOpen] = useState(false)
  const [bindings, setBindings] = useState<Bindings>({})
  useEffect(() => {
    try { setBindings(JSON.parse(localStorage.getItem(key) || '{}') ?? {}) }
    catch { setBindings({}) }
  }, [key])
  function assign(label: string, letter: string) {
    const next = { ...bindings, [label]: letter }
    try { localStorage.setItem(key, JSON.stringify(next)); setBindings(next) }
    catch { toast('Could not save shortcuts on this device.', 'error') }
  }
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (open || e.defaultPrevented || e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
        Array.from(document.querySelectorAll('[role="dialog"],[role="menu"]')).some(el => el.getClientRects().length) ||
        (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('input,textarea,select,[role="textbox"]')))) return
      const match = actions.find(([label]) => bindings[label] && bindings[label] === e.key.toLowerCase())
      if (!match) return
      e.preventDefault()
      const target = match[1]
      if (target.startsWith('/')) {
        if (window.dispatchEvent(new Event('project-tools-leave', {cancelable:true}))) navigate(target)
        return
      }
      const control = Array.from(document.querySelectorAll<HTMLElement>(target)).find(el => el.getClientRects().length && !el.matches(':disabled'))
      if (!control) toast('This action is unavailable here.', 'error')
      else if (control instanceof HTMLTextAreaElement) control.focus()
      else control.click()
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [bindings, navigate, open, toast])
  return <>
    <button type="button" title="Quick Keys" aria-label="Quick Keys" className="focus-ring inline-flex items-center gap-1 p-2 text-xs whitespace-nowrap" onClick={() => setOpen(true)}><Keyboard size={18}/><span className="hidden xl:inline">Quick Keys</span></button>
    {open && createPortal(<Modal open title="Quick Keys" onClose={() => setOpen(false)}>
      {actions.map(([label]) => <label key={label} className="flex items-center justify-between border-b border-border py-2">{label}
        <select className="rounded-lg border border-border bg-surface p-2" value={bindings[label] || ''} onChange={e => assign(label,e.target.value)}>
          <option value="">Off</option>
          {Array.from('abcdefghijklmnopqrstuvwxyz0123456789', letter => <option key={letter} value={letter} disabled={Object.values(bindings).includes(letter) && bindings[label] !== letter}>{letter.toUpperCase()}</option>)}
        </select>
      </label>)}
    </Modal>,document.body)}
  </>
}
