import { createTool, type ShoppingItem, type ToolBoard } from './model.ts'

export function webLink(value: unknown) {
  if (typeof value !== 'string' || value.length > 4096 || /\s/.test(value)) return ''
  try {
    const url = new URL(value.replace(/^www\./i, 'https://www.'))
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return ''
    return url.href.length <= 4096 ? url.href : ''
  } catch { return '' }
}

export function linkDetails(url: string, preview?: { title?: string | null; image?: string | null } | null) {
  const parsed = new URL(url)
  let slug = parsed.pathname.split('/').filter(Boolean).pop() || ''
  try { slug = decodeURIComponent(slug) } catch { /* leave malformed escapes intact */ }
  const title = preview?.title?.trim() || slug.replace(/[-_]+/g,' ') || parsed.hostname
  const image = webLink(preview?.image) || (/\.(png|jpe?g|webp|gif)$/i.test(parsed.pathname) ? url : '')
  return { url, name: title.slice(0,160), image: image.startsWith('https://') ? image : undefined }
}

// Use the same versioned board save as the editor. Never replace a removed list.
export function appendShoppingLink(board: ToolBoard, listId: string, item: ShoppingItem): ToolBoard {
  const list = listId === 'new' ? createTool('shopping') : board.tools.find(t => t.id === listId)
  if (list?.type !== 'shopping') throw new Error('Choose a shopping list.')
  if (list.items.length >= 200) throw new Error('This list is full.')
  if (item.url && list.items.some(i => i.url === item.url)) throw new Error('Already on this list.')
  const updated = { ...list, items: [...list.items, item] }
  return { ...board, tools: listId === 'new' ? [...board.tools, updated] : board.tools.map(t => t.id === listId ? updated : t) }
}
