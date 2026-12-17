import { useEffect, useRef, useState } from 'react'
import { Check, ListChecks, MessagesSquare, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import comet from '../../../desktop/companions/Comet.svg'
import nova from '../../../desktop/companions/Nova.svg'
import fuzz from '../../../desktop/companions/Fuzz.svg'
import './CompanionBadge.css'
import { desktopRelease } from '../app/desktopRelease'

function DesktopUpdateCheck() {
  const [status, setStatus] = useState('')
  const [download, setDownload] = useState<string | null>(null)
  async function check() {
    setStatus('Checking…')
    setDownload(null)
    try {
      const response = await fetch(import.meta.env.BASE_URL + 'app-release.json', {
        cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(12000),
      })
      const release = response.ok && desktopRelease(navigator.userAgent, (await response.json()).desktopVersion)
      if (!release) throw new Error()
      setDownload(release.download)
      setStatus(release.download ? 'Version ' + release.latest + ' available' : 'Desktop is up to date · ' + release.installed)
    } catch { setStatus('Could not check for updates. Try again.') }
  }
  return <div className="desktop-update-check">
    <button type="button" disabled={status === 'Checking…'} onClick={check}>Check for updates</button>
    <p role="status">{status}</p>
    {download && <a href={download} target="_blank" rel="noreferrer">Download update</a>}
  </div>
}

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
      {desktop && <DesktopUpdateCheck />}
      <footer>
        <Link to="/daily" onClick={() => setOpen(false)}><ListChecks size={16}/>My tasks</Link>
        <Link to="/messages" onClick={() => setOpen(false)}><MessagesSquare size={16}/>Messages</Link>
      </footer>
    </section>}
  </div>
}
