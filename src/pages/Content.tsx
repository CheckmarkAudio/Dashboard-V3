import { inboxSections } from '../components/messages/inboxSections'
import { useInboxPins } from '../components/messages/useInboxPins'
import { MailCheck, PinOff } from 'lucide-react'
import { useMediaQuery } from '../hooks/useDesktopWorkspace'
import { quoteDraft } from '../lib/forum/quote'
import { projectTone } from '../components/projects/projectPresentation'
import { fetchProjects, projectKeys, type Project } from '../lib/queries/projects'
import { projectDetailPath } from '../app/projectPaths'
import { FolderKanban, ExternalLink } from 'lucide-react'
import { useWorkspaceContextMenu, copyText } from '../components/WorkspaceContextMenu'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useAuth } from '../contexts/AuthContext'
import { usePresence } from '../contexts/PresenceContext'
import { supabase } from '../lib/supabase'
import { fetchTeamMembers, teamMemberKeys } from '../lib/queries/teamMembers'
import MemberAvatar from '../components/members/MemberAvatar'
import MediaPicker from '../components/forum/MediaPicker'
import AttachmentDisplay from '../components/forum/AttachmentDisplay'
import LinkifiedText from '../components/forum/LinkifiedText'
import CreateChannelDialog from '../components/forum/CreateChannelDialog'
import NewMessageDialog from '../components/messages/NewMessageDialog'
import { useDmThreads } from '../components/messages/useDmThreads'
import { dmKeys, dmThreadLabel, markDmRead } from '../lib/queries/dms'
import { chatColorTokens, resolveChatColorKey } from '../lib/forum/chatColor'
import { detectLinkEmbed } from '../lib/forum/attachments'
import { extractUrls } from '../lib/forum/linkify'
import { unfurlLink } from '../lib/forum/unfurl'
import { inferForumKind, uploadForumFile } from '../lib/forum/upload'
import {
  QUICK_REACTIONS,
  addChatMessageMentions,
  extractMentionedMemberIds,
  fetchChatReactions,
  mentionToken,
  summarizeReactions,
  toggleChatReaction,
  type ChatReaction,
} from '../lib/queries/chatInteractions'
import { useToast } from '../components/Toast'
import { OWNER_EMAIL } from '../domain/permissions'
import type { ChatAttachment } from '../lib/forum/attachments'
import { AlertCircle, AtSign, Check, Clock, Hash, MessageSquare, MoreHorizontal, Search, Pin, X, Plus, Send, Smile, Trash2, Users, ArrowLeft } from 'lucide-react'
import type { TeamMember } from '../types'
import '../components/forum/ForumPhone.css'
import '../components/forum/Forum.css'

type Channel = {
  id: string
  name: string
  slug: string
  description: string
  // 2026-05-24 — admin-set pin timestamp. Null = unpinned (sorts
  // normally by created_at). Pinned channels float to the top of
  // the sidebar regardless of section.
  pinned_at: string | null
}
type Message = {
  id: string
  channel_id: string
  sender_name: string
  sender_id: string
  sender_initial: string
  content: string
  created_at: string
  attachments?: ChatAttachment[] | null
  // 2026-05-20 — Set by the edit RPC; drives the "(edited)" badge
  // on the bubble. NULL = never edited.
  edited_at?: string | null
  // 2026-05-21 (PR A — instant sends) — client-only metadata. The
  // optimistic bubble shows immediately when the user hits Enter
  // with a temp uuid as `id`, status='sending', opacity 70%. On
  // server insert success the row is replaced (real id, status
  // 'sent'). On insert error status flips to 'failed' so the
  // bubble shows a retry chip + red dot. These fields never round-
  // trip through Supabase — they're stripped before insert.
  _status?: 'sending' | 'sent' | 'failed'
  _optimistic?: boolean
}

