/** Max simultaneously-open dock windows before the oldest is evicted. */
export const MAX_OPEN = 3

/** Same breakpoint as the phone sheet / bottom-nav layer in PhoneSheets.css. */
export const PHONE_DOCK_MQ = '(max-width: 759px)'

export interface DmDockState {
  /** Open conversation channel_ids, oldest → newest. */
  open: string[]
  /** channel_id → minimized (collapsed to a head). */
  minimized: Record<string, boolean>
}

/**
 * On phones only one expanded window is visible; the rest were previously
 * hidden with CSS while staying mounted, so they kept marking messages read.
 * When `singleExpanded` is true, every other open thread is minimized.
 */
export function openThreadInDock(
  prev: DmDockState,
  channelId: string,
  singleExpanded = false,
): DmDockState {
  const without = prev.open.filter((id) => id !== channelId)
  let open = [...without, channelId]
  const minimized: Record<string, boolean> = { ...prev.minimized, [channelId]: false }
  if (singleExpanded) {
    for (const id of open) {
      if (id !== channelId) minimized[id] = true
    }
  }
  if (open.length > MAX_OPEN) {
    const evicted = open.slice(0, open.length - MAX_OPEN)
    open = open.slice(open.length - MAX_OPEN)
    for (const id of evicted) delete minimized[id]
  }
  return { open, minimized }
}

export function closeThreadInDock(prev: DmDockState, channelId: string): DmDockState {
  const minimized = { ...prev.minimized }
  delete minimized[channelId]
  return { open: prev.open.filter((id) => id !== channelId), minimized }
}

export function toggleMinimizeInDock(
  prev: DmDockState,
  channelId: string,
  singleExpanded = false,
): DmDockState {
  if (!prev.open.includes(channelId)) return prev
  const collapsing = !prev.minimized[channelId]
  const minimized: Record<string, boolean> = { ...prev.minimized, [channelId]: collapsing }
  if (!collapsing && singleExpanded) {
    for (const id of prev.open) {
      if (id !== channelId) minimized[id] = true
    }
  }
  // Expanding on a phone also moves the thread to the end so it is the active one.
  const open = !collapsing && singleExpanded
    ? [...prev.open.filter((id) => id !== channelId), channelId]
    : prev.open
  return { open, minimized }
}

/** Collapse every expanded window except the most recently opened one. */
export function collapseInactiveDockWindows(prev: DmDockState): DmDockState {
  const active = [...prev.open].reverse().find((id) => !prev.minimized[id])
  if (!active) return prev
  let changed = false
  const minimized = { ...prev.minimized }
  for (const id of prev.open) {
    if (id !== active && !minimized[id]) {
      minimized[id] = true
      changed = true
    }
  }
  return changed ? { open: prev.open, minimized } : prev
}

/** A conversation is "visible" (and may be marked read) only when it is expanded and on screen. */
export function shouldMarkDmRead(input: {
  minimized: boolean
  loading: boolean
  visible: boolean
}): boolean {
  return !input.minimized && !input.loading && input.visible
}

/** On a phone, only the most recently opened expanded thread is on screen. */
export function isDockWindowVisible(
  channelId: string,
  state: Pick<DmDockState, 'open' | 'minimized'>,
  singleExpanded: boolean,
): boolean {
  if (state.minimized[channelId]) return false
  if (!singleExpanded) return true
  const active = [...state.open].reverse().find((id) => !state.minimized[id])
  return active === channelId
}
