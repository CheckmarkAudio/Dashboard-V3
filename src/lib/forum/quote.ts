// Quotes are editable drafts. Don't ping mentioned teammates or embed the same URL twice.
export function quoteDraft(sender: string, body: string, draft: string) {
  const excerpt = (body || '').replace(/(?:https?:\/\/|www\.)\S+/gi, '[link]').replace(/\s+/g,' ').trim() || '[attachment]'
  const line = sender + ' — ' + (excerpt.length > 120 ? excerpt.slice(0,117) + '…' : excerpt)
  return '“' + line.replace(/@/g,'＠') + '”\n' + draft
}