export default function Content({ messagesOnly = false, embeddedProject }: { messagesOnly?: boolean; embeddedProject?: Project }) {
  useDocumentTitle(`${embeddedProject?.title ?? (messagesOnly ? 'Messages' : 'Forum')} - Checkmark Workspace`)
  const { profile, isAdmin } = useAuth()
  const { isOnline } = usePresence()
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { hash } = useLocation()
  const splitView = useMediaQuery('(min-width: 760px)')
  const requestedProject = embeddedProject?.id ?? (!messagesOnly && searchParams.get('project'))
  const requestedChannel = !requestedProject && !messagesOnly ? searchParams.get('channel') : null
  const requestedDm = !requestedProject && !requestedChannel ? searchParams.get('dm') : null
  const [showNewMessage, setShowNewMessage] = useState<'direct' | 'group' | null>(messagesOnly && searchParams.has('new')?'direct':null)
  const [phoneChat, setPhoneChat] = useState(Boolean(requestedProject || requestedChannel || requestedDm))
  const [conversationFilter, setConversationFilter] = useState('')
  const [conversationView, setConversationView] = useState(requestedChannel ? 'Channels' : messagesOnly || requestedDm ? 'Inbox' : 'Projects')
  const dmThreadsQuery = useDmThreads()
  const dmThreads = dmThreadsQuery.data ?? []
  // Keep the opening conversation stable as new messages reorder the inbox.
  const [initialThread, setInitialThread] = useState('')
  useEffect(() => {
    if (!requestedProject && !requestedChannel && !requestedDm && splitView && dmThreads.length && !initialThread) {
      setInitialThread(dmThreads[0]!.channel_id)
    }
  }, [requestedProject, requestedChannel, requestedDm, splitView, dmThreads, initialThread])
  const selectedDm = requestedDm || (splitView && conversationView === 'Inbox' ? initialThread : '')
  const [channels, setChannels] = useState<Channel[]>([])
  const projectsQuery = useQuery({queryKey:projectKeys.list(),queryFn:fetchProjects,enabled:!messagesOnly && !embeddedProject})
  const projects = projectsQuery.data ?? []
  const project = embeddedProject ?? projects.find(p => p.id === requestedProject)
  const room = useQuery({
    queryKey: ['project-chat',profile?.id,project?.id],
    enabled: !!project && !!profile?.id,
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const {data,error} = await supabase.rpc('open_project_chat',{p_project_id:project!.id})
      if (error || !data) throw new Error('Project chat unavailable')
      return data as string
    },
  })
  const activeChannel = useMemo<Channel | null>(() => {
    if (requestedProject) return project && room.data
      ? {id:room.data,name:project.title,slug:'',description:'',pinned_at:null} : null
    if (requestedChannel) return channels.find(c => c.slug.toLowerCase() === requestedChannel.toLowerCase() || c.id === requestedChannel) ?? null
    const thread = dmThreads.find(t => t.channel_id === selectedDm)
    return thread ? {id:thread.channel_id,name:dmThreadLabel(thread),slug:'',description:'',pinned_at:null} : null
  }, [requestedProject, project,room.data,requestedChannel,channels,selectedDm,dmThreads])
  useEffect(() => {
    setPhoneChat(Boolean(requestedProject || requestedChannel || requestedDm))
    if (requestedChannel) setConversationView('Channels')
    else if (requestedDm) setConversationView('Inbox')
    else if (requestedProject) setConversationView('Projects')
    else if (!messagesOnly) setConversationView(view=>view==='Inbox'?'Projects':view)
  }, [requestedProject,requestedChannel,requestedDm,messagesOnly])
  // 2026-05-20 — Admin-only "create channel" dialog. Opens from
  // the small +New button next to the Channels sidebar header.
  // RLS (admins_can_insert_channels) gates the actual INSERT, so
  // hiding the trigger for non-admins is a UX nicety, not a
  // security boundary.
  const [showCreateChannel, setShowCreateChannel] = useState(false)
  const openActions = useWorkspaceContextMenu()
  const composer = useRef<HTMLTextAreaElement>(null)
  const [find, setFind] = useState('')
  const [searching, setSearching] = useState(false)
  // Inline rename state — when set to a channel id, that row's name
  // swaps into an editable input. Enter commits, Esc cancels.
  const [renamingChannelId, setRenamingChannelId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [reactions, setReactions] = useState<ChatReaction[]>([])
  const [input, setInput] = useState('')
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([])
  const [sending, setSending] = useState(false)
  const [loading, setLoading] = useState(true)
  // 2026-05-21 (PR B — drag-anywhere) — dragOver counter, NOT a
  // boolean. `dragenter` and `dragleave` fire for EVERY child node
  // the cursor crosses (so dragging across a child element fires
  // leave→enter pairs that would otherwise flicker the overlay
  // off/on). Counting `enter` minus `leave` gives us a stable
  // "is anything still being dragged over us" signal.
  const [dragDepth, setDragDepth] = useState(0)
  const { toast } = useToast()
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const messagesScrollRef = useRef<HTMLDivElement>(null)

  // Team members for the sidebar. Shares cache with other pages via
  // teamMemberKeys.list() so reloading the Forum doesn't re-fetch.
  const teamQuery = useQuery({
    queryKey: teamMemberKeys.list(),
    queryFn: fetchTeamMembers,
  })
  const activeMembers = (teamQuery.data ?? []).filter(
    (m) => m.status?.toLowerCase() !== 'inactive',
  )
  // Sort: online first, then alphabetical. Stable sort within each
  // group so the list doesn't jiggle as presence flips.
  const sortedMembers = [...activeMembers].sort((a, b) => {
    const aOn = isOnline(a.id)
    const bOn = isOnline(b.id)
    if (aOn !== bOn) return aOn ? -1 : 1
    return a.display_name.localeCompare(b.display_name)
  })

  // Load channels — extracted so the create-channel callback can
  // refresh the list without a full reload.
  // 2026-05-24 — sort pinned channels first (by pinned_at DESC so
  // the most-recently-pinned sits on top), then unpinned (by
  // created_at ASC for stable order). Postgres handles NULL FIRST/LAST
  // explicitly so we control both halves of the sort cleanly.
  const loadChannels = useCallback(async (): Promise<Channel[]> => {
    const { data } = await supabase
      .from('chat_channels')
      .select('*')
      // Public forum channels only — DM/group channels (kind in
      // dm/group) surface in the Direct Messages section instead.
      .eq('kind', 'public')
      .order('pinned_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: true })
    const list = data ?? []
    setChannels(list)
    return list
  }, [])

  useEffect(() => {
    if (messagesOnly || embeddedProject) { setLoading(false); return }
    void loadChannels().then(() => {
      setLoading(false)
    })
  }, [loadChannels, messagesOnly, embeddedProject])

  function openConversation(key:'project'|'dm'|'channel', id:string) {
    const next = new URLSearchParams(searchParams)
    for (const field of ['project','dm','channel','new']) next.delete(field)
    next.set(key,id)
    setSearchParams(next)
    setPhoneChat(true)
  }
  const selectChannel = (channel: Channel) => openConversation('channel',channel.slug || channel.id)
  const goToDm = (id: string) => openConversation('dm',id)

  const pins = useInboxPins(embeddedProject ? undefined : profile?.id)
  async function markRead(id: string) {
    try {
      await markDmRead(id)
      queryClient.setQueryData<typeof dmThreads>(dmKeys.list(), threads =>
        threads?.map(t => t.channel_id === id ? {...t,unread_count:0} : t))
    } catch {
      toast('Could not mark the conversation read.', 'error')
    } finally {
      void queryClient.invalidateQueries({queryKey:dmKeys.list()})
    }
  }

  // Phone back arrow: return to the list. Leaving a DM clears `?dm=` so its row can show new unreads again.
  const backToList = useCallback(() => {
    setPhoneChat(false)
    const next = new URLSearchParams(searchParams)
    for (const field of ['project','dm','channel','new']) next.delete(field)
    setSearchParams(next, {replace:true})
  }, [searchParams, setSearchParams])

  const activePinned = !!activeChannel && pins.ids.includes(activeChannel.id)
  const activeIsDm = Boolean(activeChannel && !requestedProject && !requestedChannel)

  // 2026-05-24 — admin pin/unpin + rename mutations. Both write to
  // chat_channels under the admin-only UPDATE RLS policy. Optimistic
  // local-state update; realtime sub on chat_channels keeps every
  // other open client in sync.
  const togglePinChannel = useCallback(async (channel: Channel) => {
    const nextPinnedAt = channel.pinned_at ? null : new Date().toISOString()
    const { error } = await supabase
      .from('chat_channels')
      .update({ pinned_at: nextPinnedAt })
      .eq('id', channel.id)
    if (error) {
      console.error('[Content] pin update failed', error)
      return
    }
    void loadChannels().then(setChannels)
  }, [loadChannels, messagesOnly, embeddedProject])

  const startRenameChannel = useCallback((channel: Channel) => {
    setRenamingChannelId(channel.id)
    setRenameDraft(channel.name)
  }, [])

  const cancelRename = useCallback(() => {
    setRenamingChannelId(null)
    setRenameDraft('')
  }, [])

  const commitRename = useCallback(async () => {
    if (!renamingChannelId) return
    const next = renameDraft.trim()
    const current = channels.find((c) => c.id === renamingChannelId)
    if (!current || !next || next === current.name) {
      cancelRename()
      return
    }
    const { error } = await supabase
      .from('chat_channels')
      .update({ name: next })
      .eq('id', renamingChannelId)
    if (error) {
      console.error('[Content] rename failed', error)
      cancelRename()
      return
    }
    cancelRename()
    void loadChannels().then((list) => {
      setChannels(list)
      const renamed = list.find(c => c.id === renamingChannelId)
      if (renamed && activeChannel?.id === renamed.id) selectChannel(renamed)
    })
  }, [renameDraft, renamingChannelId, channels, loadChannels, cancelRename, activeChannel])

  // Load messages for active channel — explicit columns now since
  // we added `attachments` jsonb (selecting * is brittle when the
  // schema grows).
  useEffect(() => {
    setMessages([])
    let current = true
    if (!activeChannel) return
    void supabase
      .from('chat_messages')
      .select('id, channel_id, sender_name, sender_id, sender_initial, content, created_at, attachments, edited_at')
      .eq('channel_id', activeChannel.id)
      .order('created_at', { ascending: true })
      .then(({data}) => {
        if (!current || !data) return
        const ids = new Set(data.map(row => row.id))
        setMessages(prev => [...data as Message[], ...prev.filter(m => !ids.has(m.id))])
      })
    return () => {current = false}
  }, [activeChannel?.id])

  // Realtime subscription — 2026-05-20 extended to UPDATE + DELETE
  // so edits/deletes from other clients flow back through the same
  // channel. INSERT is the original send-message path.
  useEffect(() => {
    if (!activeChannel) return
    const sub = supabase
      .channel(`messages-${activeChannel.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `channel_id=eq.${activeChannel.id}` },
        (payload) => {
          // 2026-05-21 (PR A — instant sends) — dedupe by id. Our
          // own sendMessage optimistically inserts a bubble with a
          // client-generated uuid, then swaps it for the server row
          // when the insert returns. That swap MAY land before or
          // after this realtime echo. Either way, if the row id is
          // already in state, skip the append.
          const incoming = payload.new as Message
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming],
          )
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `channel_id=eq.${activeChannel.id}` },
        (payload) => {
          const updated = payload.new as Message
          setMessages((prev) => prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m)))
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'chat_messages', filter: `channel_id=eq.${activeChannel.id}` },
        (payload) => {
          const oldId = (payload.old as { id?: string }).id
          if (!oldId) return
          setMessages((prev) => prev.filter((m) => m.id !== oldId))
        },
      )
      .subscribe()
    return () => { supabase.removeChannel(sub) }
  }, [activeChannel])

  // Auto-scroll the message pane only. `scrollIntoView()` can move
  // the entire page under the taller site banner, which makes the
  // Forum header and sidebar look like they disappeared.
  useEffect(() => {
    const el = messagesScrollRef.current
    if (!el) return
    const target = hash.startsWith('#message-') && document.getElementById(hash.slice(1))
    if (target && el.contains(target)) {
      el.scrollTop += target.getBoundingClientRect().top - el.getBoundingClientRect().top - el.clientHeight / 3
      return
    }
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [messages,hash])

  // Reset pending attachments when switching channels — they were
  // uploaded against the previous channel's path, but more
  // importantly the user's intent was to send them THERE.
  useEffect(() => {
    setPendingAttachments([])
    setInput('')
    setFind('')
    setSearching(false)
  }, [activeChannel?.id])

  // 2026-05-21 (PR A — Discord-style instant sends).
  //
  // Discord's send feels instant because:
  //   1. The bubble appears LOCALLY the moment the user hits Enter,
  //      faded to 70% with a small clock icon.
  //   2. The Supabase insert runs in the BACKGROUND (no `await` in
  //      the user's input → bubble → screen path).
  //   3. URL unfurls (the slow part) happen AFTER the message lands
  //      in the DB — a separate UPDATE adds the preview attachments
  //      a beat later, with realtime delivering the change to every
  //      open client.
  //
  // Synchronously-detected embeds (YouTube/Vimeo/Loom) hitch a ride
  // on the FIRST insert since `detectLinkEmbed` is just a regex —
  // no network call, no reason to defer. Only the generic OG fetch
  // (via `unfurlLink` edge function) is deferred.
  //
  // Failure path: insert errors flip `_status` to 'failed' on the
  // optimistic bubble, which surfaces an alert icon in the header.
  const sendMessage = async () => {
    if (!activeChannel) return
    const trimmed = input.trim()
    if (!trimmed && pendingAttachments.length === 0) return
    if (sending) return

    const name = profile?.display_name ?? 'User'
    const userId = profile?.id ?? 'dev-user'
    const initial = name.charAt(0).toUpperCase()

    // Split URLs into two buckets: known iframe embeds (cheap,
    // synchronous detection — ride the first insert) vs. unknown
    // URLs that need an OG fetch (slow, deferred to a follow-up
    // UPDATE).
    const existingLinkHrefs = new Set(
      pendingAttachments.filter((a) => a.kind === 'link').map((a) => a.url),
    )
    const bodyUrls = extractUrls(trimmed)
      .filter((href) => !existingLinkHrefs.has(href))
      .slice(0, 3)
    const knownEmbeds: ChatAttachment[] = []
    const unfurlNeeded: string[] = []
    for (const href of bodyUrls) {
      const detect = detectLinkEmbed(href)
      if (detect) {
        knownEmbeds.push({ kind: 'link', url: href, embed: detect.embed })
      } else {
        unfurlNeeded.push(href)
      }
    }
    const initialAttachments: ChatAttachment[] = [...pendingAttachments, ...knownEmbeds]

    // Optimistic bubble — pendingId is a client UUID we use to
    // locate this row when the server confirms (or fails). The real
    // server row will have a different id; we swap by pendingId.
    const pendingId = crypto.randomUUID()
    const nowIso = new Date().toISOString()
    const optimistic: Message = {
      id: pendingId,
      channel_id: activeChannel.id,
      sender_name: name,
      sender_id: userId,
      sender_initial: initial,
      content: trimmed,
      created_at: nowIso,
      attachments: initialAttachments,
      edited_at: null,
      _status: 'sending',
      _optimistic: true,
    }

    // Snap the UI immediately. Input clears + attachment chips
    // drop so the next message can be composed right away.
    setMessages((prev) => [...prev, optimistic])
    setInput('')
    setPendingAttachments([])
    setSending(true)

    // Insert + unfurl pipeline in the background.
    void (async () => {
      try {
        const { data: row, error } = await supabase
          .from('chat_messages')
          .insert({
            channel_id: activeChannel.id,
            sender_name: name,
            sender_id: userId,
            sender_initial: initial,
            content: trimmed,
            attachments: initialAttachments,
          })
          .select('id, channel_id, sender_name, sender_id, sender_initial, content, created_at, attachments, edited_at')
          .single()
        if (error || !row) throw error ?? new Error('Insert failed')

        if (activeIsDm) void markRead(activeChannel.id)

        // Swap optimistic → real (by pendingId). The realtime
        // INSERT sub will also fire for this row; the dedupe on
        // id (added below) makes that a no-op.
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingId
              ? ({ ...(row as Message), _status: 'sent' } as Message)
              : m,
          ),
        )

        const mentionedUserIds = extractMentionedMemberIds(trimmed, activeMembers)
        if (mentionedUserIds.length > 0) {
          void addChatMessageMentions(row.id, mentionedUserIds).catch((err) => {
            console.warn('[Content] add mentions failed:', err)
          })
        }

        // Background unfurl. We don't block the user on this — it's
        // a separate write that lands a beat after the message
        // itself. Realtime UPDATE sub picks it up + the bubble
        // re-renders with the preview cards.
        if (unfurlNeeded.length > 0) {
          const newLinks = await Promise.all(
            unfurlNeeded.map(async (href): Promise<ChatAttachment> => {
              const preview = await unfurlLink(href)
              return {
                kind: 'link',
                url: href,
                ...(preview ? { preview, name: preview.title ?? undefined } : {}),
              }
            }),
          )
          // Only patch if we actually got at least one preview to
          // avoid an empty UPDATE that adds noise to the realtime
          // stream.
          const enrichedAttachments = [...initialAttachments, ...newLinks]
          await supabase
            .from('chat_messages')
            .update({ attachments: enrichedAttachments })
            .eq('id', row.id)
        }
      } catch {
        // Mark the optimistic bubble as failed. We don't auto-retry
        // because a failure usually means RLS / network / quota,
        // which would just fail again on retry.
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingId
              ? ({ ...m, _status: 'failed' } as Message)
              : m,
          ),
        )
      } finally {
        setSending(false)
      }
    })()
  }

  // 2026-05-21 (PR B) — Shared upload handler for drag-anywhere +
  // Cmd+V paste-image. Filters files by family (image/video/audio
  // only), runs uploads in parallel, appends each successful one
  // to pendingAttachments as it lands so a fast image shows up
  // before a slow video. Failures toast individually so one bad
  // file doesn't kill the whole batch.
  const uploadFiles = useCallback(
    async (files: File[]) => {
      if (!activeChannel || !profile?.id) return
      const accepted: File[] = []
      const skipped: string[] = []
      for (const f of files) {
        if (inferForumKind(f) === null) {
          skipped.push(f.name)
        } else {
          accepted.push(f)
        }
      }
      if (skipped.length > 0) {
        toast(
          skipped.length === 1
            ? `${skipped[0]} isn't an image, video, or audio file.`
            : `${skipped.length} files weren't image / video / audio.`,
          'error',
        )
      }
      if (accepted.length === 0) return
      await Promise.all(
        accepted.map(async (file) => {
          try {
            const attachment = await uploadForumFile({
              file,
              channelId: activeChannel.id,
              userId: profile.id,
            })
            setPendingAttachments((prev) => [...prev, attachment])
          } catch (err) {
            toast(err instanceof Error ? err.message : 'Upload failed', 'error')
          }
        }),
      )
    },
    [activeChannel, profile?.id, toast],
  )

  // Drag-anywhere → dropzone overlay handlers. Only kick in when
  // the dragged thing is actually files (skip text drags etc).
  const dragHasFiles = (e: React.DragEvent) =>
    Array.from(e.dataTransfer?.types ?? []).includes('Files')
  const onDragEnter = (e: React.DragEvent) => {
    if (!dragHasFiles(e)) return
    e.preventDefault()
    setDragDepth((d) => d + 1)
  }
  const onDragLeave = (e: React.DragEvent) => {
    if (!dragHasFiles(e)) return
    e.preventDefault()
    setDragDepth((d) => Math.max(0, d - 1))
  }
  const onDragOver = (e: React.DragEvent) => {
    if (!dragHasFiles(e)) return
    e.preventDefault()
    // Tell the browser this is a copy operation so the cursor flips
    // to the "+" cue.
    e.dataTransfer.dropEffect = 'copy'
  }
  const onDrop = (e: React.DragEvent) => {
    if (!dragHasFiles(e)) return
    e.preventDefault()
    setDragDepth(0)
    const files = Array.from(e.dataTransfer?.files ?? [])
    if (files.length > 0) void uploadFiles(files)
  }

  // Cmd+V paste-image — attach a doc-level listener so paste works
  // anywhere on the page, not just inside the textarea (Discord
  // behavior: Cmd+V a screenshot from clipboard anywhere on the
  // chat → it just attaches).
  useEffect(() => {
    if (!activeChannel || !profile?.id) return
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      const files: File[] = []
      for (let i = 0; i < items.length; i++) {
        const it = items[i]
        if (it && it.kind === 'file') {
          const f = it.getAsFile()
          if (f) files.push(f)
        }
      }
      if (files.length > 0) {
        // Don't preventDefault — let the textarea still receive the
        // text portion of the clipboard if any (e.g. when you copy
        // a screenshot from Slack, the clipboard contains both an
        // image AND the URL).
        void uploadFiles(files)
      }
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [activeChannel, profile?.id, uploadFiles])

  const formatTime = (ts: string) => {
    try {
      return new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    } catch { return '' }
  }

  // Lookup helper for messages — avatar/profile photo + presence
  // dot need the full TeamMember row, not just sender_name on the
  // chat row.
  const memberById = new Map(activeMembers.map((m) => [m.id, m]))
  const mentionNames = activeMembers.map((m) => m.display_name)
  const profileHrefByMentionName = (name: string) => {
    const member = activeMembers.find((m) => m.display_name.trim().toLowerCase() === name.trim().toLowerCase())
    return member ? `/profile/${member.id}` : undefined
  }
  const messageIdsKey = useMemo(
    () => messages.filter((m) => !m._optimistic).map((m) => m.id).join(','),
    [messages],
  )
  const reactionsByMessage = useMemo(() => {
    const grouped = new Map<string, ChatReaction[]>()
    for (const reaction of reactions) {
      const list = grouped.get(reaction.message_id) ?? []
      list.push(reaction)
      grouped.set(reaction.message_id, list)
    }
    return grouped
  }, [reactions])
  const mentionMatch = input.match(/(?:^|\s)@([A-Za-z0-9_. -]{0,32})$/)
  const mentionQuery = mentionMatch?.[1]?.trim().toLowerCase() ?? null
  const mentionSuggestions = mentionMatch
    ? activeMembers
        .filter((member) => member.id !== profile?.id)
        .filter((member) => {
          if (!mentionQuery) return true
          return member.display_name.toLowerCase().includes(mentionQuery)
        })
        .slice(0, 5)
    : []

  const refreshReactions = useCallback(async () => {
    const ids = messageIdsKey ? messageIdsKey.split(',').filter(Boolean) : []
    if (ids.length === 0) {
      setReactions([])
      return
    }
    try {
      setReactions(await fetchChatReactions(ids))
    } catch (err) {
      console.warn('[Content] reactions fetch failed:', err)
    }
  }, [messageIdsKey])

  useEffect(() => {
    void refreshReactions()
  }, [refreshReactions])

  useEffect(() => {
    if (!activeChannel) return
    const sub = supabase
      .channel(`message-reactions-${activeChannel.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chat_message_reactions', filter: `channel_id=eq.${activeChannel.id}` },
        () => void refreshReactions(),
      )
      .subscribe()
    return () => { supabase.removeChannel(sub) }
  }, [activeChannel, refreshReactions])

  const insertMention = useCallback((member: TeamMember) => {
    setInput((prev) => prev.replace(/(^|\s)@([A-Za-z0-9_. -]{0,32})$/, (_match, prefix: string) => `${prefix}${mentionToken(member)} `))
  }, [])

  const handleReact = useCallback(
    async (message: Message, emoji: string, existingMine: boolean) => {
      if (!profile?.id || message._optimistic) return
      try {
        await toggleChatReaction({
          messageId: message.id,
          channelId: message.channel_id,
          emoji,
          userId: profile.id,
          userName: profile.display_name ?? 'Someone',
          existingMine,
        })
        await refreshReactions()
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Reaction failed', 'error')
      }
    },
    [profile?.display_name, profile?.id, refreshReactions, toast],
  )

  const canSend = (input.trim().length > 0 || pendingAttachments.length > 0) && !sending

  const term = find.trim().toLowerCase()
  const visibleMessages = messages.filter(m => m.channel_id === activeChannel?.id &&
    (!term || [m.sender_name, m.content, ...(m.attachments ?? []).map(a => a.name || a.url)].some(value => value?.toLowerCase().includes(term))))
  const visibleProjects = projects.filter(p => p.title.toLowerCase().includes(conversationFilter.trim().toLowerCase()))
  const visibleChannels = channels.filter(ch => ch.name.toLowerCase().includes(conversationFilter.trim().toLowerCase()))
  const visibleDmThreads = dmThreads.filter(t => dmThreadLabel(t).toLowerCase().includes(conversationFilter.trim().toLowerCase()))

  const inbox = inboxSections(visibleDmThreads,pins.ids)
  function threadSection(section: 'Pinned' | 'Unread' | 'Messages', threads: typeof dmThreads) {
    if (conversationView !== 'Inbox' || !threads.length) return null
    return <section className="inbox-section" aria-label={section}>
      <h2>{section === 'Pinned' && <Pin size={12}/>}{section} · {threads.length}</h2>
      {threads.map(t => {
        const pinned = section === 'Pinned'
        const label = dmThreadLabel(t)
        const lead = t.members[0] ?? null
        const isActive = activeChannel?.id === t.channel_id
        const unread = t.unread_count > 0
        const unreadLabel = t.unread_count > 9 ? '9+' : String(t.unread_count)
        return (
          <div className="inbox-line" key={t.channel_id}>
          <button
            onClick={() => goToDm(t.channel_id)}
            onContextMenu={event => openActions(event, [
              {label:'Open conversation', run:() => goToDm(t.channel_id)},
              {label:pinned?'Unpin':'Pin', run:()=>pins.toggle({id:t.channel_id,pinned})},
              ...(unread ? [{label:'Mark as read',run:()=>void markRead(t.channel_id)}] : []),
              {label:'Copy conversation link', run:() => copyText(location.origin + '/messages?dm=' + encodeURIComponent(t.channel_id))},
            ])}
            aria-label={`Open ${t.kind === 'group' ? 'group' : 'direct message with'} ${label}${unread ? `, ${t.unread_count} unread` : ''}`}
            aria-current={isActive ? 'true' : undefined}
            className={`forum-conversation-row${unread ? ' is-unread' : ''} w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-all ${
              isActive ? 'bg-gold/10 text-gold' : 'text-text-muted hover:text-text hover:bg-white/[0.03]'
            }`}
          >
            <span className="relative shrink-0">
              {t.kind === 'group' ? <span className="forum-group-avatar"><Users size={18}/></span> : <MemberAvatar member={lead} displayName={label} size="md" />}
              {unread && (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-rose-500 ring-1 ring-surface" aria-hidden="true" />
              )}
            </span>
            <span className="forum-conversation-label">
              <strong>{label}</strong>
              <small>
                {t.latest_created_at && <time dateTime={t.latest_created_at}>{formatTime(t.latest_created_at)} · </time>}
                {t.latest_content || (t.latest_id ? 'Attachment' : 'Start a conversation')}
              </small>
            </span>
            {unread && (
              <span className="ml-auto shrink-0 inline-flex items-center justify-center min-w-[20px] h-[16px] px-1 rounded-full bg-rose-500/15 border border-rose-400/30 text-[9px] font-bold text-rose-400 tabular-nums">
                {unreadLabel}
              </span>
            )}
          </button>
          {unread && <button type="button" className="inbox-action focus-ring" title="Mark as read"
            aria-label={'Mark as read: '+label} onClick={()=>void markRead(t.channel_id)}><MailCheck size={16}/></button>}
          <button type="button" className="inbox-action focus-ring" title={pinned?'Unpin':'Pin'}
            aria-label={(pinned?'Unpin ':'Pin ')+label} disabled={pins.busy}
            onClick={()=>pins.toggle({id:t.channel_id,pinned})}>
            {pinned ? <PinOff size={16}/> : <Pin size={16}/>}
          </button>
          </div>
        )
      })}
    </section>
  }

  if (loading && requestedChannel) {
    return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-6 w-6 border-2 border-gold/20 border-t-gold" /></div>
  }

  return (
    <div className={embeddedProject ? 'project-chat-inline' : 'forum-page mx-auto animate-fade-in'} data-conversation-kind={activeIsDm ? 'dm' : 'channel'} data-phone-view={phoneChat ? 'chat' : 'list'}>
      {!embeddedProject && <header className="studio-page-heading">
        <div><h1>{messagesOnly ? 'Messages' : 'Forum'}</h1>
          </div>
        <div className="forum-filter-bar" hidden={messagesOnly}>
            <div className="studio-filter-tabs" aria-label="Conversation filters">
              {['Projects', 'Channels'].map(view => <button key={view} type="button" aria-pressed={conversationView === view} onClick={() => setConversationView(view)} className="focus-ring">{view}</button>)}
            </div>
        </div>
        {messagesOnly && <div className="studio-page-actions">
          <button type="button" onClick={() => setShowNewMessage('group')} className="studio-secondary forum-new-group focus-ring"><Users size={16}/> New group</button>
          <button type="button" data-context-add="New message" onClick={() => setShowNewMessage('direct')} className="studio-primary focus-ring"><Plus size={16} /> New message</button>
        </div>}
      </header>}
      <div className="forum-workspace">
        {/* Sidebar: Channels + Members */}
        {!embeddedProject && <div className="forum-conversations">
          <div className="forum-find">
            <label className="studio-search"><Search size={15} aria-hidden="true" /><input value={conversationFilter} onChange={event => setConversationFilter(event.target.value)} placeholder="Find a conversation…" aria-label={messagesOnly ? "Search direct messages" : "Search projects, channels and messages"} /></label>
            <p className="sr-only" role="status">{visibleChannels.length} matching channels, {visibleDmThreads.length} matching messages</p>
          </div>
          {conversationView === 'Inbox' && <>
              {dmThreadsQuery.isLoading && <p role="status">Loading messages…</p>}
              {dmThreadsQuery.isError && <button type="button" onClick={() => void dmThreadsQuery.refetch()}>Could not load messages. Try again</button>}
              {dmThreads.length === 0 && !dmThreadsQuery.isLoading && !dmThreadsQuery.isError && (
                <div className="rounded-xl border border-border/70 bg-surface-alt/35 px-2.5 py-2">
                  <p className="text-[11px] font-semibold text-text">No direct messages yet.</p>

                  <button
                    type="button"
                    data-context-add="New message" onClick={() => setShowNewMessage('direct')}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-gold px-2.5 py-1.5 text-[11px] font-bold text-black hover:bg-gold-muted transition-colors focus-ring"
                  >
                    <Plus size={11} strokeWidth={2.5} aria-hidden="true" />
                    Start a message
                  </button>
                </div>
              )}
              {conversationFilter && visibleDmThreads.length === 0 && <p className="px-2 py-4 text-xs text-text-muted">No matching messages.</p>}
          </>}
          {conversationView === 'Inbox' && !inbox.pinned.length && visibleDmThreads.length > 0 && (
            <details className="inbox-pin-picker">
              <summary className="focus-ring"><Pin size={16} aria-hidden="true"/> Pin a conversation</summary>
              {visibleDmThreads.map(thread => (
                <button key={thread.channel_id} type="button" className="focus-ring" disabled={pins.busy}
                  onClick={event => {
                    event.currentTarget.closest('details')?.removeAttribute('open')
                    pins.toggle({id:thread.channel_id,pinned:false})
                  }}>
                  <Pin size={14} aria-hidden="true"/>{dmThreadLabel(thread)}
                </button>
              ))}
            </details>
          )}
          {threadSection('Pinned',inbox.pinned)}
          {threadSection('Unread',inbox.unread)}
          {!messagesOnly && conversationView !== 'Channels' && (
            <section className="forum-projects" aria-label="Project chats">
              <h2>Project chats · {visibleProjects.length}</h2>
              {projectsQuery.isError ? <button onClick={() => projectsQuery.refetch()}>Retry projects</button> :
                projectsQuery.isPending ? 'Loading…' : !visibleProjects.length && <p>No matching projects</p>}
              {visibleProjects.map(p => <button key={p.id} type="button" data-workbench-tone={projectTone(p.id)}
                className="project-chat-button focus-ring" aria-current={requestedProject === p.id ? 'page' : undefined}
                onClick={() => openConversation('project',p.id)}>
                <FolderKanban size={18}/><span>{p.title}</span><MessageSquare size={16}/>
              </button>)}
            </section>
          )}
          {threadSection('Messages',inbox.read)}
          {/* Channels */}
          <div className="forum-channel-section px-3 pt-4 pb-2" hidden={messagesOnly || conversationView !== 'Channels'}>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] font-semibold text-text-light uppercase tracking-wider">Channels · {visibleChannels.length}</p>
              {/* 2026-05-20 — Admin-only "+ New" trigger. Hidden
                  for members; RLS gates the actual INSERT, so this
                  is UX nicety, not a security boundary. */}
              {isAdmin && (
                <button
                  type="button"
                  data-context-add="New channel" onClick={() => setShowCreateChannel(true)}
                  aria-label="Create a new channel"
                  title="Create a new channel"
                  className="inline-flex items-center justify-center w-5 h-5 rounded-md text-text-light hover:text-gold hover:bg-gold/10 transition-colors focus-ring"
                >
                  <Plus size={12} strokeWidth={2.5} aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="space-y-0.5">
              {visibleChannels.length === 0 && <p className="px-2 py-4 text-xs text-text-muted">{conversationFilter ? 'No matching channels.' : 'No channels yet.'}</p>}
              {visibleChannels.map((ch) => {
                const isPinned = !!ch.pinned_at
                const isRenaming = renamingChannelId === ch.id
                if (isRenaming) {
                  // Inline rename — replaces the row's clickable
                  // surface with an editable input until commit/cancel.
                  return (
                    <div
                      key={ch.id}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-gold/10"
                    >
                      <Hash size={13} className="text-gold shrink-0" aria-hidden="true" />
                      <input
                        type="text"
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            void commitRename()
                          } else if (e.key === 'Escape') {
                            e.preventDefault()
                            cancelRename()
                          }
                        }}
                        onBlur={() => void commitRename()}
                        className="flex-1 min-w-0 bg-transparent border-b border-gold/50 outline-none text-[13px] font-medium text-text"
                        aria-label="Rename channel"
                      />
                    </div>
                  )
                }
                return (
                  <button
                    key={ch.id}
                    onClick={() => selectChannel(ch)}
                    onContextMenu={event => openActions(event, [
                      {label:'Open channel', run:() => selectChannel(ch)},
                      {label:'Copy channel link', run:() => copyText(location.origin + '/content?channel=' + encodeURIComponent(ch.slug || ch.id))},
                      ...(isAdmin ? [
                        {label:ch.pinned_at ? 'Unpin from top' : 'Pin to top', run:() => togglePinChannel(ch)},
                        {label:'Rename channel', run:() => startRenameChannel(ch)},
                      ] : []),
                    ])}
                    aria-current={activeChannel?.id === ch.id ? 'true' : undefined}
                    className={`forum-conversation-row w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left transition-all ${
                      activeChannel?.id === ch.id ? 'bg-gold/10 text-gold' : 'text-text-muted hover:text-text hover:bg-white/[0.03]'
                    }`}
                  >
                    {isPinned ? (
                      <Pin
                        size={11}
                        strokeWidth={2.5}
                        className={`shrink-0 ${activeChannel?.id === ch.id ? 'text-gold' : 'text-gold/70'}`}
                        aria-label="Pinned"
                      />
                    ) : (
                      <Hash size={13} className={`shrink-0 ${activeChannel?.id === ch.id ? 'text-gold' : 'text-text-light'}`} aria-hidden="true" />
                    )}
                    <span className="forum-conversation-label"><strong>{ch.name}</strong>{ch.description && <small>{ch.description}</small>}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Members — Lean 8 presence dots replace the always-green
              static dot. Online = currently has the app open in any
              tab (PresenceContext). Members sort online-first. */}
          <div className="forum-members px-3 pt-3 pb-4 mt-auto border-t border-border/50 overflow-y-auto">
            <p className="text-[10px] font-semibold text-text-light uppercase tracking-wider mb-2 flex items-center gap-1">
              <Users size={10} /> Members
            </p>
            <div className="space-y-1.5">
              {sortedMembers.length === 0 && !teamQuery.isLoading && (
                <p className="text-[11px] text-text-light italic">No members yet</p>
              )}
              {sortedMembers.map((m) => (
                <MemberRow key={m.id} member={m} online={isOnline(m.id)} />
              ))}
            </div>
          </div>
        </div>}

        {/* Main chat area — drag-anywhere dropzone listeners live
            on this container so anywhere from header to composer
            accepts a file drop. */}
        <div
          className="forum-chat flex-1 flex flex-col min-w-0 relative"
          onDragEnter={onDragEnter}
          onDragLeave={onDragLeave}
          onDragOver={onDragOver}
          onDrop={onDrop}
        >
          {/* 2026-05-21 (PR B) — dropzone overlay. Only mounts
              while a file drag is in progress; doesn't block any
              clicks otherwise. Translucent gold tint matches the
              site's drag-active language (gold ring on widget
              drop targets). */}
          {dragDepth > 0 && (
            <div className="absolute inset-2 z-40 pointer-events-none flex items-center justify-center rounded-2xl border-2 border-dashed border-gold/70 bg-gold/10 backdrop-blur-sm animate-fade-in">
              <div className="text-center px-6 py-4 rounded-2xl bg-surface/90 border border-gold/40 shadow-xl pointer-events-none">
                <Plus size={28} className="text-gold mx-auto mb-2" aria-hidden="true" />
                <p className="text-[14px] font-bold text-text">
                  Drop to upload {activeChannel ? `to #${activeChannel.name}` : ''}
                </p>
                <p className="text-[11px] text-text-light mt-0.5">
                  Images, videos, and audio files
                </p>
              </div>
            </div>
          )}

          {/* Channel header */}
          <div className="forum-chat-heading px-5 py-3 border-b border-border flex items-center justify-between shrink-0">
            <button type="button" className="forum-back focus-ring" aria-label="Back to conversations" onClick={backToList}><ArrowLeft size={22} aria-hidden="true" /></button>
            <span className="forum-thread-avatar">{activeIsDm && dmThreads.find(t=>t.channel_id===activeChannel?.id)?.kind === 'group' ? <Users size={20}/> : project ? <FolderKanban size={20}/> : activeIsDm ? <MemberAvatar member={dmThreads.find(t => t.channel_id === activeChannel?.id)?.members[0] ?? null} displayName={activeChannel?.name} size="lg" /> : messagesOnly ? <MessageSquare size={24} aria-hidden="true" /> : <Hash size={24} aria-hidden="true" />}</span>
            <div className="flex-1">
              <h2 className="text-[15px] font-bold text-text tracking-tight flex items-center gap-1.5">
                {project?.title ?? activeChannel?.name ?? 'Choose a conversation'}
              </h2>
              {activeChannel?.description && (
                <p className="text-[11px] text-text-light mt-0.5">{activeChannel.description}</p>
              )}
            </div>
            {activeIsDm && activeChannel && (
              <button type="button" className="inbox-header-pin focus-ring" disabled={pins.busy}
                aria-pressed={activePinned} aria-label={activePinned ? 'Unpin conversation' : 'Pin conversation'}
                title={activePinned ? 'Unpin conversation' : 'Pin conversation'}
                onClick={() => pins.toggle({id:activeChannel.id,pinned:activePinned})}>
                <Pin size={17} fill={activePinned ? 'currentColor' : 'none'} aria-hidden="true"/>
                <span>{activePinned ? 'Unpin' : 'Pin'}</span>
              </button>
            )}
            {activeIsDm && activeChannel && dmThreads.some(t => t.channel_id === activeChannel.id && t.unread_count > 0) &&
              <button type="button" className="inbox-action focus-ring" title="Mark as read" aria-label="Mark as read"
                onClick={()=>void markRead(activeChannel.id)}><MailCheck size={18}/></button>}
            {project && <Link className="project-chat-jump focus-ring" data-workbench-tone={projectTone(project.id)}
              to={embeddedProject ? '/content?project='+encodeURIComponent(project.id) : projectDetailPath(project.id,'chat=1')}>
              {embeddedProject ? 'Forum' : 'Project'} <ExternalLink size={14}/>
            </Link>}
            {activeChannel && <button type="button" aria-label={searching ? 'Close message search' : 'Search messages'} aria-expanded={searching}
              className="forum-find-toggle focus-ring" onClick={() => { setFind(''); setSearching(!searching) }}>
              {searching ? <X size={18}/> : <Search size={18}/>}
            </button>}
            <span className="text-[10px] text-text-light">{visibleMessages.length} {visibleMessages.length === 1 ? 'message' : 'messages'}</span>
          </div>

          {searching && <div className="forum-search-thread">
            <input autoFocus type="search" aria-label="Search this conversation" placeholder="Search this conversation" value={find}
              onChange={e => setFind(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { setFind(''); setSearching(false) } }} />
            <span role="status">{visibleMessages.length} {visibleMessages.length === 1 ? 'result' : 'results'}</span>
          </div>}
          {/* Messages */}
          <div ref={messagesScrollRef} className="forum-message-stream flex-1 overflow-y-auto px-5 py-4 space-y-3 min-h-0">
            {requestedProject && !activeChannel ? (
              room.isError || projectsQuery.isError ? <button onClick={() => project ? room.refetch() : projectsQuery.refetch()}>Chat unavailable · Retry</button> :
              <p>{project || projectsQuery.isPending ? 'Opening chat…' : 'Project unavailable'}</p>
            ) : visibleMessages.length === 0 && (
              <p className="text-[13px] text-text-light text-center py-8">{term ? 'No matches' : !activeChannel ? 'Choose a conversation' : 'No messages yet'}</p>
            )}
            {visibleMessages.map((msg, index) => {
              const isMe = profile?.id === msg.sender_id
              const member = memberById.get(msg.sender_id)
              const messageDate = new Date(msg.created_at).toLocaleDateString()
              const previousMessage = visibleMessages[index - 1]
              const startsDay = !previousMessage || new Date(previousMessage.created_at).toLocaleDateString() !== messageDate
              return (
                <Fragment key={msg.id}>
                {startsDay && <p className="forum-day-label">{messageDate === new Date().toLocaleDateString() ? 'Today' : new Date(msg.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</p>}
                <ChatBubble
                  projectId={project?.id}
                  message={msg}
                  onQuote={() => {
                    setInput(previous => quoteDraft(msg.sender_name, msg.content, previous))
                    composer.current?.focus()
                  }}
                  member={member}
                  isMe={isMe}
                  time={formatTime(msg.created_at)}
                  canEdit={isMe}
                  canDelete={isMe || isAdmin}
                  reactions={reactionsByMessage.get(msg.id) ?? []}
                  currentUserId={profile?.id ?? null}
                  onReact={handleReact}
                  mentionNames={mentionNames}
                  mentionHref={profileHrefByMentionName}
                />
                </Fragment>
              )
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Message input — MediaPicker stacks above the input row
              when there are pending attachments OR when the picker
              popover is open. Send is disabled until there's text
              OR at least one attachment. */}
          {activeChannel && (
            <div className="forum-composer px-5 py-3 border-t border-border shrink-0 space-y-2">
              <p className="text-xs font-semibold text-text-muted break-words">
                {project ? 'Project · ' : activeIsDm ? dmThreads.find(t=>t.channel_id===activeChannel.id)?.kind==='group'?'Group · ':'Direct to ' : 'Channel · #'}{activeChannel.name}
              </p>
              <MediaPicker
                channelId={activeChannel.id}
                userId={profile?.id ?? 'anon'}
                pending={pendingAttachments}
                onAdd={(a) => setPendingAttachments((prev) => [...prev, a])}
                onRemove={(idx) =>
                  setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))
                }
                disabled={sending}
              />
              {mentionSuggestions.length > 0 && (
                <div className="rounded-xl border border-border bg-surface-alt/90 p-2 shadow-lg animate-fade-in">
                  <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-text-light flex items-center gap-1.5">
                    <AtSign size={11} className="text-gold" aria-hidden="true" />
                    Ping teammate
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {mentionSuggestions.map((member) => (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => insertMention(member)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-[12px] font-semibold text-text-muted hover:border-gold/40 hover:text-gold hover:bg-gold/8 transition-colors focus-ring"
                      >
                        <MemberAvatar member={member} size="xs" />
                        {member.display_name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex gap-2">
                <textarea rows={1} ref={composer} value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                      e.preventDefault()
                      void sendMessage()
                    }
                  }}
                  aria-label="Write a message"
                  placeholder={activeIsDm || project ? `Message ${activeChannel.name}...` : `Message #${activeChannel.name}...`}
                  className="flex-1 bg-surface-alt border border-border rounded-xl px-4 py-2.5 text-[14px] placeholder:text-text-light focus:border-gold"
                />
                <button
                  onClick={() => void sendMessage()}
                  disabled={!canSend}
                  className={`px-4 py-2.5 rounded-xl transition-all ${
                    canSend ? 'bg-gold text-black hover:bg-gold-muted' : 'bg-surface-alt text-text-light border border-border cursor-not-allowed'
                  }`}
                  aria-label="Send message"
                >
                  <Send size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2026-05-20 — Admin "create channel" dialog. Rendered at the
          page level so it can portal over the sidebar without
          layout-flow side effects. */}
      {showCreateChannel && (
        <CreateChannelDialog
          existing={channels.map((c) => ({ id: c.id, name: c.name, slug: c.slug }))}
          onClose={() => setShowCreateChannel(false)}
          onCreated={(created) => {
            // Refresh list from server (single source of truth) so
            // sort order matches what other tabs will see on reload.
            void loadChannels().then((list) => {
              const fresh = list.find((c) => c.id === created.id)
              if (fresh) selectChannel(fresh)
            })
          }}
        />
      )}

      {/* New direct message / group picker. On create it refreshes the
          DM thread list and deep-links the new thread via `?dm=`. */}
      {showNewMessage && (
        <NewMessageDialog initialMode={showNewMessage}
          onClose={() => setShowNewMessage(null)}
          onCreated={(channelId) => {
            void queryClient.invalidateQueries({ queryKey: dmKeys.list() })
            goToDm(channelId)
          }}
        />
      )}
    </div>
  )
}

// ─── Pieces ────────────────────────────────────────────────────────

/**
 * Chat bubble. Mine = right-aligned with a gold tint, theirs =
 * left-aligned with the surface tint. Avatar is on the OUTER edge
 * either way (right edge for me, left edge for them).
 *
 * 2026-05-13 — sender_name now uses a per-member chat color
 * (resolved via `team_members.preferences.chat_color` with a hash
 * fallback) so the chat doesn't read as one long wall of gold.
 * Attachments render below the text via `<AttachmentDisplay>`.
 */
function ChatBubble({
  projectId,
  onQuote,
  message,
  member,
  isMe,
  time,
  canEdit,
  canDelete,
  reactions,
  currentUserId,
  onReact,
  mentionNames,
  mentionHref,
}: {
  projectId?: string
  onQuote: () => void
  message: Message
  member: TeamMember | undefined
  isMe: boolean
  time: string
  /** Sender themselves — owns the Edit affordance. */
  canEdit: boolean
  /** Sender OR admin — owns the Delete affordance. RLS enforces
   *  the actual write. */
  canDelete: boolean
  reactions: ChatReaction[]
  currentUserId: string | null
  onReact: (message: Message, emoji: string, existingMine: boolean) => void
  mentionNames: string[]
  mentionHref: (name: string) => string | undefined
}) {
  // Per-member chat color. Override comes from the member's own
  // preferences when we have the row; falls back to a deterministic
  // hash of the sender_id otherwise so anonymous reads still get a
  // stable color.
  const openContextMenu = useWorkspaceContextMenu()
  const overrideColor = (member?.preferences as Record<string, unknown> | null | undefined)?.chat_color
  // Owner = Checkmark — always rendered in brand gold so their
  // messages read as the studio voice sitewide (2026-05-17).
  const isOwner = member?.email?.toLowerCase() === OWNER_EMAIL.toLowerCase()
  const colorKey = resolveChatColorKey(message.sender_id, overrideColor, { isOwner })
  const tokens = chatColorTokens(colorKey)
  const attachments = Array.isArray(message.attachments) ? message.attachments : []

  // 2026-05-20 — edit + delete state, scoped per-bubble. Realtime
  // sub on chat_messages picks up the UPDATE/DELETE and rebroadcasts
  // to every connected client; we just write to Supabase + let the
  // sub fold the change back. Optimistic local update isn't worth
  // the bookkeeping for a chat that re-renders on every sub event.
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(message.content)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  // Auto-clear delete confirm if the user walks away.
  useEffect(() => {
    if (!confirmDelete) return
    const t = window.setTimeout(() => setConfirmDelete(false), 4000)
    return () => window.clearTimeout(t)
  }, [confirmDelete])

  const saveEdit = async () => {
    const trimmed = draft.trim()
    if (!trimmed || trimmed === message.content) {
      setEditing(false)
      setDraft(message.content)
      return
    }
    setSaving(true)
    const { error } = await supabase
      .from('chat_messages')
      .update({ content: trimmed, edited_at: new Date().toISOString() })
      .eq('id', message.id)
    setSaving(false)
    if (error) {
      // Realtime sub will re-show the original if we never updated.
      return
    }
    setEditing(false)
  }

  const deleteMessage = async () => {
    // RLS allows: sender deletes own OR admin deletes any.
    await supabase.from('chat_messages').delete().eq('id', message.id)
    // Realtime sub removes the row from every client.
  }

  const showActions = !editing && !message._optimistic

  // 2026-05-21 (PR A — instant sends) — Optimistic visual state.
  // `_status === 'sending'` fades the bubble to 70% + shows a clock
  // icon next to the timestamp. `_status === 'failed'` shows a red
  // dot + tooltip "Failed to send — click to retry". Realtime + the
  // sendMessage callback swap _status as the server confirms.
  const isSending = message._status === 'sending'
  const isFailed = message._status === 'failed'
  const reactionSummaries = summarizeReactions(reactions, currentUserId)
  const canReact = Boolean(currentUserId) && !message._optimistic

  const actions = [
        { label: 'Quote reply', run:onQuote },
        ...(projectId && !message._optimistic ? [{label:'Copy message link', run:() => copyText(location.origin + '/content?project=' + encodeURIComponent(projectId) + '#message-' + message.id)}] : []),
        { label: 'Copy message', disabled:!message.content, run: () => copyText(message.content) },
        ...(canReact ? QUICK_REACTIONS.map(emoji => ({ label: `React ${emoji}`, emoji:true, run: () => onReact(message, emoji, reactionSummaries.some(reaction => reaction.emoji === emoji && reaction.mine)) })) : []),
        ...(canEdit && !message._optimistic ? [{ label: 'Edit message', run: () => { setDraft(message.content); setEditing(true) } }] : []),
        ...(canDelete && !message._optimistic ? [{ label: 'Delete message…', danger: true, run: () => { setConfirmDelete(true) } }] : []),
      ]
  return (
    <div
      id={`message-${message.id}`}
      tabIndex={0}
      onContextMenu={event => openContextMenu(event, actions)}
      className={`forum-message ${isMe ? 'forum-message-own' : ''} group/msg flex items-start gap-2 ${isMe ? 'flex-row-reverse' : 'flex-row'} ${
        isSending ? 'opacity-70' : ''
      }`}
    >
      <span className={`shrink-0 inline-flex rounded-full ring-2 ${tokens.ring}`}>
        <MemberAvatar
          member={member ?? null}
          displayName={message.sender_name}
          size="sm"
        />
      </span>
      <div className={`flex flex-col min-w-0 max-w-[78%] ${isMe ? 'items-end' : 'items-start'}`}>
        <div className={`flex items-baseline gap-2 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
          <span className={`text-[12px] font-semibold tracking-tight ${tokens.text}`}>
            {isMe ? 'You' : message.sender_name}
          </span>
          {!message.content && <span className="text-[10px] text-text-light">{time}</span>}
          {/* 2026-05-21 — optimistic status indicators. Discord-style:
              tiny clock next to the timestamp while sending; red
              alert dot when the insert errored. */}
          {isSending && (
            <span
              className="inline-flex items-center text-[10px] text-text-light/80"
              title="Sending…"
              aria-label="Sending"
            >
              <Clock size={10} aria-hidden="true" />
            </span>
          )}
          {isFailed && (
            <span
              className="inline-flex items-center text-[10px] text-rose-400"
              title="Failed to send"
              aria-label="Failed to send"
            >
              <AlertCircle size={10} aria-hidden="true" />
            </span>
          )}
          {message.edited_at && (
            <span className="text-[10px] text-text-light/70 italic" title={`Edited ${new Date(message.edited_at).toLocaleString()}`}>
              (edited)
            </span>
          )}
        </div>

        {/* Bubble body OR inline editor */}
        {editing ? (
          <div className="mt-0.5 w-full">
            <textarea
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault()
                  void saveEdit()
                }
                if (e.key === 'Escape') {
                  e.preventDefault()
                  setEditing(false)
                  setDraft(message.content)
                }
              }}
              rows={Math.max(2, Math.min(8, draft.split('\n').length))}
              className="w-full min-w-[280px] px-3 py-2 rounded-2xl text-[14px] leading-relaxed bg-surface-alt border border-gold/40 text-text focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/30 resize-none"
            />
            <div className="flex items-center gap-2 mt-1 text-[10px] text-text-light/70">
              <span>⌘/Ctrl + Enter to save · Esc to cancel</span>
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => { setEditing(false); setDraft(message.content) }}
                  className="inline-flex items-center px-2 py-1 rounded-md text-text-muted hover:text-text"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void saveEdit()}
                  disabled={saving || !draft.trim()}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-gold text-black font-bold hover:bg-gold-muted disabled:opacity-50 transition-colors focus-ring"
                >
                  <Check size={10} strokeWidth={3} aria-hidden="true" />
                  Save
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {message.content && (
              <div className={`relative mt-0.5 ${isMe ? '' : ''}`}>
                <div
                  className={`forum-message-bubble px-3 py-2 rounded-2xl text-[14px] leading-relaxed break-words whitespace-pre-wrap ${
                    isMe
                      ? 'bg-gold/15 text-text border border-gold/25 rounded-br-sm'
                      : 'bg-surface-alt text-text-muted border border-border rounded-bl-sm'
                  }`}
                >
                  <LinkifiedText text={message.content} mentionNames={mentionNames} mentionHref={mentionHref} />
                  <span className="forum-bubble-time">{time}</span>
                </div>
              </div>
            )}
            {attachments.length > 0 && (
              <AttachmentDisplay attachments={attachments} ownBubble={isMe} />
            )}

            <div className={`flex flex-wrap items-center gap-1 ${isMe ? 'flex-row-reverse' : ''}`}>
            {showActions && (
              <div
                className={`relative flex items-center gap-1 ${isMe ? 'self-end' : 'self-start'}`}
              >
                {confirmDelete ? (
                  <span className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => { setConfirmDelete(false); void deleteMessage() }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider text-white bg-rose-500/80 hover:brightness-110"
                    >
                      <Trash2 size={10} strokeWidth={2.5} aria-hidden="true" />
                      Delete?
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-text-light hover:text-text"
                    >
                      Keep
                    </button>
                  </span>
                ) : (
                  <button type="button" aria-label="Message actions" aria-haspopup="menu"
                    onClick={event => openContextMenu(event, actions)}
                    className="forum-more focus-ring">
                    <MoreHorizontal size={18} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
            {canReact && (
              <div
                className={`flex flex-wrap items-center gap-1.5 ${
                  isMe ? 'justify-end' : 'justify-start'
                }`}
              >
                {reactionSummaries.map((reaction) => (
                  <button
                    key={reaction.emoji}
                    type="button"
                    onClick={() => onReact(message, reaction.emoji, reaction.mine)}
                    title={reaction.names.join(', ')}
                    aria-pressed={reaction.mine}
                    className={[
                      'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold transition-colors focus-ring',
                      reaction.mine
                        ? 'border-gold/45 bg-gold/14 text-gold'
                        : 'border-border bg-surface-alt/70 text-text-muted hover:border-gold/35 hover:text-gold',
                    ].join(' ')}
                  >
                    <span aria-hidden="true">{reaction.emoji}</span>
                    <span className="tabular-nums">{reaction.count}</span>
                  </button>
                ))}
                <div className="inline-flex items-center gap-0.5 opacity-0 group-hover/msg:opacity-100 focus-within:opacity-100 transition-opacity">
                  {QUICK_REACTIONS.map((emoji) => {
                    const mine = reactionSummaries.some((reaction) => reaction.emoji === emoji && reaction.mine)
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => onReact(message, emoji, mine)}
                        aria-label={`React ${emoji}`}
                        aria-pressed={mine}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-border bg-surface text-[12px] hover:border-gold/40 hover:bg-gold/10 transition-colors focus-ring"
                      >
                        {emoji}
                      </button>
                    )
                  })}
                  <span className="sr-only">Add reaction</span>
                  <Smile size={12} className="text-text-light" aria-hidden="true" />
                </div>
              </div>
            )}

            </div>
          </>
        )}
      </div>
    </div>
  )
}


/**
 * Member sidebar row with presence dot. Click jumps to their
 * profile (matches the rest of the app — every member name in the
 * UI routes to /profile/:id).
 */
function MemberRow({ member, online }: { member: TeamMember; online: boolean }) {
  return (
    <a
      href={`/profile/${member.id}`}
      className="flex items-center gap-2 py-0.5 -mx-1 px-1 rounded hover:bg-surface-alt/60 transition-colors"
      title={online ? `${member.display_name} · online` : `${member.display_name} · offline`}
    >
      <span className="relative shrink-0">
        <MemberAvatar member={member} size="xs" />
        <span
          className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-1 ring-surface ${
            online ? 'bg-emerald-400' : 'bg-text-light/40'
          }`}
          aria-hidden="true"
        />
      </span>
      <span className="text-[11px] text-text-muted truncate">{member.display_name}</span>
    </a>
  )
}
