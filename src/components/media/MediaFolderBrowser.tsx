import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Folder,
  Headphones,
  Inbox,
  Loader2,
  Megaphone,
  RefreshCw,
  Users,
  Video,
  X,
} from 'lucide-react'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import {
  SOCIAL_DRAFTS_PATH,
  fileExtension,
  folderFileKind,
  formatMediaBytes,
  formatMediaDate,
  getMediaFileLink,
  listMediaFolder,
  parentPath,
  rawTeamFolders,
  readMediaTextFile,
  sortFolderEntries,
  type MediaFolderEntry,
} from '../../lib/mediaFolders'
import './MediaFolderBrowser.css'

export type MediaSource = 'raw' | 'drafts'

const DRAFT_TABS = [
  { label: 'Ready to Post', path: SOCIAL_DRAFTS_PATH + '/Ready to Post' },
  { label: 'Posted', path: SOCIAL_DRAFTS_PATH + '/Posted' },
]

function useFolder(path: string | null) {
  return useQuery({
    queryKey: ['media-folder', path?.toLowerCase() ?? null],
    enabled: path !== null,
    staleTime: 30_000,
    retry: 1,
    queryFn: () => listMediaFolder(path ?? ''),
  })
}

function useFileLink(entry: MediaFolderEntry | null, enabled: boolean) {
  return useQuery({
    queryKey: ['media-file-link', entry?.id ?? entry?.path ?? null],
    enabled: Boolean(entry) && enabled,
    staleTime: 1000 * 60 * 60 * 3,
    gcTime: 1000 * 60 * 60 * 3,
    retry: 1,
    queryFn: () => getMediaFileLink(entry!),
  })
}

function KindIcon({ entry, size = 26 }: { entry: MediaFolderEntry; size?: number }) {
  if (entry.kind === 'folder') return <Folder size={size} strokeWidth={1.5} />
  const kind = folderFileKind(entry.name)
  const Icon = kind === 'Images' ? Camera : kind === 'Video' ? Video : kind === 'Audio' ? Headphones : FileText
  return <Icon size={size} strokeWidth={1.5} />
}

