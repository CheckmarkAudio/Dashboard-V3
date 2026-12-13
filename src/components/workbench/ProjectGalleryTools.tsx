import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { ArrowLeft, ChevronLeft, SlidersHorizontal, Plus, X } from 'lucide-react'
import { useMediaQuery } from '../../hooks/useDesktopWorkspace'
import { useFocusTrap } from '../../hooks/useFocusTrap'

export default function ProjectGalleryTools({ children, onCreate, onBack }: { children: ReactNode; onCreate?: () => void; onBack?: () => void }) {
  const location = useLocation()
  const detail = Boolean(onBack)
  const collapseKey = 'checkmark-project-tools-collapsed'
  const wide = useMediaQuery('(min-width: 1100px)')
  const [collapsed, setCollapsed] = useState(() => { try { return sessionStorage.getItem(collapseKey) === 'true' } catch { return false } })
  const collapse = (next: boolean) => { setCollapsed(next); try { sessionStorage.setItem(collapseKey, String(next)) } catch { /* Browser preference only. */ } }
  const [open, setOpen] = useState(false)
  const drawer = useRef<HTMLElement>(null)
  useFocusTrap(drawer, open)
  useEffect(() => { setOpen(false) }, [wide, location.pathname])
  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [open])
  const docked = wide && !collapsed
  const content = <>
    <header>{detail ? <h2>Projects</h2> : <h1>Projects</h1>}<button type="button" aria-label={docked ? 'Collapse project tools' : 'Close project tools'} onClick={() => { if (docked) collapse(true); setOpen(false) }}>{docked ? <ChevronLeft size={18}/> : <X size={20}/>}</button></header>
    <button type="button" data-context-add={detail ? undefined : "New project"} className="workbench-new-project" onClick={() => { setOpen(false); if (onBack) onBack(); else onCreate?.() }}>{detail ? <ArrowLeft size={18}/> : <Plus size={18}/>} {detail ? 'All projects' : 'New project'}</button>
    {children}
  </>
  return <>
    {docked ? <aside className="workbench-project-tools" aria-label="Project tools">{content}</aside> : <aside className="workbench-project-rail" aria-label="Project tools"><button type="button" title={detail ? "Switch projects" : "Project tools"} aria-label={detail ? "Switch projects" : "Expand project tools"} onClick={() => { if (wide) collapse(false); else setOpen(true) }}><SlidersHorizontal size={20}/></button><button type="button" data-context-add={detail ? undefined : "New project"} title={detail ? "All projects" : "New project"} aria-label={detail ? "All projects" : "New project"} onClick={onBack ?? onCreate}>{detail ? <ArrowLeft size={20}/> : <Plus size={20}/>}</button></aside>}
    {open && <div className="workbench-tools-overlay"><div className="workbench-tools-backdrop" onClick={() => setOpen(false)}/><aside ref={drawer} className="workbench-project-tools workbench-tools-drawer" role="dialog" aria-modal="true" aria-label="Project tools">{content}</aside></div>}
  </>
}
