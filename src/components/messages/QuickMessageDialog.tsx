import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { Check, Send, X } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { fetchTeamMembers, teamMemberKeys } from '../../lib/queries/teamMembers'
import { createGroupDm, findOrCreateDm } from '../../lib/queries/dms'
import { supabase } from '../../lib/supabase'
import MemberAvatar from '../members/MemberAvatar'
import { Button } from '../ui'

export default function QuickMessageDialog({ onClose, onSent }: { onClose: () => void; onSent: (channelId: string) => void }) {
  const { profile } = useAuth()
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const prepared = useRef<{ recipients: string; channelId: string; messageId: string } | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  useFocusTrap(panel, true)
  const members = useQuery({ queryKey: teamMemberKeys.list(), queryFn: fetchTeamMembers })
  const candidates = (members.data ?? []).filter(member => member.id !== profile?.id && member.status?.toLowerCase() !== 'inactive')
  const close = () => {
    if (lock.current) return
    if (text.trim() && !window.confirm('Discard this message draft?')) return
    onClose()
  }
  const send = async () => {
    if (!profile || !text.trim() || !selected.length || lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const recipients = [...selected].sort().join(',')
      if (prepared.current?.recipients !== recipients) {
        const channelId = selected.length === 1 ? await findOrCreateDm(selected[0]!) : await createGroupDm(selected, null)
        prepared.current = { recipients, channelId, messageId: crypto.randomUUID() }
      }
      const { channelId, messageId } = prepared.current!
      const content = text.trim()
      const { error: sendError } = await supabase.from('chat_messages').insert({
        id: messageId, channel_id: channelId, sender_id: profile.id,
        sender_name: profile.display_name, sender_initial: profile.display_name.charAt(0).toUpperCase(), content, attachments: [],
      })
      if (sendError) {
        // A response lost after a successful insert must not send the message twice.
        const { data } = await supabase.from('chat_messages').select('id').eq('id', messageId).maybeSingle()
        if (!data) throw sendError
      }
      onSent(channelId)
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send. Your draft is still here.')
    } finally { lock.current = false; setBusy(false) }
  }
  return createPortal(<div className="workspace-overlay" onMouseDown={event => { if (event.target === event.currentTarget) close() }}>
    <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="quick-message-title" className="workspace-quick-dialog"
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); close() } }}>
      <header className="workspace-drawer-head"><h2 id="quick-message-title">New message</h2><button type="button" aria-label="Close new message" disabled={busy} onClick={close} className="focus-ring"><X size={20} /></button></header>
      <form className="p-5 space-y-4" onSubmit={event => { event.preventDefault(); void send() }}>
        <textarea aria-label="Message or link" placeholder="Write a message or paste a link…" value={text} disabled={busy} onChange={event => setText(event.target.value)} rows={4} className="w-full rounded-xl border border-border bg-surface-alt p-3 text-text focus-ring" />
        <div className="flex items-center justify-between"><label htmlFor="quick-recipient-search" className="text-sm font-semibold">To</label><span className="text-xs text-text-muted">{selected.length ? `${selected.length} selected` : ''}</span></div>
        <input id="quick-recipient-search" type="search" placeholder="Find a teammate" value={search} onChange={event => setSearch(event.target.value)} className="w-full rounded-lg border border-border bg-surface-alt px-3 py-2 text-text focus-ring" />
        {selected.length > 0 && <div className="flex flex-wrap gap-2">{candidates.filter(member => selected.includes(member.id)).map(member => <button key={member.id} type="button" disabled={busy} onClick={() => setSelected(ids => ids.filter(id => id !== member.id))} aria-label={`Remove ${member.display_name}`} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-alt px-2 py-1 text-xs">{member.display_name}<X size={12} /></button>)}</div>}
        <div className="quick-recipient-grid" role="group" aria-label="Recipients">
          {candidates.filter(member => member.display_name.toLowerCase().includes(search.toLowerCase())).map(member => <button key={member.id} type="button" disabled={busy} aria-pressed={selected.includes(member.id)} onClick={() => setSelected(ids => ids.includes(member.id) ? ids.filter(id => id !== member.id) : [...ids, member.id])} className="quick-recipient focus-ring">
            <MemberAvatar member={member} size="sm" /><span>{member.display_name}</span>{selected.includes(member.id) && <Check size={16} />}
          </button>)}
        </div>
        {members.isLoading && <p role="status">Loading teammates…</p>}
        {members.isError && <button type="button" onClick={() => void members.refetch()}>Retry loading teammates</button>}
        {!members.isLoading && !members.isError && !candidates.some(member => member.display_name.toLowerCase().includes(search.toLowerCase())) && <p className="text-sm text-text-muted">No teammates found.</p>}
        {selected.length > 1 && <p className="text-xs text-text-muted">Group message</p>}
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        <div className="flex justify-end"><Button type="submit" loading={busy} disabled={!text.trim() || !selected.length || busy} iconLeft={<Send size={16} />}>Send</Button></div>
      </form>
    </div>
  </div>, document.body)
}
