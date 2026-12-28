import '../WorkspaceShortcuts.css'
import { lazy, Suspense, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { UploadCloud, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useFocusTrap } from '../../hooks/useFocusTrap'
const MediaWorkspace = lazy(() => import('../../pages/AddMedia').then(module => ({ default: module.MediaWorkspace })))

export default function MediaShortcut() {
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  useFocusTrap(panel, open && !previewOpen)
  return <>
    <button type="button" aria-label="Add media" title="Add media" aria-haspopup="dialog" aria-expanded={open} onClick={() => { setMounted(true); setOpen(true) }} className="workspace-top-shortcut focus-ring"><UploadCloud size={18} /><span>Add media</span></button>
    {mounted && createPortal(<div hidden={!open} className="workspace-overlay workspace-media-overlay" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false) }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="quick-media-title" className="workspace-media-drawer" onKeyDown={event => { if (event.key === 'Escape' && !previewOpen) { event.stopPropagation(); setOpen(false) } }}>
        <header className="workspace-drawer-head"><h2 id="quick-media-title">Add media</h2><div className="flex items-center gap-4"><Link to="/add-media" onClick={() => setOpen(false)} className="text-sm text-gold focus-ring">Library ↗</Link><button type="button" aria-label="Close media drawer" onClick={() => setOpen(false)} className="focus-ring"><X size={20} /></button></div></header>
        <div className="p-5"><Suspense fallback={<p role="status">Loading media…</p>}><MediaWorkspace compact onPreviewChange={setPreviewOpen} /></Suspense></div>
      </div>
    </div>, document.body)}
  </>
}
