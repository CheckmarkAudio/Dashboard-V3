import { useRef, useState } from 'react'
import { Clock3 } from 'lucide-react'
import { problem, type Api, type Profile } from './api'

export function duration(minutes: number) {
  const h = Math.floor(minutes / 60)
  return (
    [h ? h + ' hr' : '', minutes % 60 ? (minutes % 60) + ' min' : ''].filter(Boolean).join(' ') || '0 min'
  )
}
type Props = { data: Profile; api: Api; reload: () => Promise<void>; admin?: boolean }

export default function Credits({ data, api, reload, admin }: Props) {
  const [mode, select] = useState<'issue' | 'use'>(admin ? 'issue' : 'use')
  const [busy, lock] = useState(false)
  const [error, warn] = useState('')
  const [message, show] = useState('')
  const last = useRef({ fingerprint: '', id: '' })
  const balance = data.balanceMinutes ?? 0
  if (!api.staff && !balance) return null
  return (
    <section className="cp-panel cp-credit cp-stack">
      <div className="cp-line">
        <h3>
          <Clock3 /> Prepaid studio time
        </h3>
        <strong>{duration(balance)} available</strong>
      </div>
      {api.staff && (admin || !!balance) && (
        <form
          className="cp-stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            const form = e.currentTarget
            const input = new FormData(form)
            const total = Number(input.get('hours')) * 60 + Number(input.get('minutes'))
            const amount = String(input.get('paid') || '').trim()
            const reason = String(input.get('reason') || '').trim()
            show('')
            warn('')
            if (!Number.isSafeInteger(total) || total <= 0 || total > 2147483647)
              return warn('Enter a positive amount of time.')
            if (mode === 'use' && total > balance)
              return warn('This would use more time than the client has.')
            if (!reason) return warn('Include a short reason for this entry.')
            if (amount && !/^\d+(\.\d{1,2})?$/.test(amount))
              return warn('Enter the payment in dollars and cents.')
            const cents = amount ? Math.round(Number(amount) * 100) : null
            if (cents !== null && (!Number.isSafeInteger(cents) || cents > 2147483647))
              return warn('Check the payment amount.')
            const operation = mode === 'issue' ? 'Add' : 'Use'
            if (!confirm(operation + ' ' + duration(total) + ' for ' + data.name + '?')) return
            const entry = { minutes: mode === 'issue' ? total : -total, paidCents: cents, reason }
            const fingerprint = JSON.stringify([data.client, entry])
            if (last.current.fingerprint !== fingerprint)
              last.current = { fingerprint, id: crypto.randomUUID() }
            lock(true)
            try {
              await api.post('credit', { ...entry, id: last.current.id })
              await reload()
              form.reset()
              last.current = { fingerprint: '', id: '' }
              show(mode === 'issue' ? 'Time added.' : 'Time applied.')
            } catch (e) {
              warn(problem(e))
            } finally {
              lock(false)
            }
          }}
        >
          <div className="cp-actions">
            {admin && (
              <button
                type="button"
                aria-pressed={mode === 'issue'}
                onClick={() => {
                  select('issue')
                  warn('')
                  show('')
                }}
                disabled={busy}
              >
                Add time
              </button>
            )}
            <button
              type="button"
              aria-pressed={mode === 'use'}
              disabled={busy || !balance}
              onClick={() => {
                select('use')
                warn('')
                show('')
              }}
            >
              Use time
            </button>
          </div>
          <div className="cp-fields">
            <label>
              Hours
              <input type="number" name="hours" step="1" min="0" placeholder="0" />
            </label>
            <label>
              Minutes
              <input type="number" name="minutes" step="1" min="0" max="59" placeholder="0" />
            </label>
            {mode === 'issue' && (
              <label>
                Paid in USD (optional)
                <input name="paid" inputMode="decimal" placeholder="0.00" />
              </label>
            )}
          </div>
          <label>
            Reason · visible to client
            <input
              required
              name="reason"
              placeholder={mode === 'issue' ? 'Prepaid recording time' : 'Recording session'}
            />
          </label>
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : mode === 'issue' ? 'Issue credit' : 'Apply time'}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {!!data.credits?.length && (
        <details open={api.staff}>
          <summary>Time history</summary>
          {data.credits.map((row) => (
            <div className="cp-line cp-track" key={row.id}>
              <span>
                {row.reason}
                <small>
                  {new Date(row.created).toLocaleDateString()}
                  {api.staff && row.author ? ' · ' + row.author : ''}
                  {api.staff && row.paidCents != null
                    ? ' · $' + (row.paidCents / 100).toFixed(2) + ' paid'
                    : ''}
                </small>
              </span>
              <strong>
                {row.minutes > 0 ? '+' : '−'}
                {duration(Math.abs(row.minutes))}
              </strong>
            </div>
          ))}
        </details>
      )}
    </section>
  )
}
