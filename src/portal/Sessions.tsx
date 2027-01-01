import { useEffect, useState } from 'react'
import { CalendarDays, ChevronRight } from 'lucide-react'
import {
  prettyDay,
  problem,
  today,
  upcoming,
  when,
  type Api,
  type Profile,
  type RequestRow,
  type Session,
} from './api'

type Props = { api: Api; data: Profile; reload: () => Promise<void> }
type Edit = { original?: Session; proposal?: RequestRow }

function BookingForm({ api, data, reload, edit, close }: Props & { edit: Edit; close: () => void }) {
  const { original, proposal } = edit
  const [engineer, choose] = useState(proposal?.engineer || data.engineers[0]?.id || '')
  const [day, date] = useState(proposal?.day || original?.day || today())
  const [minutes, duration] = useState(proposal?.minutes || 60)
  const [starts, time] = useState('')
  const [slots, setSlots] = useState<string[]>()
  const [error, warn] = useState('')
  const [saving, save] = useState(false)
  const [id] = useState(() => crypto.randomUUID())
  const booking = original?.id || proposal?.booking
  useEffect(() => {
    let current = true
    time('')
    warn('')
    setSlots(undefined)
    if (day && engineer)
      api
        .post<string[]>('slots', { day, engineer, minutes, booking })
        .then((r) => {
          if (current) setSlots(r)
        })
        .catch((e) => {
          if (current) warn(problem(e))
        })
    return () => {
      current = false
    }
  }, [api, day, engineer, minutes, booking])
  if (!data.engineers.length)
    return (
      <div className="cp-panel">
        Ask the studio to assign an engineer before requesting a session.{' '}
        <button onClick={close}>Back</button>
      </div>
    )
  return (
    <form
      className="cp-panel cp-stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        save(true)
        warn('')
        try {
          await api.post(proposal ? 'propose' : 'request', {
            id: proposal?.id || id,
            booking,
            kind: original ? 'change' : 'book',
            day,
            engineer,
            starts,
            minutes,
            service: form.get('service'),
            message: form.get('message'),
          })
          await reload()
          close()
        } catch (e) {
          warn(problem(e))
          save(false)
        }
      }}
    >
      <h2>{proposal ? 'Suggest another time' : original ? 'Request a change' : 'Request a session'}</h2>
      <div className="cp-fields">
        {!proposal && !original && (
          <label>
            Service
            <select name="service">
              {['Recording', 'Mixing', 'Mastering', 'Consultation', 'Music lesson'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          Engineer
          <select disabled={!!proposal} value={engineer} onChange={(e) => choose(e.target.value)}>
            {data.engineers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Day
          <input type="date" required min={today()} value={day} onChange={(e) => date(e.target.value)} />
        </label>
        <label>
          Duration
          <select value={minutes} onChange={(e) => duration(+e.target.value)}>
            {Array.from({ length: 16 }, (_, i) => (
              <option key={i} value={30 * (i + 1)}>
                {(i + 1) / 2} {i === 1 ? 'hour' : 'hours'}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Start time · Mountain time
        <select required value={starts} onChange={(e) => time(e.target.value)}>
          <option value="">
            {!slots
              ? 'Checking availability…'
              : slots.length
                ? 'Choose a time'
                : 'No openings. Try a different day.'}
          </option>
          {slots?.map((t) => (
            <option key={t} value={t}>
              {when(day, t)}
            </option>
          ))}
        </select>
      </label>
      {!proposal && (
        <label>
          Message (optional)
          <textarea name="message" rows={2} />
        </label>
      )}
      <small>
        {original
          ? 'Your original session stays booked until the change is approved.'
          : proposal
            ? 'Once the client agrees, you’ll need to approve the new time.'
            : 'The time isn’t reserved until your engineer approves it.'}
      </small>
      {error && <p role="alert">{error}</p>}
      <div className="cp-actions">
        <button className="primary" disabled={!starts || saving}>
          {saving ? 'Sending…' : proposal ? 'Send offer' : 'Send request'}
        </button>
        <button type="button" disabled={saving} onClick={close}>
          Back
        </button>
      </div>
    </form>
  )
}

export default function Sessions(props: Props & { startBooking?: boolean }) {
  const { data, api, reload } = props
  const [edit, set] = useState<Edit | null>(props.startBooking ? {} : null)
  const [error, warn] = useState('')
  const [busy, lock] = useState(false)
  async function action(op: string, id: string, decision?: string) {
    lock(true)
    warn('')
    try {
      await api.post(
        op,
        op === 'request' ? { id: crypto.randomUUID(), booking: id, kind: 'cancel' } : { id, decision },
      )
      await reload()
    } catch (e) {
      warn(problem(e))
    } finally {
      lock(false)
    }
  }
  if (edit) return <BookingForm {...props} edit={edit} close={() => set(null)} />
  const canRespond = (r: RequestRow) =>
    api.staff && data.viewerId === r.engineer && data.engineers.some((m) => m.id === r.engineer)
  const list = [...data.sessions.filter(upcoming), ...data.sessions.filter((s) => !upcoming(s)).reverse()]
  return (
    <section className="cp-stack">
      <div className="cp-line">
        <h2>Sessions</h2>
        <button className="primary" onClick={() => set({})}>
          <CalendarDays />
          Request a session
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {data.requests.map((r) => (
        <article key={r.id} className="cp-stack cp-panel">
          <span className="cp-tag">
            {r.status === 'proposed'
              ? api.staff
                ? 'Waiting for the client'
                : 'New time offered'
              : canRespond(r)
                ? 'Needs your reply'
                : 'Awaiting engineer approval'}
          </span>
          <h3>
            {r.kind === 'cancel' ? 'Cancel · ' : r.kind === 'change' ? 'Reschedule · ' : ''}
            {r.service} with {data.engineers.find((m) => m.id === r.engineer)?.name || 'studio'}
          </h3>
          <p>
            {prettyDay(r.day)} · {when(r.day, r.starts)} · {r.minutes} min
          </p>
          {!api.staff && r.status === 'proposed' && (
            <small>Your engineer will still need to approve this time.</small>
          )}
          {r.message && <p className="cp-copy">{r.message}</p>}
          <div className="cp-actions">
            {canRespond(r) && r.status === 'requested' && (
              <button className="primary" disabled={busy} onClick={() => action('decide', r.id, 'confirm')}>
                {r.kind === 'cancel'
                  ? 'Approve cancellation'
                  : r.kind === 'change'
                    ? 'Approve change'
                    : 'Approve session'}
              </button>
            )}
            {canRespond(r) && r.kind !== 'cancel' && (
              <button onClick={() => set({ proposal: r })}>Suggest another time</button>
            )}
            {!api.staff && r.status === 'proposed' && (
              <button className="primary" disabled={busy} onClick={() => action('accept', r.id)}>
                Request this time
              </button>
            )}
            {(!api.staff || canRespond(r)) && (
              <button
                disabled={busy}
                onClick={() => action(api.staff ? 'decide' : 'withdraw', r.id, 'decline')}
              >
                {api.staff ? 'Decline' : 'Withdraw request'}
              </button>
            )}
          </div>
        </article>
      ))}
      {!list.length && !data.requests.length && (
        <p className="cp-muted">Your confirmed sessions will appear here.</p>
      )}
      {list.map((s) => (
        <article key={s.id} className="cp-panel cp-stack">
          <h3>
            {s.service} · {prettyDay(s.day)}
          </h3>
          <p>
            {when(s.day, s.starts)} · {s.room} · {s.engineer}
          </p>
          <span className="cp-tag">{s.status}</span>
          {upcoming(s) && !data.requests.some((r) => r.booking === s.id) && (
            <div className="cp-actions">
              <button onClick={() => set({ original: s })}>
                Change time <ChevronRight />
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm('Request cancellation? This session stays booked until the studio confirms.'))
                    void action('request', s.id)
                }}
              >
                Request cancellation
              </button>
            </div>
          )}
        </article>
      ))}
    </section>
  )
}
