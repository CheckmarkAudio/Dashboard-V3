import { useAutoUpdateBlocker } from '../app/useAutoUpdateBlocker'
import { hasMessageDrafts } from '../app/autoUpdateBlockers'
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Send } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { fetchTeamMembers, teamMemberKeys } from '../../lib/queries/teamMembers'
import { dmKeys, findOrCreateDm } from '../../lib/queries/dms'
import { supabase } from '../../lib/supabase'
import { messageContent, workspaceShareUrl } from '../../app/shareMessage'
import type { TeamMember } from '../../types'
import { Button, Modal, Textarea } from '../ui'
import MemberAvatar from '../members/MemberAvatar'
import { useDmDock } from './DmDockContext'
import { useToast } from '../Toast'
import InstallApp from '../app/InstallApp'

/** One visible recipient button → paste into the focused field → Send. */
export default function QuickSend({ compact = false }: { compact?: boolean }) {
  const { profile, session } = useAuth()
  const client = useQueryClient()
  const { openThread } = useDmDock()
  const { toast } = useToast()
  const roster = useQuery({ queryKey: teamMemberKeys.list(), queryFn: fetchTeamMembers })
  const coworkers = (roster.data ?? []).filter(member => member.id !== profile?.id && member.status === 'active')
  const [recipient, setRecipient] = useState<TeamMember | null>(null)
  // Keep unfinished drafts per recipient while navigating; never persist private text to disk.
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)
  const [error, setError] = useState('')
  const [shareDraft, setShareDraft] = useState('')
  const [picker, setPicker] = useState(false)
  const [search, setSearch] = useState('')
  useAutoUpdateBlocker(hasMessageDrafts(drafts, shareDraft, busy))
  const draft = recipient ? drafts[recipient.id] ?? '' : ''
  const setDraft = (text: string) => {
    if (recipient) setDrafts(previous => ({ ...previous, [recipient.id]: text }))
    setError('')
  }

  async function send(target = recipient, text = draft, shared = false) {
    if (!target || !profile || sending.current) return
    sending.current = true
    setBusy(true)
    setError('')
    try {
      const content = messageContent(text)
      if (!navigator.onLine) throw new Error('You’re offline. Your draft is still here; reconnect to send.')
      if (!session) throw new Error('Sign in to the live app to send. This preview does not send messages.')
      const channelId = await findOrCreateDm(target.id)
      const name = profile.display_name
      const { data, error: sendError } = await supabase.from('chat_messages').insert({
        channel_id: channelId, sender_id: profile.id, sender_name: name,
        sender_initial: name.charAt(0).toUpperCase(), content,
      }).select('id').single()
      if (sendError || !data) throw sendError ?? new Error('The message could not be confirmed.')
      setDrafts(previous => ({ ...previous, [target.id]: '' }))
      toast(`Sent to ${target.display_name}`, 'success')
      setRecipient(null)
      if (shared) { setShareDraft(''); setPicker(false); setSearch('') }
      void client.invalidateQueries({ queryKey: dmKeys.list() })
      openThread(channelId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm delivery. Your draft is still here; check Messages before retrying.')
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  const openPicker = () => { if (shareDraft.trim()) { setError(''); setPicker(true) } }
  return <>
    {compact ? <form className="workbench-quick-send" aria-label="Send a link or message" onSubmit={event => { event.preventDefault(); openPicker() }}>
      <Link size={16} aria-hidden="true"/>
      <input aria-label="Paste a link or write a message" placeholder="Paste a link or message…" maxLength={10000} value={shareDraft} onChange={event => setShareDraft(event.target.value)} onPaste={event => {
        const text = event.clipboardData.getData('text')
        if (!text.trim()) return
        event.preventDefault()
        const field = event.currentTarget
        const next = `${shareDraft.slice(0, field.selectionStart ?? shareDraft.length)}${text}${shareDraft.slice(field.selectionEnd ?? shareDraft.length)}`
        setShareDraft(next); setError(''); setPicker(true)
      }}/>
      <button type="submit" disabled={!shareDraft.trim()} aria-label="Choose who to send to"><Send size={17}/><span>Send</span></button>
    </form> : <section className="app-quick-send" aria-label="Send a link or message to a coworker">
      <div className="app-quick-send-heading"><Send size={20} aria-hidden="true"/><span>Send to coworker</span></div>
      <div className="app-coworkers">
        {roster.isPending && <span role="status">Loading coworkers…</span>}
        {roster.isError && <Button variant="secondary" onClick={() => void roster.refetch()}>Reload coworkers</Button>}
        {!roster.isPending && !roster.isError && coworkers.length === 0 && <span>No active coworkers yet.</span>}
        {coworkers.map(member => <button key={member.id} type="button" className="app-coworker focus-ring" onClick={() => { setError(''); setRecipient(member) }}>
          <MemberAvatar member={member} size="xs"/>
          <span>Send to {member.display_name}</span>
        </button>)}
      </div>
      <InstallApp />
    </section>}
    {createPortal(<div className="app-global-dialog workbench-share-dialog"><Modal open={picker} title="Who’s it for?" onClose={() => setPicker(false)} locked={busy} size="md">
      <Textarea label="Link or message" value={shareDraft} maxLength={10000} rows={3} disabled={busy} onChange={event => setShareDraft(event.target.value)}/>
      <input className="workbench-person-search" aria-label="Find a coworker" placeholder="Find a coworker…" value={search} disabled={busy} onChange={event => setSearch(event.target.value)}/>
      <p className="text-sm my-3">Choose a coworker to send this message.</p>
      <div className="workbench-recipient-list">
        {roster.isPending && <p role="status">Loading coworkers…</p>}
        {roster.isError && <Button onClick={() => void roster.refetch()}>Reload coworkers</Button>}
        {coworkers.filter(member => member.display_name.toLowerCase().includes(search.toLowerCase())).map(member => <button type="button" key={member.id} disabled={busy || !shareDraft.trim()} onClick={() => void send(member, shareDraft, true)} aria-label={`Send to ${member.display_name}`}><MemberAvatar member={member} size="sm"/><strong>{member.display_name}</strong><span>{busy ? 'Sending…' : 'Send'} <Send size={16}/></span></button>)}
        {!roster.isPending && !roster.isError && !coworkers.some(member => member.display_name.toLowerCase().includes(search.toLowerCase())) && <p>No matching coworkers.</p>}
      </div>
      {error && <p role="alert" className="text-sm text-red-400 mt-3">{error}</p>}
    </Modal></div>, document.body)}
    {createPortal(<div className="app-global-dialog"><Modal open={Boolean(recipient)} title={`Send to ${recipient?.display_name ?? 'coworker'}`} onClose={() => setRecipient(null)} locked={busy} hideCloseButton size="lg">
      <form onSubmit={event => { event.preventDefault(); void send() }} className="space-y-4">
        <Textarea label="Paste a link or write a message" placeholder="Paste a YouTube link here…" rows={4} maxLength={10000} value={draft} onChange={event => setDraft(event.target.value)} disabled={busy}/>
        <Button variant="secondary" iconLeft={<Link size={16} aria-hidden="true"/>} disabled={busy} onClick={() => {
          const link = workspaceShareUrl(window.location.href)
          setDraft(draft.trim() ? `${draft.trim()}\n${link}` : link)
        }}>Attach this page</Button>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={busy} onClick={() => setRecipient(null)}>Cancel</Button>
          <Button type="submit" size="lg" loading={busy} disabled={!draft.trim()} iconLeft={<Send size={17} aria-hidden="true"/>}>Send</Button>
        </div>
      </form>
    </Modal></div>, document.body)}
  </>
}
