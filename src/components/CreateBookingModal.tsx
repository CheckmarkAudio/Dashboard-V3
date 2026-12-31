// Phase A of the booking migration — writes directly to the Supabase
// `sessions` table. 2026-05-07: Recurring (weekly / monthly) is now
// fully active — picking a cadence stores `recurrence_spec` on the
// session row, and the daily 11:00 UTC cron
// (`spawn_recurring_session_instances`) inserts a fresh instance per
// cadence whenever the next instance is within 30 days.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from './Toast'
import { type BookingType, type StudioSpace } from '../contexts/TaskContext'
import { supabase } from '../lib/supabase'
import { syncSessionToGoogleCalendar } from '../lib/googleCalendar'
import { emitFlywheelEvent } from '../lib/queries/flywheelEvents'
import { fetchTeamMembers, teamMemberKeys } from '../lib/queries/teamMembers'
import {
  clientKeys,
  createClient as createClientRpc,
  updateClient,
  searchClients,
  type Client,
} from '../lib/queries/clients'
import { googleWarning } from '../lib/calendar/rooms'
import { findSessionConflict } from '../domain/sessions/queries'
import type { Session, TeamMember } from '../types'
import { localDateKey } from '../lib/dates'
import { X, AlertTriangle, Loader2, Plus, Mail, Headphones, Check, ArrowRight } from 'lucide-react'

const BOOKING_TYPES: { key: BookingType; label: string }[] = [
  { key: 'engineering', label: 'Engineering' },
  { key: 'training', label: 'Training' },
  { key: 'education', label: 'Education' },
  { key: 'music_lesson', label: 'Music Lessons' },
  { key: 'consultation', label: 'Consultation' },
]

/**
 * Translates the UI booking type (5 business-friendly labels) to the
 * `session_type` enum the `sessions` table accepts (4 technical
 * values). This is a one-way mapping — once saved, the category for
 * display purposes comes back out via categoryFromSessionType in
 * domain/sessions/queries.ts.
 */
const BOOKING_TYPE_TO_SESSION_TYPE: Record<BookingType, Session['session_type']> = {
  engineering: 'recording',
  training:    'meeting',
  education:   'lesson',
  music_lesson: 'lesson',
  consultation: 'meeting',
}

const STUDIOS: StudioSpace[] = ['Studio B', 'Studio A', 'External Location', 'Virtual Session']

import './BookingFlow.css'
import { shiftClock, clockDiff } from '../domain/sessions/bookingTime'

function splitClockParts(value: string): [string, string] {
  const [left = '', right = ''] = value.split(':')
  return [left, right]
}

function parseClock(value: string): [number, number] {
  const [hours, minutes] = splitClockParts(value)
  return [Number(hours), Number(minutes)]
}

function to12(t: string): string {
  const [h, m] = parseClock(t)
  const period = h >= 12 ? 'PM' : 'AM'
  const hr = h % 12 || 12
  return `${hr}:${m.toString().padStart(2, '0')} ${period}`
}

const todayYMD = () => localDateKey()

// Reverse map for prefilling the booking-type pill from a stored
// session_type (engineering/training/education default to recording
// since the original UI category isn't preserved per row).
const SESSION_TYPE_TO_BOOKING: Record<string, BookingType> = {
  recording: 'engineering',
  mixing: 'engineering',
  lesson: 'music_lesson',
  meeting: 'consultation',
}

