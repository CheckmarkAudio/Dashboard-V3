import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Sparkles } from 'lucide-react'
import { PROJECT_ART_CATALOG, findProjectArt, pickCatalogArt, type ProjectArtOption } from './projectArt'
import './ProjectArtPicker.css'

export type ArtPick = 'auto' | string

export function ProjectArtPicker({
  value,
  title,
  description,
  onChange,
}: {
  value: ArtPick
  title?: string
  description?: string
  onChange: (value: ArtPick) => void
}) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const autoArt = useMemo(
    () => pickCatalogArt({ id: 'preview', title: title?.trim() || 'New project', objective: description ?? '' }),
    [title, description],
  )
  const selected = value === 'auto' ? autoArt : (findProjectArt(value) ?? autoArt)
  const isAuto = value === 'auto'
  const hasName = Boolean(title?.trim())

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  function choose(next: ArtPick) {
    onChange(next)
    setOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <div className="project-art-picker">
      <p className="project-art-picker-label" id={`${panelId}-label`}>Project art</p>
      <button
        ref={triggerRef}
        type="button"
        className="project-art-picker-trigger focus-ring"
        aria-labelledby={`${panelId}-label`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}
      >
        {isAuto && !hasName
          ? <span className="project-art-thumb project-art-thumb-auto"><Sparkles size={22} aria-hidden="true" /></span>
          : <ArtThumb art={selected} />}
        <span className="project-art-picker-copy">
          <strong>{isAuto ? 'Auto' : selected.label}</strong>
          <span>{isAuto ? (hasName ? `Picks ${selected.label} from the name` : 'Picks art that fits the name') : 'Tap to change · saved on this device'}</span>
        </span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <>
          <div className="app-phone-scrim" role="presentation" onClick={() => setOpen(false)} />
          <div
            id={panelId}
            className="project-art-sheet app-phone-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${panelId}-title`}
          >
            <header className="project-art-sheet-head">
              <h3 id={`${panelId}-title`}>Choose project art</h3>
              <button type="button" className="project-art-sheet-close focus-ring" onClick={() => setOpen(false)}>Done</button>
            </header>
            <div className="project-art-grid app-phone-sheet-body">
              <button
                type="button"
                className="project-art-tile is-auto"
                aria-pressed={isAuto}
                onClick={() => choose('auto')}
              >
                <span className={`project-art-thumb${hasName ? '' : ' project-art-thumb-auto'}`}>
                  {hasName ? <ArtThumb art={autoArt} /> : <Sparkles size={24} aria-hidden="true" />}
                  {hasName && <span className="project-art-auto-badge"><Sparkles size={12} aria-hidden="true" /> Auto</span>}
                </span>
                <span className="project-art-tile-label">Auto</span>
              </button>
              {PROJECT_ART_CATALOG.map((art) => (
                <button
                  key={art.id}
                  type="button"
                  className="project-art-tile"
                  aria-pressed={!isAuto && value === art.id}
                  aria-label={art.label}
                  onClick={() => choose(art.id)}
                >
                  <span className="project-art-thumb"><ArtThumb art={art} /></span>
                  <span className="project-art-tile-label">{art.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>,
        document.body,
      )}
    </div>
  )
}

function ArtThumb({ art }: { art: ProjectArtOption }) {
  return (
    <span className="project-art-pair">
      <img className="project-art-img is-light" src={art.srcLight} alt="" />
      <img className="project-art-img is-dark" src={art.src} alt="" aria-hidden="true" />
    </span>
  )
}
