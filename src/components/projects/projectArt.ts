export interface ProjectArtOption {
  id: string
  src: string
  srcLight: string
  label: string
  phrases: string[]
  keywords: string[]
}

function art(id: string, file: string, label: string, phrases: string[], keywords: string[]): ProjectArtOption {
  return {
    id,
    src: `/project-art/${file}.png`,
    srcLight: `/project-art/${file}-light.png`,
    label,
    phrases,
    keywords,
  }
}

export const PROJECT_ART_CATALOG: ProjectArtOption[] = [
  art('gold-mic', 'mic', 'Microphone', ['echoes in gold', 'echoes'], ['gold', 'echo', 'vocal', 'podcast', 'mic']),
  art('after-hours', 'headphones', 'Headphones', ['after hours'], ['night', 'club', 'late night', 'dj', 'listen', 'review', 'monitor', 'headphones']),
  art('vinyl', 'cd', 'Disc', ['long way home', 'long way'], ['vinyl', 'album', 'turntable', 'lp', 'artwork', 'cd', 'release']),
  art('live-stage', 'guitar-amp', 'Guitar and amp', ['northline'], ['live', 'sessions', 'session', 'stage', 'concert', 'performance', 'guitar', 'amp', 'band']),
  art('piano', 'piano', 'Piano', ['holiday special', 'holiday'], ['festive', 'christmas', 'piano', 'keys']),
  art('studio-room', 'patchbay', 'Patchbay', ['studio b', 'refresh'], ['renovat', 'closet', 'floor plan', 'storage', 'gear', 'cable', 'wiring', 'studio']),
  art('mix-desk', 'fader-rack', 'Fader rack', ['mix and master', 'mix & master'], ['mix', 'console', 'mixing']),
  art('vu-rack', 'vu-rack', 'VU meters', [], ['master', 'mastering', 'meter', 'analog', 'rack', 'audio']),
  art('brainstorm', 'brainstorm', 'Brainstorm', ['brain storm'], ['brainstorm', 'idea', 'concept', 'strategy', 'roadmap', 'learn', 'research']),
  art('website', 'website', 'Website', ['relaunch', 'checkmarkaudio.com'], ['website', 'web', 'site', 'seo', 'landing', 'page', 'domain']),
  art('app', 'app', 'App', ['workspace app'], ['app', 'workspace', 'dashboard', 'software', 'portal', 'feature', 'bug', 'ios', 'phone']),
  art('checklist', 'checklist', 'Checklist', [], ['task', 'checklist', 'todo', 'edits', 'admin', 'onboarding', 'process', 'audit']),
  art('calendar', 'calendar', 'Calendar', [], ['calendar', 'schedule', 'booking', 'launch', 'event', 'deadline', 'tour', 'date']),
]

export interface ProjectArtInput {
  id: string
  title: string
  objective?: string | null
  cover_url?: string | null
}

export interface ResolvedProjectArt {
  id: string
  src: string
  srcLight: string
  custom: boolean
}

export function artTransitionName(projectId: string): string {
  return `part${projectId.replace(/[^a-zA-Z0-9]/g, '') || 'x'}`
}

function hashKey(value: string): number {
  let hash = 0
  for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) | 0
  return Math.abs(hash)
}

export function scoreProjectArt(art: ProjectArtOption, title: string, description: string): number {
  let score = 0
  for (const phrase of art.phrases) {
    if (title.includes(phrase)) score += 8
    else if (description.includes(phrase)) score += 4
  }
  for (const keyword of art.keywords) {
    if (title.includes(keyword)) score += 3
    else if (description.includes(keyword)) score += 1
  }
  return score
}

function fromCatalog(item: ProjectArtOption): ResolvedProjectArt {
  return { id: item.id, src: item.src, srcLight: item.srcLight, custom: false }
}

export function resolveProjectArt(project: ProjectArtInput): ResolvedProjectArt {
  const custom = project.cover_url?.trim()
  if (custom && !custom.startsWith('/project-art/')) {
    return { id: 'custom', src: custom, srcLight: custom, custom: true }
  }
  // A leftover cover_url from a catalog path is treated as catalog art below.

  const title = project.title.toLowerCase()
  const description = (project.objective ?? '').toLowerCase()
  let best = PROJECT_ART_CATALOG[0]!
  let bestScore = -1
  for (const item of PROJECT_ART_CATALOG) {
    const score = scoreProjectArt(item, title, description)
    if (score > bestScore) {
      best = item
      bestScore = score
    }
  }
  if (bestScore <= 0) {
    best = PROJECT_ART_CATALOG[hashKey(project.id || title) % PROJECT_ART_CATALOG.length]!
  }
  return fromCatalog(best)
}

const SMALL_WORDS = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'in', 'on', 'for', 'to'])

export function projectInitials(title: string): string {
  const raw = title.trim().split(/\s+/).filter(Boolean)
  const significant = raw.filter((word) => !SMALL_WORDS.has(word.toLowerCase()))
  const words = significant.length >= 2 ? significant : raw
  if (words.length === 0) return 'P'
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase()
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase()
}
