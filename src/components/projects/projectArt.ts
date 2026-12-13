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
  art('after-hours', 'headphones', 'Headphones', ['after hours'], ['night', 'club', 'late night', 'dj', 'listen', 'review', 'headphones']),
  art('vinyl', 'cd', 'Disc', ['long way home', 'long way'], ['album', 'artwork', 'cd', 'release', 'single']),
  art('live-stage', 'guitar-amp', 'Guitar and amp', ['northline'], ['live', 'sessions', 'session', 'stage', 'concert', 'performance', 'guitar', 'amp', 'band']),
  art('piano', 'piano', 'Piano', ['holiday special', 'holiday'], ['festive', 'christmas', 'piano', 'keys']),
  art('studio-room', 'patchbay', 'Patchbay', ['studio b', 'refresh'], ['renovat', 'closet', 'floor plan', 'storage', 'gear', 'cable', 'wiring', 'studio']),
  art('mix-desk', 'fader-rack', 'Fader rack', ['mix and master', 'mix & master'], ['mix', 'mixing', 'faders']),
  art('vu-rack', 'vu-rack', 'VU meters', [], ['master', 'mastering', 'meter', 'analog', 'rack', 'audio']),
  art('brainstorm', 'brainstorm', 'Brainstorm', ['brain storm'], ['brainstorm', 'idea', 'concept', 'strategy', 'roadmap', 'research']),
  art('website', 'website', 'Website', ['relaunch', 'checkmarkaudio.com'], ['website', 'web', 'site', 'seo', 'landing', 'page', 'domain']),
  art('app', 'app', 'App', ['workspace app'], ['app', 'workspace', 'dashboard', 'software', 'portal', 'feature', 'bug', 'ios', 'phone']),
  art('checklist', 'checklist', 'Checklist', [], ['task', 'checklist', 'todo', 'edits', 'admin', 'onboarding', 'process', 'audit']),
  art('calendar', 'calendar', 'Calendar', [], ['calendar', 'schedule', 'booking', 'event', 'deadline', 'date']),
  art('console', 'console', 'Mixing console', ['mixing console'], ['console', 'soundboard', 'board', 'analog desk']),
  art('monitors', 'monitors', 'Studio monitors', ['studio monitors'], ['monitor', 'speaker', 'playback', 'acoustic', 'room treatment']),
  art('turntable', 'turntable', 'Turntable', [], ['turntable', 'vinyl', 'lp', 'record player', 'dj set']),
  art('synth', 'synth', 'Synth', [], ['synth', 'keyboard', 'sound design', 'beat', 'sample', 'loop']),
  art('drums', 'drums', 'Drum kit', ['drum kit'], ['drum', 'percussion', 'rhythm', 'tracking']),
  art('bass', 'bass', 'Bass guitar', [], ['bass', 'low end', 'groove']),
  art('notes', 'notes', 'Music notes', [], ['song', 'songwriting', 'lyrics', 'compose', 'melody', 'score', 'arrangement']),
  art('megaphone', 'megaphone', 'Megaphone', [], ['promo', 'marketing', 'announce', 'campaign', 'press', 'social', 'outreach', 'rollout']),
  art('camera', 'camera', 'Camera', ['music video'], ['video', 'photo', 'shoot', 'film', 'content', 'camera', 'reels']),
  art('lesson', 'book', 'Lesson book', [], ['lesson', 'course', 'curriculum', 'teach', 'class', 'study', 'guide', 'workshop', 'tutorial', 'learn']),
  art('invoice', 'invoice', 'Invoice', [], ['invoice', 'billing', 'payment', 'budget', 'finance', 'accounting', 'tax', 'contract', 'quote', 'pricing']),
  art('van', 'van', 'Van', [], ['van', 'tour', 'travel', 'logistics', 'transport', 'gig', 'load in']),
  art('rocket', 'rocket', 'Rocket', [], ['launch', 'rocket', 'growth', 'kickoff', 'beta', 'go live']),
  art('palette', 'palette', 'Palette', [], ['design', 'brand', 'logo', 'color', 'poster', 'merch', 'creative', 'graphic']),
]

export function findProjectArt(id: string | null | undefined): ProjectArtOption | undefined {
  return id ? PROJECT_ART_CATALOG.find((item) => item.id === id) : undefined
}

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

const termCache = new Map<string, RegExp>()

/** Word-start match: "app" matches "apps" but not "happy"; "board" does not match "dashboard". */
function hasTerm(text: string, term: string): boolean {
  let pattern = termCache.get(term)
  if (!pattern) {
    pattern = new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
    termCache.set(term, pattern)
  }
  return pattern.test(text)
}

export function scoreProjectArt(art: ProjectArtOption, title: string, description: string): number {
  let score = 0
  for (const phrase of art.phrases) {
    if (title.includes(phrase)) score += 8
    else if (description.includes(phrase)) score += 4
  }
  for (const keyword of art.keywords) {
    if (hasTerm(title, keyword)) score += 3
    else if (hasTerm(description, keyword)) score += 1
  }
  return score
}

function fromCatalog(item: ProjectArtOption): ResolvedProjectArt {
  return { id: item.id, src: item.src, srcLight: item.srcLight, custom: false }
}

/** Keyword auto-pick used when nobody chose art: title phrases, then keywords, then a stable hash. */
export function pickCatalogArt(project: Pick<ProjectArtInput, 'id' | 'title' | 'objective'>): ProjectArtOption {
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
  return best
}

/**
 * Art for a project. Order: uploaded cover (only when uploads exist), an explicit pick (`pickedId`),
 * then the keyword auto-pick.
 */
export function resolveProjectArt(project: ProjectArtInput, pickedId?: string | null): ResolvedProjectArt {
  const custom = project.cover_url?.trim()
  if (custom && !custom.startsWith('/project-art/')) {
    return { id: 'custom', src: custom, srcLight: custom, custom: true }
  }
  const picked = findProjectArt(pickedId)
  if (picked) return fromCatalog(picked)
  return fromCatalog(pickCatalogArt(project))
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
