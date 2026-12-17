import { isSampleMode } from '../preview/sampleMode'
import { supabase } from './supabase'

// 2026-12-16 — Read-only Dropbox folder browsing for the Media page.
// Paths are relative to the Dropbox App Folder (/Apps/CHECKMARK MEDIA):
// "" is the root, "/Richard Baca", "/Social Media Drafts/Ready to Post".

export const SOCIAL_DRAFTS_PATH = '/Social Media Drafts'
export const SOCIAL_DRAFTS_NAME = 'Social Media Drafts'

export interface MediaFolderEntry {
  kind: 'file' | 'folder'
  id: string | null
  name: string
  path: string
  size: number | null
  modified: string | null
}

export type MediaFileKind = 'Images' | 'Video' | 'Audio' | 'Caption' | 'Documents'

const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'heic', 'heif', 'tiff', 'tif', 'bmp', 'svg']
const VIDEO_EXTS = ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v', 'mpeg', 'mpg']
const AUDIO_EXTS = ['wav', 'mp3', 'aiff', 'aif', 'flac', 'm4a', 'ogg', 'aac', 'opus', 'wma']

export function fileExtension(name: string): string {
  return name.includes('.') ? name.split('.').pop()!.toLowerCase() : ''
}

export function folderFileKind(name: string): MediaFileKind {
  const ext = fileExtension(name)
  if (IMAGE_EXTS.includes(ext)) return 'Images'
  if (VIDEO_EXTS.includes(ext)) return 'Video'
  if (AUDIO_EXTS.includes(ext)) return 'Audio'
  if (ext === 'txt') return 'Caption'
  return 'Documents'
}

export function isSocialDraftsPath(path: string): boolean {
  const lower = path.toLowerCase()
  return lower === SOCIAL_DRAFTS_PATH.toLowerCase() || lower.startsWith(SOCIAL_DRAFTS_PATH.toLowerCase() + '/')
}

/** Team folders at the app-folder root, without the Social Media Drafts folder. */
export function rawTeamFolders(entries: MediaFolderEntry[]): MediaFolderEntry[] {
  return entries
    .filter(entry => entry.kind === 'folder' && entry.name.trim().toLowerCase() !== SOCIAL_DRAFTS_NAME.toLowerCase())
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function sortFolderEntries(entries: MediaFolderEntry[]): MediaFolderEntry[] {
  return [...entries].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1
    if (a.kind === 'file') {
      const byDate = (b.modified ?? '').localeCompare(a.modified ?? '')
      if (byDate) return byDate
    }
    return a.name.localeCompare(b.name)
  })
}

export function parentPath(path: string): string {
  const index = path.lastIndexOf('/')
  return index <= 0 ? '' : path.slice(0, index)
}

function sampleMode(): boolean {
  return (import.meta.env.DEV || __SAMPLE_BUILD__) && isSampleMode()
}

async function invoke<T extends { ok: boolean; error?: string }>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>('upload-to-dropbox', { body })
  if (error || !data?.ok) {
    const message = data?.error ?? error?.message ?? 'Dropbox request failed'
    if (/unknown action/i.test(message)) {
      throw new Error('Folder browsing needs the updated Dropbox function to be deployed.')
    }
    throw new Error(message)
  }
  return data
}

export async function listMediaFolder(path: string): Promise<MediaFolderEntry[]> {
  if (sampleMode()) {
    const { sampleListMediaFolder } = await import('../preview/mediaFolderSamples')
    return sampleListMediaFolder(path)
  }
  const data = await invoke<{ ok: boolean; error?: string; entries?: MediaFolderEntry[] }>({ action: 'list-folder', path })
  return data.entries ?? []
}

export async function getMediaFileLink(entry: MediaFolderEntry): Promise<string | null> {
  if (sampleMode()) {
    const { sampleMediaFileLink } = await import('../preview/mediaFolderSamples')
    return sampleMediaFileLink(entry)
  }
  const data = await invoke<{ ok: boolean; error?: string; link?: string | null }>({ action: 'file-link', file_id: entry.id, path: entry.path })
  return data.link ?? null
}

export async function readMediaTextFile(entry: MediaFolderEntry): Promise<{ text: string; truncated: boolean }> {
  if (sampleMode()) {
    const { sampleReadMediaText } = await import('../preview/mediaFolderSamples')
    return sampleReadMediaText(entry)
  }
  const data = await invoke<{ ok: boolean; error?: string; text?: string; truncated?: boolean }>({ action: 'read-text', file_id: entry.id, path: entry.path, name: entry.name })
  return { text: data.text ?? '', truncated: Boolean(data.truncated) }
}

export function formatMediaBytes(n: number | null): string {
  if (n === null) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`
}

export function formatMediaDate(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
}
