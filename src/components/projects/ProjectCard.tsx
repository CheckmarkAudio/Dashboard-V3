import { projectSurfaceName, projectTone } from './projectPresentation'
import { useDesktopWorkspace } from '../../hooks/useDesktopWorkspace'
import { CalendarDays, Plus } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import type { Project } from '../../lib/queries/projects'
import { artTransitionName, resolveProjectArt } from './projectArt'
import { useStoredProjectArt } from './useStoredProjectArt'
import { useCardTilt } from './useCardTilt'
import { navigateWithTransition } from './navigateWithTransition'
import './ProjectGrid.css'
import './ProjectDeclutter.css'

function ProjectCover({
  project,
  className,
}: {
  project: Pick<Project, 'id' | 'title' | 'objective'> & { cover_url?: string | null }
  className?: string
}) {
  const { storedId } = useStoredProjectArt(project.id)
  const art = resolveProjectArt(project, storedId)
  const name = artTransitionName(project.id)
  if (art.custom) {
    return (
      <img
        className={className}
        src={art.src}
        alt=""
        loading="lazy"
        decoding="async"
        style={{ viewTransitionName: name }}
      />
    )
  }
  return (
    <span className={`project-art-pair${className ? ` ${className}` : ''}`} style={{ viewTransitionName: name }}>
      <img className="project-art-img is-light" src={art.srcLight} alt="" loading="lazy" decoding="async" />
      <img className="project-art-img is-dark" src={art.src} alt="" loading="lazy" decoding="async" aria-hidden="true" />
    </span>
  )
}

function dateLabel(value: string | null): string {
  if (!value) return ''
  return new Date(`${value}T12:00:00`).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function ProjectCard({ project, href, previewHover = false, layout = 'tile' }: {
  project: Pick<Project, 'id' | 'title'>
  href: string
  previewHover?: boolean
  layout?: 'tile' | 'row'
}) {
  const navigate = useNavigate()
  const desktop = useDesktopWorkspace()
  const tilt = useCardTilt()
  return (
    <Link
      ref={tilt.ref as never}
      to={href}
      className={`project-card focus-ring${previewHover ? ' is-preview-hover' : ''}${layout === 'row' ? ' is-row' : ''}`}
      data-workbench-tone={projectTone(project.id)}
      style={{ viewTransitionName: desktop ? projectSurfaceName(project.id) : undefined }}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
        event.preventDefault()
        navigateWithTransition(navigate, href)
      }}
    >
      <h2 className="project-card-title">{project.title}</h2>
    </Link>
  )
}

export function NewProjectTile({ onClick }: { onClick: () => void }) {
  const tilt = useCardTilt()
  return (
    <button
      ref={tilt.ref as never}
      type="button"
      className="project-card-add focus-ring"
      onClick={onClick}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
    >
      <span className="project-card-art" aria-hidden="true" />
      <span className="project-card-add-slot" aria-hidden="true" />
      <span className="project-card-corners" aria-hidden="true" />
      <span className="project-card-add-icon" aria-hidden="true"><Plus size={26} /></span>
      <span className="project-card-add-label">New project</span>
    </button>
  )
}

export function ProjectGridSkeleton() {
  return (
    <div className="project-grid" aria-hidden="true">
      <div className="project-card-skeleton" />
      <div className="project-card-skeleton" />
      <div className="project-card-skeleton" />
    </div>
  )
}

export function ProjectHero({
  project,
  actions,
  progress = 0,
  onAddDetails,
}: {
  project: Pick<Project, 'id' | 'title' | 'objective' | 'status' | 'target_date'> & { cover_url?: string | null }
  actions?: ReactNode
  progress?: number
  eyebrow?: ReactNode
  onAddDetails?: () => void
}) {
  const description = project.objective?.trim() ?? ''
  const hasDetails = Boolean(description || project.target_date)
  return (
    <header className="project-hero is-compact">
      <div className="project-hero-art">
        <ProjectCover project={project} />
      </div>
      <div className="project-hero-main">
        <div className="project-hero-titlerow">
          <h1 className="project-hero-title">{project.title}</h1>
          <span className="project-card-gem" data-status={project.status}>{project.status === 'paused' ? 'Paused' : project.status}</span>
        </div>
        {project.target_date && (
          <p className="project-hero-meta">
            <CalendarDays size={13} aria-hidden="true" />
            {dateLabel(project.target_date)}
          </p>
        )}
        {description && <p className="project-hero-copy">{description}</p>}
        {!hasDetails && onAddDetails && (
          <button type="button" className="project-hero-add focus-ring" onClick={onAddDetails}>+ Add details</button>
        )}
      </div>
      {actions && <div className="project-hero-actions">{actions}</div>}
      <span className="project-card-progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></span>
    </header>
  )
}
