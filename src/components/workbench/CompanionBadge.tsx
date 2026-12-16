import { useEffect, useRef, useState } from 'react'
import { Check, ListChecks, MessagesSquare, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import comet from '../../../desktop/companions/Comet.svg'
import nova from '../../../desktop/companions/Nova.svg'
import fuzz from '../../../desktop/companions/Fuzz.svg'
import './CompanionBadge.css'

const faces = { Comet: comet, Nova: nova, Fuzz: fuzz }
type Face = keyof typeof faces
const names = Object.keys(faces) as Face[]
const valid = (value: unknown): value is Face => names.some(name => name === value)
const storageKey = 'checkmark.workspace.badge'
function savedFace(): Face {
  try {
    const saved = localStorage.getItem(storageKey)
    if (valid(saved)) return saved
  } catch { /* Private browsing can restrict storage. */ }
  return 'Fuzz'
}

declare global {
  interface Window {
    workspaceCompanion?: { subscribe: (listener: (name: string | null) => void) => () => void }
  }
}

export default function CompanionBadge() {
  const [local, setLocal] = useState(savedFace)
  const [linked, setLinked] = useState<Face | null>(null)
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const face = linked ?? local
  const desktop = navigator.userAgent.includes('CheckmarkWorkspaceDesktop/')
  useEffect(() => window.workspaceCompanion?.subscribe(name => setLinked(valid(name) ? name : null)), [])
  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); trigger.current?.focus() }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  function select(name: Face) {
    setLocal(name)
    try { localStorage.setItem(storageKey, name) } catch { /* Keep the choice in memory. */ }
  }
  return <div ref={root} className="studio-buddy">
    <button type="button" ref={trigger} aria-expanded={open} aria-controls={open ? 'companion-panel' : undefined}
      aria-label={face + ' · Workspace companion'} title={face + ' · Workspace companion'}
      className="studio-buddy-trigger" onClick={() => setOpen(!open)}>
      <svg width="36" height="24" viewBox="0 0 36 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M1 12h3m4-2v4m4-8v12m4-16v20m4-14v8m4-11v14m4-9v4m4-2h3"/>
      </svg>
      <img src={faces[face]} alt="" />
    </button>
    {open && <section id="companion-panel" aria-label="Workspace companion" className="studio-buddy-panel">
      <header>
        <span>{linked ? 'Desktop companion' : 'Workspace companion'}</span>
        <button type="button" aria-label="Close companion panel" onClick={() => { setOpen(false); trigger.current?.focus() }}><X size={16}/></button>
      </header>
      {linked ? <div className="studio-linked">
        <img src={faces[linked]} alt=""/><div><strong>{linked}</strong><p>Change your pet in View → Choose companion.</p></div>
      </div> : <>
        <div className="studio-choices" role="group" aria-label="Choose a header icon">
          {names.map(name => <button key={name} type="button" aria-pressed={face === name} onClick={() => select(name)}>
            <img src={faces[name]} alt=""/>{name}{face === name && <Check size={14} strokeWidth={3} aria-hidden="true"/>}
          </button>)}
        </div>
        <p>{desktop ? 'This changes the header icon. For the floating pet, use View → Choose companion.' : 'Choose a face for this browser. Floating pets live in the desktop app.'}</p>
      </>}
      <footer>
        <Link to="/daily" onClick={() => setOpen(false)}><ListChecks size={16}/>My tasks</Link>
        <Link to="/messages" onClick={() => setOpen(false)}><MessagesSquare size={16}/>Messages</Link>
      </footer>
    </section>}
  </div>
}
