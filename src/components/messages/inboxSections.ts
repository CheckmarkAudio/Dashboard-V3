import type { DmThread } from '../../lib/queries/dms'

export function inboxSections<T extends Pick<DmThread, 'channel_id' | 'unread_count'>>(threads: T[], pins: string[]) {
  const byId = new Map(threads.map(thread => [thread.channel_id, thread]))
  const pinned: T[] = []
  for (const id of pins) {
    const thread = byId.get(id)
    if (thread) pinned.push(thread)
    byId.delete(id)
  }
  // The thread query already orders by most recent activity.
  const unread: T[] = []
  const read: T[] = []
  for (const thread of byId.values()) {
    if (thread.unread_count > 0) unread.push(thread)
    else read.push(thread)
  }
  return {pinned, unread, read}
}
