import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, SlidersHorizontal, Plus, X } from 'lucide-react'
import { useMediaQuery } from '../../hooks/useDesktopWorkspace'
import { useFocusTrap } from '../../hooks/useFocusTrap'

export default function ProjectGalleryTools({ children, onCreate }: { children: ReactNode; onCreate: () => void }) {
  const wide = useMediaQuery('(min-width: 1100px)')
  const [collapsed, setCollapsed] = useState(false)
  const [open, setOpen] = useState(false)
  const drawer = useRef<HTMLElement>(null)
  useFocusTrap(drawer, open)
  useEffect(() => { setCollapsed(false); setOpen(false) }, [wide])
  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [open])
  const docked = wide && !collapsed
  const content = <>
    <header><h1>Projects</h1><button type="button" aria-label={docked ? 'Collapse project tools' : 'Close project tools'} onClick={() => { setCollapsed(true); setOpen(false) }}>{docked ? <ChevronLeft size={18}/> : <X size={20}/>}</button></header>
    <button type="button" className="workbench-new-project" onClick={() => { setOpen(false); onCreate() }}><Plus size={18}/> New project</button>
    {children}
  </>
  return <>
    {docked ? <aside className="workbench-project-tools" aria-label="Project tools">{content}</aside> : <aside className="workbench-project-rail" aria-label="Project tools"><button type="button" title="Project tools" aria-label="Expand project tools" onClick={() => { if (wide) setCollapsed(false); else setOpen(true) }}><SlidersHorizontal size={20}/></button><button type="button" title="New project" aria-label="New project" onClick={onCreate}><Plus size={20}/></button></aside>}
    {open && <div className="workbench-tools-overlay"><div className="workbench-tools-backdrop" onClick={() => setOpen(false)}/><aside ref={drawer} className="workbench-project-tools workbench-tools-drawer" role="dialog" aria-modal="true" aria-label="Project tools">{content}</aside></div>}
  </>
}
