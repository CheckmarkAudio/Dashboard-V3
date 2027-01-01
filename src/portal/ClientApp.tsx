import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpFromLine,
  CalendarDays,
  ChevronRight,
  Headphones,
  House,
  LogOut,
  Music2,
} from 'lucide-react'
import AudioWordmark from '../components/AudioWordmark'
import { ApiError, gateway, prettyDay, problem, upcoming, when, type Profile } from './api'
import { Library, Upload, Works } from './Library'
import Sessions from './Sessions'
import './portal.css'

const api = gateway()
function Login({ refresh }: { refresh: () => Promise<void> }) {
  const [email, address] = useState('')
  const [sent, set] = useState(false)
  const [busy, lock] = useState(false)
  const [error, warn] = useState('')
  return (
    <main className="cp-sign">
      <div className="cp-vinyl" aria-hidden="true">
        <Headphones />
      </div>
      <form
        className="cp-stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const code = new FormData(e.currentTarget).get('code')
          lock(true)
          warn('')
          try {
            await api.post(sent ? 'verify' : 'code', { email, code })
            if (sent) await refresh()
            else set(true)
          } catch (e) {
            warn(problem(e))
          } finally {
            lock(false)
          }
        }}
      >
        <AudioWordmark />
        <h1>{sent ? 'Check your email' : 'Your studio, in one place.'}</h1>
        {sent ? (
          <>
            <p>
              If {email} has a current invitation, you’ll get a one-time code. Check spam or ask the studio
              for a new invite.
            </p>
            <label>
              Sign-in code
              <input
                key="code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                required
              />
            </label>
          </>
        ) : (
          <>
            <p>Book a session, send files and listen to your latest mixes.</p>
            <label>
              Email address
              <input
                key="email"
                type="email"
                autoComplete="email"
                required
                placeholder="Your invited address"
                value={email}
                onChange={(e) => address(e.target.value)}
              />
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'One moment…' : sent ? 'Sign in' : 'Email me a code'} <ChevronRight />
        </button>
        {sent && (
          <button
            type="button"
            onClick={() => {
              set(false)
              warn('')
            }}
          >
            Use another email or resend
          </button>
        )}
      </form>
    </main>
  )
}

const tabs = [
  ['Home', House],
  ['Music', Music2],
  ['Sessions', CalendarDays],
] as const
type Tab = (typeof tabs)[number][0] | 'Book' | 'Send'
export default function ClientApp() {
  const [data, set] = useState<Profile | null>()
  const [page, go] = useState<Tab>('Home')
  const [id, select] = useState<string>()
  const [error, warn] = useState('')
  async function refresh() {
    try {
      set(await api.post<Profile>('overview'))
      warn('')
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        set(null)
        select(undefined)
        go('Home')
      } else warn(problem(e))
    }
  }
  useEffect(() => {
    void refresh()
    const handle = () => {
      if (!document.hidden) void refresh()
    }
    window.addEventListener('pageshow', handle)
    document.addEventListener('visibilitychange', handle)
    return () => {
      window.removeEventListener('pageshow', handle)
      document.removeEventListener('visibilitychange', handle)
    }
  }, [])
  const waiting = data?.files.some((f) => ['pending', 'processing'].includes(f.state))
  useEffect(() => {
    if (!data) return
    const timer = setInterval(
      () => {
        if (!document.hidden) void refresh()
      },
      waiting ? 5000 : 60000,
    )
    return () => clearInterval(timer)
  }, [waiting, !!data])
  function navigate(tab: Tab, work?: string) {
    go(tab)
    select(work)
    window.scrollTo(0, 0)
  }
  if (!data)
    return (
      <div className="cp cp-client">
        {data === null ? (
          <Login refresh={refresh} />
        ) : error ? (
          <p role="alert">
            {error} <button onClick={refresh}>Retry</button>
          </p>
        ) : (
          <p role="status">Opening your studio…</p>
        )}
      </div>
    )
  const current = data.works.find((w) => w.id === id)
  const next = data.sessions.find(upcoming)
  const pending = data.requests[0]
  const active = page === 'Book' ? 'Sessions' : page === 'Send' ? 'Music' : page
  const props = { api, data, reload: refresh }
  return (
    <div className="cp cp-client">
      <header className="cp-head">
        <AudioWordmark />
        <nav aria-label="Your studio">
          {tabs.map(([t, Icon]) => (
            <button key={t} aria-current={active === t ? 'page' : undefined} onClick={() => navigate(t)}>
              <Icon />
              {t}
            </button>
          ))}
        </nav>
        <button
          onClick={async () => {
            try {
              await api.post('logout')
              location.replace('/')
            } catch (e) {
              warn(problem(e))
            }
          }}
        >
          <LogOut />
          Sign out
        </button>
      </header>
      <main className="cp-body cp-stack">
        {error && (
          <p role="alert">
            {error} <button onClick={refresh}>Retry</button>
          </p>
        )}
        {page === 'Home' ? (
          <>
            <h1>Welcome back, {data.name.split(' ')[0]}</h1>
            <section className="cp-hero">
              <div className="cp-stack">
                <span>{next ? 'Your next session' : pending ? 'Session request' : 'Checkmark Audio'}</span>
                <h2>
                  {next
                    ? prettyDay(next.day)
                    : pending
                      ? pending.status === 'proposed'
                        ? 'New time offered'
                        : 'Waiting for confirmation'
                      : 'Ready to record?'}
                </h2>
                <p>
                  {next
                    ? [when(next.day, next.starts), next.room, next.engineer].filter(Boolean).join(' · ')
                    : pending
                      ? prettyDay(pending.day) + ' · ' + when(pending.day, pending.starts)
                      : 'Book studio time or send us your latest tracks.'}
                </p>
                {(next || pending) && (
                  <button onClick={() => navigate('Sessions')}>
                    View sessions <ChevronRight />
                  </button>
                )}
              </div>
              <div className="cp-vinyl" aria-hidden="true">
                <Headphones />
              </div>
            </section>
            <div className="cp-fast">
              <button className="primary" onClick={() => navigate('Book')}>
                <CalendarDays />
                Book a session
              </button>
              <button onClick={() => navigate('Send')}>
                <ArrowUpFromLine />
                Send files
              </button>
            </div>
            {pending && next && (
              <button onClick={() => navigate('Sessions')}>
                {pending.status === 'proposed' ? 'Review proposed time' : 'View pending requests'}{' '}
                <ChevronRight />
              </button>
            )}
            <Works data={data} open={(w) => navigate('Music', w.id)} />
          </>
        ) : page === 'Send' ? (
          <Upload {...props} initial={id} done={(work) => navigate('Music', work || id)} />
        ) : page === 'Music' ? (
          current ? (
            <>
              <button onClick={() => navigate('Music')}>
                <ArrowLeft />
                All music
              </button>
              <Library {...props} work={current} upload={() => navigate('Send', id)} />
            </>
          ) : (
            <>
              <button className="primary" onClick={() => navigate('Send')}>
                <ArrowUpFromLine />
                Send files
              </button>
              <Works data={data} all open={(w) => select(w.id)} />
            </>
          )
        ) : (
          <Sessions key={page} {...props} startBooking={page === 'Book'} />
        )}
      </main>
    </div>
  )
}
