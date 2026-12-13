/** Keep useful deep links, but never copy sign-in tokens or preview flags. */
export function workspaceShareUrl(href: string): string {
  const url = new URL(href)
  const params = new URLSearchParams()
  for (const key of ['project', 'task', 'channel', 'dm', 'tab', 'pane']) {
    const value = url.searchParams.get(key)
    if (value) params.set(key, value)
  }
  url.search = params.toString()
  url.hash = ''
  return url.toString()
}

export function messageContent(text: string): string {
  const content = text.trim()
  if (!content) throw new Error('Paste a link or write a message first.')
  if (content.length > 10000) throw new Error('Keep your message under 10,000 characters.')
  return content
}