export default function CreateBookingModal({
  onClose,
  onBooked,
  prefillDate,
  prefillTime,
  prefillStudio,
  editSessionId,
}: {
  onClose: () => void
  onBooked?: (date: string, studio: StudioSpace) => void
  prefillDate?: string
  prefillTime?: string
  // 2026-07-24 — when the Calendar's Bookings tab is filtered to one
  // studio and an admin clicks "+Book" on an empty cell, default the
  // new booking to that studio instead of the modal's own default —
  // saves a click and reduces mis-booking the wrong room, especially
  // useful when deliberately trying to fill Studio B's week.
  prefillStudio?: StudioSpace
  // 2026-05-07 (PR E) — when set, the modal opens in EDIT mode:
  // fetches the session row, pre-fills every field, and submits as
  // an UPDATE instead of an INSERT. Header + submit-button copy
  // change to match.
  editSessionId?: string
}) {
  const { profile, isAdmin } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  // Team members populate the Assigned To dropdown. Shared react-query
  // cache with the rest of the app so opening the booking modal after
  // viewing Members or Overview hits a warm cache.
  const teamQuery = useQuery({
    queryKey: teamMemberKeys.list(),
    queryFn: fetchTeamMembers,
  })
  const members: TeamMember[] = teamQuery.data ?? []
  // Don't surface inactive members as bookable assignees.
  const activeMembers = useMemo(
    () => members.filter((m) => m.status?.toLowerCase() !== 'inactive'),
    [members],
  )

  const [description, setDescription] = useState('')

  // PR #51 — clients live in the DB now. The picker shows real
  // clients via a typeahead query and supports inline-create when the
  // admin types a brand-new name. `selectedClient` is the row that
  // ends up linked on the booking via `client_id`; `clientQuery` is
  // the input string used for the typeahead.
  const [selectedClient, setSelectedClient] = useState<Client | null>(null)
  const [clientQuery, setClientQuery] = useState('')
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false)
  // Optional inline email + phone capture when adding a brand-new
  // client. Admin can leave both blank and fill in later via the
  // Clients admin page; capturing them here is just a courtesy so
  // the booking confirmation email (PR #52) has somewhere to go.
  const [step, setStep] = useState(0)
  const [saved, setSaved] = useState(false)
  const panel = useRef<HTMLDialogElement>(null)
  const email = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const dialog = panel.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  useEffect(() => {
    panel.current?.scrollTo(0, 0)
    panel.current?.querySelector('h2')?.focus({ preventScroll: true })
  }, [step, saved])
  const [newClientEmail, setNewClientEmail] = useState('')
  const [newClientPhone, setNewClientPhone] = useState('')

  const clientResults = useQuery({
    queryKey: clientKeys.search(clientQuery),
    queryFn: () => searchClients(clientQuery),
    // Run on every input change. Server caps at 12 rows; this is a
    // cheap RPC.
    enabled: clientDropdownOpen,
  })
  const matches = clientResults.data ?? []
  const exactMatch = matches.find(
    (c) => c.name.trim().toLowerCase() === clientQuery.trim().toLowerCase(),
  )
  const showAddNewOption =
    clientQuery.trim().length > 0 && !exactMatch && !selectedClient

  const [bookingType, setBookingType] = useState<BookingType>('engineering')
  const [date, setDate] = useState(prefillDate || (editSessionId ? '' : todayYMD()))
  const [startTime, setStartTime] = useState(prefillTime || '10:00')
  const [endTime, setEndTime] = useState(() => prefillTime ? shiftClock(prefillTime, 60) : '12:00')
  // 2026-05-07 — when the user picks a new start time, slide the end
  // time forward by the same delta so the duration stays the same
  // (and the end never lands BEFORE the start). If duration was zero
  // / negative, default to a 1h block. Falls back gracefully when the
  // shift would push past the 23:45 cap.
  function setStartTimeAndShiftEnd(nextStart: string) {
    const prevDuration = clockDiff(startTime, endTime)
    setStartTime(nextStart)
    const newDuration = prevDuration > 0 ? prevDuration : 60
    const nextEnd = shiftClock(nextStart, newDuration)
    if (nextEnd !== endTime) setEndTime(nextEnd)
  }
  // Default the assignee to the signed-in user so single-person studios
  // don't have to touch the field. Empty string until team loads.
  const [assignedTo, setAssignedTo] = useState<string>('')
  useEffect(() => {
    if (assignedTo) return
    const self = profile?.id && activeMembers.some((m) => m.id === profile.id) ? profile.id : ''
    if (self) setAssignedTo(self)
  }, [assignedTo, profile?.id, activeMembers])

  const [studio, setStudio] = useState<StudioSpace>(prefillStudio ?? 'Studio B')

  // Conflict state — auto-clears when inputs change.
  const [conflictWarning, setConflictWarning] = useState<string | null>(null)
  const [confirmedOverride, setConfirmedOverride] = useState(false)
  const [checkingConflict, setCheckingConflict] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  // 2026-05-07 — bookings recurrence. Off | weekly | monthly. Stored
  // as recurrence_spec on the row; daily cron spawns next instance.
  const [recurring, setRecurring] = useState<'off' | 'weekly' | 'monthly'>('off')

  // PR E — edit-mode prefill. When `editSessionId` is set, fetch the
  // session row once on mount and seed every form field. Status is
  // surfaced read-only via a small chip below the header (Lean 5 will
  // wire Cancel/Confirm/Reschedule actions there).
  const isEditMode = Boolean(editSessionId)
  useEffect(() => {
    if (!editSessionId) return
    let cancelled = false
    void (async () => {
      const { data, error } = await supabase
        .from('sessions')
        .select('id, client_id, client_name, session_date, start_time, end_time, session_type, room, notes, assigned_to, recurrence_spec')
        .eq('id', editSessionId)
        .single()
      if (cancelled || error || !data) return
      // Resolve the linked client (if any) so the typeahead's
      // selectedClient reflects the existing link.
      let resolvedClient: Client | null = null
      if (data.client_id) {
        try {
          const matches = await searchClients(data.client_name ?? '')
          resolvedClient = matches.find((c) => c.id === data.client_id) ?? null
        } catch {
          resolvedClient = null
        }
      }
      setSelectedClient(resolvedClient)
      setClientQuery(data.client_name ?? '')
      setDescription(data.notes ?? '')
      setDate(data.session_date ?? '')
      // Server stores HH:mm:ss; UI inputs use HH:mm.
      setStartTime((data.start_time ?? '').slice(0, 5))
      setEndTime((data.end_time ?? '').slice(0, 5))
      setBookingType(SESSION_TYPE_TO_BOOKING[data.session_type] ?? 'engineering')
      setStudio((data.room as StudioSpace) ?? 'Studio A')
      setAssignedTo(data.assigned_to ?? '')
      const spec = data.recurrence_spec as { frequency?: string } | null
      const freq = spec?.frequency
      if (freq === 'weekly' || freq === 'monthly') setRecurring(freq)
      else setRecurring('off')
    })()
    return () => { cancelled = true }
  }, [editSessionId])

  const [externalWarning,setExternalWarning]=useState<string|null>(null)
  useEffect(()=>{
    setExternalWarning(null)
    if ((!isEditMode && step===0)|| !date || !startTime || !endTime || endTime<=startTime) return
    let stale=false
    const timer=setTimeout(()=>{
      googleWarning(date,studio,startTime,endTime)
        .then(message=>{if(!stale)setExternalWarning(message)})
        .catch(()=>{if(!stale)setExternalWarning('Google Calendar unavailable. Check availability before saving.')})
    },300)
    return ()=>{stale=true;clearTimeout(timer)}
  },[isEditMode,step===0,date,studio,startTime,endTime])

  // Re-check conflict whenever date/time/studio changes.
  // 2026-05-07 — pass `excludeId: editSessionId` so editing a booking
  // doesn't flag itself as a conflict ("Megan is booked … from 12-1"
  // when Megan IS the row being edited).
  useEffect(() => {
    setConflictWarning(null)
    setConfirmedOverride(false)
    setCheckingConflict(false)
    if ((!isEditMode && step === 0) || !date || !startTime || !endTime || !studio || endTime <= startTime) return
    let cancelled = false
    setCheckingConflict(true)
    findSessionConflict({
      sessionDate: date,
      startTime,
      endTime,
      room: studio,
      excludeId: editSessionId ?? null,
    })
      .then((conflict) => {
        if (cancelled) return
        if (conflict) {
          setConflictWarning(
            `Schedule conflict: "${conflict.client_name ?? 'another session'}" is booked at ${conflict.room ?? 'this studio'} from ${to12(conflict.start_time)} to ${to12(conflict.end_time)} on this date.`,
          )
          setConfirmedOverride(false)
        } else {
          setConflictWarning(null)
          setConfirmedOverride(false)
        }
      })
      .catch(() => {
        if (cancelled) return
        // Silent — surface failure only on submit so admins aren't
        // blocked from booking by transient network issues.
        setConflictWarning(null)
      })
      .finally(() => { if (!cancelled) setCheckingConflict(false) })
    return () => { cancelled = true }
  }, [date, startTime, endTime, studio, editSessionId, isEditMode, step === 0])
  const duration = clockDiff(startTime, endTime)
  const validTime = Boolean(date && (isEditMode || date >= todayYMD()) && startTime && endTime && duration > 0)
  const clientName = selectedClient?.name ?? clientQuery.trim()
  const engineer = activeMembers.find(member => member.id === assignedTo)?.display_name
  const canSubmit = clientName && validTime && assignedTo && !checkingConflict && !submitting && !saved
  const blocked = Boolean((conflictWarning || externalWarning) && !(isAdmin && confirmedOverride))
  const dateLabel = date && new Date(date + 'T12:00:00').toLocaleDateString('en-US', {weekday:'short', month:'short', day:'numeric'})
  function chooseClient(client: Client | null) {
    setSelectedClient(client)
    setClientQuery(client?.name ?? '')
    setNewClientEmail(client?.email ?? '')
    setNewClientPhone(client?.phone ?? '')
    setClientDropdownOpen(false)
  }
  function next() {
    if (step === 0 && !selectedClient && exactMatch) chooseClient(exactMatch)
    setClientDropdownOpen(false)
    setSubmitError(null)
    setStep(step + 1)
  }

  const handleSubmit = async () => {
    if (!canSubmit || blocked || email.current?.reportValidity() === false) return
    setSubmitting(true)
    setSubmitError(null)

    // Final conflict check right before insert — guards against the
    // race where someone else booked the slot after the effect ran.
    // Edit mode excludes the current row so we never flag the booking
    // being edited as conflicting with itself.
    try {
      const conflict = await findSessionConflict({
        sessionDate: date,
        startTime,
        endTime,
        room: studio,
        excludeId: editSessionId ?? null,
      })
      const warning=await googleWarning(date,studio,startTime,endTime).catch(()=>'Google Calendar unavailable. Check availability before saving.')
      if (warning && (!isAdmin || !confirmedOverride || warning !== externalWarning)) {
        setExternalWarning(warning)
        setConfirmedOverride(false)
        setSubmitting(false)
        return
      }
      if (conflict && (!isAdmin || !confirmedOverride || !conflictWarning)) {
        setConfirmedOverride(false)
        setSubmitting(false)
        setConflictWarning(
          `Schedule conflict: "${conflict.client_name ?? 'another session'}" is booked at ${conflict.room ?? 'this studio'} from ${to12(conflict.start_time)} to ${to12(conflict.end_time)}. Confirm to override.`,
        )
        return
      }
    } catch (err) {
      setSubmitting(false)
      setSubmitError("Couldn't check studio availability. Please try again.")
      return
    }

    // PR #51 — resolve the client. If the admin selected an existing
    // row, use it. Otherwise create one inline (with optional email +
    // phone if they were captured in the inline-add form). Either way
    // we end up with `clientToLink` populated.
    let clientToLink = selectedClient ?? exactMatch ?? null
    if (selectedClient && !isEditMode) {
      const addedEmail = !selectedClient.email && newClientEmail.trim()
      const addedPhone = !selectedClient.phone && newClientPhone.trim()
      if (addedEmail || addedPhone) {
        try {
          clientToLink = await updateClient(selectedClient.id, {
            ...(addedEmail ? { email: addedEmail } : {}),
            ...(addedPhone ? { phone: addedPhone } : {}),
          })
          setSelectedClient(clientToLink)
          void queryClient.invalidateQueries({ queryKey: clientKeys.all })
        } catch (err) {
          setSubmitting(false)
          setSubmitError('Could not save contact details: ' + (err as Error).message)
          return
        }
      }
    }
    if (!clientToLink && clientQuery.trim()) {
      try {
        clientToLink = await createClientRpc({
          name: clientQuery.trim(),
          email: newClientEmail.trim() || null,
          phone: newClientPhone.trim() || null,
        })
        setSelectedClient(clientToLink)
        // Invalidate so the Clients admin page + booking-modal
        // typeahead reflect the new row immediately.
        void queryClient.invalidateQueries({ queryKey: clientKeys.all })
      } catch (err) {
        setSubmitting(false)
        setSubmitError(
          `Failed to create client "${clientQuery.trim()}": ${(err as Error).message}`,
        )
        return
      }
    }

    const payload = {
      client_id: clientToLink?.id ?? null,
      // Keep `client_name` populated for read-path simplicity until
      // the rest of the app has been swept to read from `clients` via
      // `client_id`. Future PR will reconcile.
      client_name: clientToLink?.name ?? (clientQuery.trim() || null),
      session_date: date,
      start_time: startTime.length === 5 ? `${startTime}:00` : startTime,
      end_time: endTime.length === 5 ? `${endTime}:00` : endTime,
      session_type: BOOKING_TYPE_TO_SESSION_TYPE[bookingType],
      room: studio,
      notes: description.trim() || null,
      assigned_to: assignedTo || null,
      // 2026-05-07 — bookings recurrence. Server CHECK enforces
      // frequency ∈ {'weekly','monthly'}; null for one-shot bookings.
      recurrence_spec:
        recurring === 'off' ? null : { frequency: recurring, interval: 1 },
    }

    // PR E — branch on edit-mode. UPDATE preserves status + created_by;
    // INSERT seeds them with sensible defaults.
    const { data, error } = isEditMode && editSessionId
      ? await supabase
          .from('sessions')
          .update(payload)
          .eq('id', editSessionId)
          .select('id')
          .single()
      : await supabase
          .from('sessions')
          .insert({
            ...payload,
            status: 'pending' as Session['status'],
            created_by: profile?.id ?? null,
          })
          .select('id')
          .single()
    if (error) {
      setSubmitting(false)
      setSubmitError(error.message || 'Failed to save booking.')
      return
    }

    // 2026-05-07 — immediately fill the recurrence horizon so admins
    // see the next 4–5 weekly instances on the calendar right away
    // (instead of waiting for tomorrow's 11 UTC cron tick to spawn
    // the first child). The spawn function is idempotent + safe to
    // call from any authenticated context. Failures here are silent —
    // the cron will catch up tomorrow either way.
    if (payload.recurrence_spec) {
      try {
        await supabase.rpc('spawn_recurring_session_instances')
      } catch (e) {
        console.warn('[booking] spawn_recurring_session_instances:', e)
      }
    }

    try {
      const savedId = data?.id ?? editSessionId
      if (savedId) {
        await syncSessionToGoogleCalendar(savedId)
      }
    } catch (err) {
      toast(`Booking saved, but Google Calendar sync failed: ${(err as Error).message}`, 'error')
    }

    // Flywheel emit hook. Only fire on insert (not on edit updates);
    // fire-and-forget so emit failures don't regress the booking save.
    // Both events land in the WORKFLOW stage (booking & administration),
    // distinguished by metadata.milestone:
    //
    //   • booking_created — every new booking. Metadata carries
    //     session_type + room so Phase 2 can filter (e.g. paid-only =
    //     session_type != 'Consult'). Recurring bookings emit ONE event
    //     for the parent insert; spawned child instances are not yet
    //     instrumented — Phase 2 will add that server-side.
    //
    //   • client_converted — only when this is the client's FIRST
    //     session (any type): the lead has converted into a paying
    //     client. Skipped when payload.client_id is null (free-form
    //     name, no linked client record to check history against).
    if (!isEditMode && data?.id) {
      const newSessionId = data.id
      void emitFlywheelEvent({
        stage: 'workflow',
        source_type: 'session',
        source_id: newSessionId,
        metadata: {
          milestone: 'booking_created',
          session_type: payload.session_type,
          room: payload.room,
          client_id: payload.client_id ?? null,
          recurring: Boolean(payload.recurrence_spec),
        },
      })
      if (payload.client_id) {
        const linkedClientId = payload.client_id
        void (async () => {
          const { count } = await supabase
            .from('sessions')
            .select('id', { count: 'exact', head: true })
            .eq('client_id', linkedClientId)
            .neq('id', newSessionId)
          // count === 0 → this is the client's first session: conversion
          // (Workflow). count > 0 → a returning client booking again:
          // Retention (the action that fuels growth).
          if ((count ?? 0) === 0) {
            await emitFlywheelEvent({
              stage: 'workflow',
              source_type: 'session',
              source_id: newSessionId,
              metadata: {
                milestone: 'client_converted',
                client_id: linkedClientId,
                session_type: payload.session_type,
              },
            })
          } else {
            await emitFlywheelEvent({
              stage: 'retention',
              source_type: 'session',
              source_id: newSessionId,
              metadata: {
                milestone: 'repeat_booking',
                client_id: linkedClientId,
                session_type: payload.session_type,
                prior_sessions: count ?? 0,
              },
            })
          }
        })()
      }
    }

    setSubmitting(false)
    if (isEditMode) onClose()
    else {
      setSaved(true)
      onBooked?.(date, studio)
    }
  }

  const summary = <div className="session-summary">
    <strong>{clientName} · {studio}</strong>
    <p>{dateLabel} · {to12(startTime)} – {to12(endTime)}</p>
    <p>Assigned to {engineer || 'team member'}{recurring !== 'off' && ' · ' + recurring}</p>
  </div>
  const final = isEditMode || step === 2
  return (
    <dialog ref={panel} className="booking-flow m-auto bg-surface text-text rounded-2xl border border-border shadow-2xl"
      aria-labelledby="booking-heading" onCancel={event => { event.preventDefault(); if (!submitting) onClose() }}>
      {saved ? <div role="status" className="text-center space-y-4 py-3">
        <div className="session-pop"><Headphones size={44}/><Check size={24}/></div>
        <h2 id="booking-heading" tabIndex={-1}>You’re on the calendar!</h2>
        {summary}
        <p className="text-sm text-text-muted">Booking saved · Pending confirmation</p>
        <button className="booking-primary" onClick={onClose}>Done</button>
      </div> : <>
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            {!isEditMode && <p className="text-xs font-semibold text-text-muted mb-1">Book a session · {step + 1} of 3</p>}
            <h2 id="booking-heading" tabIndex={-1}>{isEditMode ? 'Edit booking' : ['Who are you booking?', 'When’s the session?', 'Contact details'][step]}</h2>
          </div>
          <button disabled={submitting} aria-label="Close booking" onClick={onClose} className="p-2 rounded-full hover:bg-surface-hover"><X size={20}/></button>
        </div>
        {!isEditMode && <div className="flex gap-1 mb-5">{['Who','When','Contact'].map((name,i) =>
          <button key={name} disabled={i >= step || submitting} className="session-stage" aria-current={i === step ? 'step' : undefined}
            onClick={() => setStep(i)}>{name}</button>)}</div>}
        <fieldset disabled={submitting} className="space-y-4 min-w-0">
        {(isEditMode || step === 0) && <>
          <div className="relative">
            <label className="text-xs font-semibold text-text-muted uppercase tracking-wide block mb-1.5">
              Client
            </label>
            {selectedClient ? (
              // Selected state: show the chosen client as a chip with
              // a clear button so the admin can swap.
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-gold/10 border border-gold/30">
                <div className="w-7 h-7 rounded-full bg-gold/20 text-gold flex items-center justify-center text-[12px] font-bold shrink-0">
                  {selectedClient.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold text-text truncate">
                    {selectedClient.name}
                  </p>
                  {selectedClient.email && (
                    <p className="text-[11px] text-text-muted truncate inline-flex items-center gap-1">
                      <Mail size={10} aria-hidden="true" />
                      {selectedClient.email}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClient(null)
                    setClientQuery('')
                    setNewClientEmail(''); setNewClientPhone('')
                  }}
                  className="p-1 rounded-lg hover:bg-surface-hover text-text-muted"
                  aria-label="Change client"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <>
                <input
                  type="text"
                  aria-label="Client name" value={clientQuery}
                  onKeyDown={event => {
                    if (event.key === 'Enter' && !isEditMode && clientName && assignedTo && !clientResults.isFetching) next()
                  }}
                  onChange={(e) => {
                    setClientQuery(e.target.value)
                    setClientDropdownOpen(true)
                    setNewClientEmail(''); setNewClientPhone('')
                  }}
                  onFocus={() => setClientDropdownOpen(true)}
                  placeholder="Search clients or type a new name..."
                  className="w-full bg-surface-alt border border-border rounded-xl px-3 py-2.5 text-sm placeholder:text-text-light focus:border-gold focus:outline-none"
                />
                {clientDropdownOpen && (
                  <div className="relative mt-1 bg-surface-alt border border-border rounded-xl overflow-hidden shadow-lg max-h-40 overflow-y-auto">
                    {clientResults.isLoading ? (
                      <div className="px-3 py-3 flex items-center gap-2 text-text-muted text-[12px]">
                        <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                        Searching…
                      </div>
                    ) : matches.length > 0 ? (
                      matches.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            chooseClient(c)
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-surface-hover transition-colors flex items-center gap-2"
                        >
                          <div className="w-6 h-6 rounded-full bg-surface text-text-muted flex items-center justify-center text-[10px] font-bold shrink-0">
                            {c.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-medium text-text truncate">{c.name}</p>
                            {c.email && (
                              <p className="text-[11px] text-text-light truncate">{c.email}</p>
                            )}
                          </div>
                        </button>
                      ))
                    ) : clientQuery.trim().length === 0 ? (
                      // No matches AND empty query → empty-state hint.
                      // Common when the studio is just starting out and
                      // hasn't added any clients yet.
                      <div className="px-3 py-3 text-[12px] text-text-light">
                        <p className="mb-1">No clients yet.</p>
                        <p className="text-text-muted">Type a name to add your first one.</p>
                      </div>
                    ) : null}

                    {/* "Add new client: {query}" — visible whenever the
                        admin has typed a non-empty name that doesn't
                        exactly match an existing client. */}
                    {showAddNewOption && (
                      <button
                        type="button"
                        onClick={() => {
                          setClientDropdownOpen(false)
                        }}
                        className={`w-full text-left px-3 py-2 hover:bg-surface-hover transition-colors flex items-center gap-2 text-text ${
                          matches.length > 0 ? 'border-t border-border' : ''
                        }`}
                      >
                        <Plus size={14} aria-hidden="true" />
                        <span className="text-[13px] font-semibold">
                          Add new client: <span className="font-bold">{clientQuery.trim()}</span>
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
          {/* Assigned To — dropdown of active team members */}
          <div>
            <label className="text-xs font-semibold text-text-muted uppercase tracking-wide block mb-1.5">
              Assigned To
            </label>
            {teamQuery.isLoading ? (
              <div className="flex items-center gap-2 text-xs text-text-light py-2">
                <Loader2 size={14} className="animate-spin" /> Loading team…
              </div>
            ) : teamQuery.error ? (
              <p className="text-[11px] text-amber-400">
                Couldn't load team: {(teamQuery.error as Error).message}
              </p>
            ) : activeMembers.length === 0 ? (
              <p className="text-[11px] text-text-light italic">
                No active team members to assign. Add someone from Team Manager first.
              </p>
            ) : (
              <select aria-label="Assigned to"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="w-full bg-surface-alt border border-border rounded-xl px-3 py-2.5 text-sm focus:border-gold"
              >
                <option value="" disabled>Select team member…</option>
                {activeMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.display_name}
                    {m.position ? ` · ${m.position}` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>
          {/* Type of work */}
          <div>
            <label className="text-xs font-semibold text-text-muted uppercase tracking-wide block mb-1.5">
              Type of Work
            </label>
            <div className="flex flex-wrap gap-1.5">
              {BOOKING_TYPES.map((bt) => (
                <button
                  key={bt.key} aria-pressed={bookingType === bt.key}
                  onClick={() => setBookingType(bt.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${bookingType === bt.key ? 'bg-gold text-black border-gold shadow-sm' : 'bg-surface-alt text-text-muted border-border hover:text-text hover:border-border-light'}`}
                >
                  {bt.label}
                </button>
              ))}
            </div>
          </div>
        </>}
        {(isEditMode || step === 1) && <>
          {!isEditMode && <p className="font-semibold break-words">{clientName} · {engineer}</p>}
          {/* Studio space */}
          <div>
            <label className="text-xs font-semibold text-text-muted uppercase tracking-wide block mb-1.5">
              Studio Space
            </label>
            <div className="flex flex-wrap gap-1.5">
              {STUDIOS.map((s) => (
                <button
                  key={s} aria-pressed={studio === s}
                  onClick={() => setStudio(s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${studio === s ? 'bg-gold text-black border-gold' : 'bg-surface-alt text-text-muted border-border hover:text-text'}`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label>Date<input type="date" value={date} min={isEditMode ? undefined : todayYMD()} onChange={e => setDate(e.target.value)}/></label>
            <label>Start time<input type="time" step={900} value={startTime} onChange={e => setStartTimeAndShiftEnd(e.target.value)}/></label>
          </div>
          <div>
            <strong className="text-sm">Duration</strong>
            <div className="grid grid-cols-3 gap-2 mt-2">
              {[30,60,90,120,180,240].map(minutes => {
                const end = shiftClock(startTime, minutes)
                return <button type="button" key={minutes} disabled={!startTime || clockDiff(startTime, end) !== minutes}
                  className="session-duration" aria-pressed={duration === minutes && !!endTime}
                  onClick={() => setEndTime(end)}>{minutes < 60 ? '30 min' : minutes / 60 + ' hr'}</button>
              })}
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <label>End time<input type="time" value={endTime} onChange={e => setEndTime(e.target.value)}/></label>
            <span role="status" className="text-sm font-semibold">{!validTime ? 'Choose a valid date and time' :
              checkingConflict ? 'Checking room…' : to12(startTime) + ' – ' + to12(endTime) + ' · ' + duration + ' min'}</span>
          </div>
          <div>
            <label className="text-xs font-semibold text-text-muted uppercase tracking-wide block mb-1.5">
              Recurring
            </label>
            <div className="flex gap-1.5">
              {(['off', 'weekly', 'monthly'] as const).map((opt) => {
                const active = recurring === opt
                const label = opt === 'off' ? 'Off' : opt === 'weekly' ? 'Weekly' : 'Monthly'
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setRecurring(opt)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                      active
                        ? 'bg-gold text-black border-gold'
                        : 'bg-surface-alt text-text-muted border-border hover:text-text hover:border-border-light'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
            {recurring !== 'off' && (
              <p className="text-[10px] text-text-light mt-1.5">
                A new {recurring} instance auto-generates each cycle (status: pending) — admin can confirm or reschedule.
              </p>
            )}
          </div>
        </>}
        {final && <>
          {!isEditMode && summary}
          {(!isEditMode || !selectedClient) && <>
            <p className="text-sm text-text-muted">Optional · {selectedClient ? 'Saved details are shown below. New details will be added to this client.' : 'Add an email or phone now, or leave both blank.'}</p>
            <label>Email<input ref={email} type="email" readOnly={!!selectedClient?.email} value={newClientEmail} onChange={e => setNewClientEmail(e.target.value)} placeholder="client@example.com"/></label>
            <label>Phone<input type="tel" readOnly={!!selectedClient?.phone} value={newClientPhone} onChange={e => setNewClientPhone(e.target.value)} placeholder="Phone number"/></label>
          </>}
          {/* Description */}
          <div>
            <label className="text-xs font-semibold text-text-muted uppercase tracking-wide block mb-1.5">
              Session notes (optional)
            </label>
            <input
              type="text"
              aria-label="Session notes" value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Session description"
              className="w-full bg-surface-alt border border-border rounded-xl px-3 py-2.5 text-sm placeholder:text-text-light focus:border-gold"
            />
          </div>
        </>}
        {(isEditMode || step > 0) && <>
          {/* Conflict warning — auto-clears when resolved */}
          {(conflictWarning || externalWarning) && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-3 flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-red-400 font-semibold">{[conflictWarning, externalWarning].filter(Boolean).join(' ')}</p>
                <p className="text-[10px] text-text-light mt-1">
                  Change the date, time, or studio.
                </p>
                {isAdmin && !confirmedOverride && (
                  <button
                    onClick={() => setConfirmedOverride(true)}
                    className="mt-2 text-[11px] font-semibold text-red-400 underline hover:text-red-300"
                  >
                    Allow this overlap
                  </button>
                )}
                {confirmedOverride && (
                  <p className="mt-1 text-[10px] text-gold">Overlap allowed.</p>
                )}
              </div>
            </div>
          )}
        </>}
          {/* Submit error */}
          {submitError && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
              <p role="alert" className="text-sm text-text">{submitError}</p>
            </div>
          )}
        </fieldset>
        <div className="flex gap-3 mt-5">
          {!isEditMode && step > 0 && <button className="px-4 rounded-xl border border-border" disabled={submitting} onClick={() => { setSubmitError(null); setStep(step-1) }}>Back</button>}
          <button className="booking-primary" onClick={final ? handleSubmit : next}
            disabled={final ? !canSubmit || blocked : step === 0 ? !clientName || !assignedTo || clientResults.isFetching : !validTime || checkingConflict || blocked}>
            {submitting ? 'Saving…' : final ? (isEditMode ? 'Save changes' : 'Book ' + studio) + (confirmedOverride ? ' (override)' : '') : step === 0 ? 'Choose a time' : 'Contact details'}
            {!final && <ArrowRight size={18}/>}
          </button>
        </div>
      </>}
    </dialog>
  )
}