function FolderThumb({ entry }: { entry: MediaFolderEntry }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(false)
  const [thumbFailed, setThumbFailed] = useState(false)
  const [originalFailed, setOriginalFailed] = useState(false)
  const kind = folderFileKind(entry.name)
  const visual = entry.kind === 'file' && (kind === 'Images' || kind === 'Video')
  useEffect(() => {
    const element = ref.current
    if (!element || !visual) return
    if (!('IntersectionObserver' in window)) { setVisible(true); return }
    const observer = new IntersectionObserver(items => {
      if (items.some(item => item.isIntersecting)) { setVisible(true); observer.disconnect() }
    }, { rootMargin: '150px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [visual])
  const thumb = useQuery({
    queryKey: ['dropbox-thumb', entry.id, 'w640h480'],
    enabled: visible && Boolean(entry.id),
    staleTime: Infinity,
    gcTime: 1000 * 60 * 30,
    retry: 0,
    queryFn: async (): Promise<string | null> => {
      const { supabase } = await import('../../lib/supabase')
      const { data, error } = await supabase.functions.invoke<{ ok: boolean; b64?: string; mime?: string }>('upload-to-dropbox', {
        body: { action: 'thumbnail', file_id: entry.id, size: 'w640h480' },
      })
      if (error) throw new Error(error.message)
      return data?.ok && data.b64 ? `data:${data.mime ?? 'image/jpeg'};base64,${data.b64}` : null
    },
  })
  const thumbSrc = thumb.data && !thumbFailed ? thumb.data : ''
  const needOriginal = visible && kind === 'Images' && (!entry.id || (!thumb.isPending && !thumbSrc)) && !originalFailed
  const original = useFileLink(entry, needOriginal)
  const src = thumbSrc || (needOriginal && original.data ? original.data : '')
  return <span ref={ref} className="mfb-thumb" aria-hidden="true">
    <span className="mfb-thumb-glyph" style={{ visibility: src ? 'hidden' : 'visible' }}><KindIcon entry={entry} size={34} /></span>
    {src && (thumbSrc || kind === 'Images') && <img src={src} alt="" loading="lazy" decoding="async"
      onError={() => { if (thumbSrc) setThumbFailed(true); else setOriginalFailed(true) }} />}
    {entry.kind === 'file' && <span className="mfb-ext">{fileExtension(entry.name).slice(0, 7).toUpperCase() || 'FILE'}</span>}
  </span>
}

function CaptionCard({ entry, onOpen }: { entry: MediaFolderEntry; onOpen: () => void }) {
  const caption = useQuery({
    queryKey: ['media-text', entry.id ?? entry.path],
    staleTime: 60_000,
    retry: 1,
    queryFn: () => readMediaTextFile(entry),
  })
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    if (!caption.data) return
    try {
      await navigator.clipboard.writeText(caption.data.text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch { /* Clipboard blocked: opening the caption still allows manual copy. */ }
  }
  return <article className="mfb-caption-card">
    <button type="button" className="mfb-caption-open focus-ring" onClick={onOpen} aria-label={`Read caption ${entry.name}`}>
      <span className="mfb-caption-label"><FileText size={14} aria-hidden="true" /> Caption · {entry.name}</span>
      {caption.isPending ? <span className="mfb-caption-text mfb-muted">Loading caption…</span>
        : caption.isError ? <span className="mfb-caption-text mfb-muted">Caption unavailable. {caption.error instanceof Error ? caption.error.message : ''}</span>
        : <span className="mfb-caption-text">{caption.data.text || '(empty caption)'}</span>}
    </button>
    <div className="mfb-caption-actions">
      <button type="button" className="studio-secondary focus-ring" onClick={copy} disabled={!caption.data}>
        {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? 'Copied' : 'Copy caption'}
      </button>
    </div>
  </article>
}

function FilePreview({ entry, onClose }: { entry: MediaFolderEntry; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(ref, true)
  const kind = folderFileKind(entry.name)
  const isCaption = kind === 'Caption'
  const link = useFileLink(entry, !isCaption)
  const caption = useQuery({
    queryKey: ['media-text', entry.id ?? entry.path],
    enabled: isCaption,
    staleTime: 60_000,
    retry: 1,
    queryFn: () => readMediaTextFile(entry),
  })
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const copy = async () => {
    if (!caption.data) return
    try {
      await navigator.clipboard.writeText(caption.data.text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch { /* ignore */ }
  }
  const src = link.data ?? ''
  return <div ref={ref} role="dialog" aria-modal="true" aria-label={`Preview ${entry.name}`} className="mfb-preview" onClick={onClose}>
    <button type="button" onClick={onClose} className="mfb-preview-close focus-ring" aria-label="Close preview"><X size={18} /></button>
    <figure className={`mfb-preview-body ${isCaption ? 'mfb-preview-caption' : ''}`} onClick={event => event.stopPropagation()}>
      {isCaption ? (
        <div className="mfb-caption-reader">
          <p className="mfb-caption-label"><FileText size={14} aria-hidden="true" /> Caption</p>
          {caption.isPending ? <p className="mfb-muted">Loading caption…</p>
            : caption.isError ? <p className="mfb-muted">Caption unavailable. {caption.error instanceof Error ? caption.error.message : ''}</p>
            : <pre>{caption.data.text || '(empty caption)'}</pre>}
          {caption.data?.truncated && <p className="mfb-muted">Showing the first part of this file only.</p>}
        </div>
      ) : link.isPending ? <p className="mfb-preview-status"><Loader2 size={18} className="animate-spin" /> Loading preview…</p>
        : !src || link.isError || failed ? <div className="mfb-preview-status"><KindIcon entry={entry} size={48} /><span>Preview unavailable for this file. Open it in Dropbox instead.</span></div>
        : kind === 'Images' ? <img src={src} alt={entry.name} onError={() => setFailed(true)} />
        : kind === 'Video' ? <video src={src} controls playsInline preload="metadata" onError={() => setFailed(true)} />
        : kind === 'Audio' ? <audio src={src} controls preload="metadata" onError={() => setFailed(true)} />
        : <div className="mfb-preview-status"><KindIcon entry={entry} size={48} /><span>No inline preview for this file type.</span></div>}
      <figcaption className="mfb-preview-foot">
        <span className="mfb-preview-name">{entry.name}</span>
        <span className="mfb-muted">{[formatMediaBytes(entry.size), formatMediaDate(entry.modified)].filter(Boolean).join(' · ')}</span>
        <span className="mfb-preview-buttons">
          {isCaption && <button type="button" className="studio-primary focus-ring" onClick={copy} disabled={!caption.data}>
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? 'Copied' : 'Copy caption'}
          </button>}
          {src && !isCaption && <a href={src} target="_blank" rel="noopener noreferrer" className="studio-secondary focus-ring">Open original <ExternalLink size={12} aria-hidden="true" /></a>}
        </span>
      </figcaption>
    </figure>
  </div>
}

export function MediaSourceSwitch({ source, onChange }: { source: MediaSource; onChange: (source: MediaSource) => void }) {
  return <div className="mfb-source-switch" role="tablist" aria-label="Media source">
    <button type="button" role="tab" aria-selected={source === 'raw'} className="focus-ring" onClick={() => onChange('raw')}>
      <Users size={15} aria-hidden="true" /> Raw Media
    </button>
    <button type="button" role="tab" aria-selected={source === 'drafts'} className="focus-ring" onClick={() => onChange('drafts')}>
      <Megaphone size={15} aria-hidden="true" /> Social Media Drafts
    </button>
  </div>
}

export default function MediaFolderBrowser({ source, onPreviewChange }: { source: MediaSource; onPreviewChange?: (open: boolean) => void }) {
  const [rawPath, setRawPath] = useState('')
  const [draftPath, setDraftPath] = useState(DRAFT_TABS[0]!.path)
  const path = source === 'raw' ? rawPath : draftPath
  const setPath = source === 'raw' ? setRawPath : setDraftPath
  const [preview, setPreview] = useState<MediaFolderEntry | null>(null)
  useEffect(() => { onPreviewChange?.(Boolean(preview)) }, [preview, onPreviewChange])

  // Start each folder at its top, even if the previous view was scrolled down.
  const sectionRef = useRef<HTMLElement>(null)
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return }
    const main = sectionRef.current?.closest('.workspace-main')
    if (main && sectionRef.current) {
      const top = sectionRef.current.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop - 12
      if (main.scrollTop > top) main.scrollTo({ top: Math.max(0, top) })
    }
  }, [path, source])

  const root = useFolder(source === 'raw' && rawPath === '' ? '' : null)
  const listing = useFolder(source === 'raw' && rawPath === '' ? null : path)
  const query = source === 'raw' && rawPath === '' ? root : listing

  const entries = useMemo(() => sortFolderEntries(query.data ?? []), [query.data])
  const folders = entries.filter(entry => entry.kind === 'folder')
  const files = entries.filter(entry => entry.kind === 'file')
  const captions = files.filter(entry => folderFileKind(entry.name) === 'Caption')
  const media = files.filter(entry => folderFileKind(entry.name) !== 'Caption')

  const crumbs = useMemo(() => {
    if (source === 'raw') {
      if (!rawPath) return []
      return rawPath.split('/').filter(Boolean).map((name, index, all) => ({ name, path: '/' + all.slice(0, index + 1).join('/') }))
    }
    const tab = DRAFT_TABS.find(item => draftPath.toLowerCase().startsWith(item.path.toLowerCase()))
    if (!tab) return []
    const rest = draftPath.slice(tab.path.length).split('/').filter(Boolean)
    return rest.map((name, index) => ({ name, path: tab.path + '/' + rest.slice(0, index + 1).join('/') }))
  }, [source, rawPath, draftPath])

  const activeDraftTab = DRAFT_TABS.find(item => draftPath.toLowerCase().startsWith(item.path.toLowerCase())) ?? DRAFT_TABS[0]!
  const atTop = source === 'raw' ? rawPath === '' : DRAFT_TABS.some(item => item.path.toLowerCase() === draftPath.toLowerCase())
  const teams = rawTeamFolders(root.data ?? [])
  const rootFiles = (root.data ?? []).filter(entry => entry.kind === 'file')

  const fileMeta = (entry: MediaFolderEntry) => [formatMediaBytes(entry.size), formatMediaDate(entry.modified)].filter(Boolean).join(' · ')

  return <section ref={sectionRef} className="mfb media-library-panel rounded-2xl border border-border-strong bg-surface overflow-hidden" aria-label={source === 'raw' ? 'Raw media folders' : 'Social media drafts'}>
    {source === 'drafts' && <div className="mfb-draft-tabs" role="tablist" aria-label="Draft status">
      {DRAFT_TABS.map(tab => <button key={tab.path} type="button" role="tab" aria-selected={activeDraftTab.path === tab.path} className="focus-ring"
        onClick={() => setDraftPath(tab.path)}>{tab.label}</button>)}
    </div>}

    <header className="mfb-head">
      <div className="mfb-head-title">
        {!atTop && <button type="button" className="mfb-back focus-ring" onClick={() => setPath(parentPath(path))} aria-label="Back to parent folder"><ArrowLeft size={18} /></button>}
        <div className="min-w-0">
          {/* At the top of Ready to Post / Posted the tabs already name the folder, so skip the repeated heading. */}
          {!(source === 'drafts' && atTop) && <nav className="mfb-crumbs" aria-label="Folder path">
            {source === 'raw'
              ? <button type="button" className="focus-ring" onClick={() => setRawPath('')} disabled={!rawPath}>Team folders</button>
              : <button type="button" className="focus-ring" onClick={() => setDraftPath(activeDraftTab.path)} disabled={atTop}>{activeDraftTab.label}</button>}
            {crumbs.map((crumb, index) => <span key={crumb.path} className="mfb-crumb">
              <ChevronRight size={12} aria-hidden="true" />
              <button type="button" className="focus-ring" onClick={() => setPath(crumb.path)} disabled={index === crumbs.length - 1}>{crumb.name}</button>
            </span>)}
          </nav>}
          <p className="mfb-sub">
            {source === 'raw' && rawPath === '' ? 'Raw uploads in Dropbox, grouped by team member'
              : query.data ? `${folders.length ? `${folders.length} folder${folders.length === 1 ? '' : 's'} · ` : ''}${files.length} file${files.length === 1 ? '' : 's'}`
              : 'Dropbox folder'}
          </p>
        </div>
      </div>
      <button type="button" className="mfb-refresh focus-ring" onClick={() => void query.refetch()} aria-label="Refresh folder" disabled={query.isFetching}>
        <RefreshCw size={16} className={query.isFetching ? 'animate-spin' : ''} />
      </button>
    </header>

    {query.isError ? <div className="mfb-state mfb-error" role="alert">
      Couldn't load this folder. {query.error instanceof Error ? query.error.message : ''}
      <button type="button" className="studio-secondary focus-ring" onClick={() => void query.refetch()}>Try again</button>
    </div> : query.isPending ? <div className="mfb-state"><Loader2 size={18} className="animate-spin" aria-hidden="true" /> Loading…</div>
    : source === 'raw' && rawPath === '' ? <>
      {teams.length === 0 && rootFiles.length === 0 ? <div className="mfb-state"><Inbox size={20} aria-hidden="true" /> No team folders yet.</div>
        : <ul className="mfb-team-grid">
          {teams.map(team => <li key={team.path}>
            <button type="button" className="mfb-team focus-ring" onClick={() => setRawPath(team.path)}>
              <span className="mfb-team-icon"><Folder size={22} strokeWidth={1.6} aria-hidden="true" /></span>
              <span className="mfb-team-name">{team.name}</span>
              <ChevronRight size={16} aria-hidden="true" className="mfb-team-arrow" />
            </button>
          </li>)}
        </ul>}
      {rootFiles.length > 0 && <FileGrid files={rootFiles} onOpen={setPreview} meta={fileMeta} title="Loose files" />}
    </> : entries.length === 0 ? <div className="mfb-state"><Inbox size={20} aria-hidden="true" />
      {source === 'drafts' ? `Nothing in ${atTop ? activeDraftTab.label : 'this folder'} yet.` : 'This folder is empty.'}
    </div> : <>
      {folders.length > 0 && <ul className="mfb-folder-list">
        {folders.map(item => <li key={item.path}>
          <button type="button" className="mfb-folder focus-ring" onClick={() => setPath(item.path)}>
            <Folder size={20} strokeWidth={1.6} aria-hidden="true" />
            <span className="mfb-folder-name">{item.name}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </li>)}
      </ul>}
      {media.length > 0 && <FileGrid files={media} onOpen={setPreview} meta={fileMeta} />}
      {captions.length > 0 && <div className="mfb-captions">
        {captions.map(item => <CaptionCard key={item.path} entry={item} onOpen={() => setPreview(item)} />)}
      </div>}
    </>}

    {preview && <FilePreview key={preview.path} entry={preview} onClose={() => setPreview(null)} />}
  </section>
}

function FileGrid({ files, onOpen, meta, title }: { files: MediaFolderEntry[]; onOpen: (entry: MediaFolderEntry) => void; meta: (entry: MediaFolderEntry) => string; title?: string }) {
  return <div className="mfb-files">
    {title && <p className="mfb-section-label">{title}</p>}
    <ul className="mfb-file-grid">
      {files.map(entry => <li key={entry.path}>
        <button type="button" className="mfb-file focus-ring" onClick={() => onOpen(entry)} aria-label={`Preview ${entry.name}`}>
          <FolderThumb entry={entry} />
          <span className="mfb-file-name" title={entry.name}>{entry.name}</span>
          <span className="mfb-file-meta">{meta(entry)}</span>
        </button>
      </li>)}
    </ul>
  </div>
}
