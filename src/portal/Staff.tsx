import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChevronRight, FolderPlus, Mail, RefreshCw } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { fetchProjects, type Project } from '../lib/queries/projects'
import { isSampleMode } from '../preview/sampleMode'
import { portalOrigin } from './config'
import { gateway, problem, type Directory, type StaffProfile, type Api, type Work, type Payload } from './api'
import { Library, Upload, Works } from './Library'
import Sessions from './Sessions'
import Credits, { duration } from './Credits'
import { CalendarDays, FolderOpen, Clock3 } from 'lucide-react'
import './portal.css'

async function staffToken() {
  if (isSampleMode()) throw Error('Client records are unavailable in sample mode.')
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw Error('Please sign in to Workspace.')
  return data.session.access_token
}
const count = (n: number, label: string) => n + ' ' + label + (n === 1 ? '' : 's')
const staffDirectory = gateway(portalOrigin, staffToken)
type StaffProps = { demoApi?: (id?: string) => Api }
const tabs = ['Overview', 'Sessions', 'Music', 'Credits', 'Notes', 'Activity'] as const

function ProjectLink({ work, api, refresh }: { work: Work; api: Api; refresh: () => Promise<void> }) {
  const [projects, set] = useState<Project[]>()
  const [message, warn] = useState('')
  const [busy, lock] = useState(false)
  return (
    <section className="cp-panel cp-stack">
      <h3>Internal project</h3>
      {work.workspace ? (
        <form
          className="cp-stack"
          onSubmit={async (e) => {
            e.preventDefault()
            const form = e.currentTarget
            lock(true)
            try {
              const { error } = await supabase.rpc('add_project_task', {
                p_project_id: work.workspace!,
                p_title: String(new FormData(form).get('title')).trim(),
              })
              if (error) throw Error(error.message)
              form.reset()
              warn('Task added to your Workspace project.')
            } catch (e) {
              warn(problem(e))
            } finally {
              lock(false)
            }
          }}
        >
          <Link to={'/projects/' + work.workspace}>Open Workspace project ↗</Link>
          <label>
            New project task
            <input required name="title" placeholder="Prepare the next mix" />
          </label>
          <button disabled={busy}>Add task</button>
        </form>
      ) : projects ? (
        <label>
          Link to a Workspace project
          <select
            value=""
            onChange={async (e) => {
              try {
                await api.post('link', { id: work.id, workspace: e.target.value })
                await refresh()
              } catch (e) {
                warn(problem(e))
              }
            }}
          >
            <option value="">Choose a project</option>
            {projects.map((p) => (
              <option value={p.id} key={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <button
          onClick={() =>
            fetchProjects()
              .then(set)
              .catch((e) => warn(problem(e)))
          }
        >
          <FolderPlus />
          Link a project
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  )
}

function Client({
  id,
  dir,
  update,
  demoApi,
}: StaffProps & { id: string; dir: Directory; update: () => void }) {
  const api = useMemo(() => (demoApi ? demoApi(id) : gateway(portalOrigin, staffToken, id)), [demoApi, id])
  const [data, set] = useState<StaffProfile>()
  const [error, warn] = useState('')
  const [page, go] = useState<(typeof tabs)[number]>('Overview')
  const [work, choose] = useState<string>()
  const [upload, prepare] = useState(false)
  const [busy, lock] = useState(false)
  async function reload() {
    try {
      set(await api.post<StaffProfile>('overview'))
      warn('')
      update()
    } catch (e) {
      set(undefined)
      warn(problem(e))
    }
  }
  const waiting = data?.files.some((f) => ['pending', 'processing'].includes(f.state))
  useEffect(() => {
    void reload()
    const timer = setInterval(
      () => {
        if (!document.hidden) void reload()
      },
      waiting ? 5000 : 60000,
    )
    return () => clearInterval(timer)
  }, [api, waiting])
  async function act(op: string, p: Payload = {}) {
    lock(true)
    warn('')
    try {
      await api.post(op, p)
      await reload()
      return true
    } catch (e) {
      warn(problem(e))
      return false
    } finally {
      lock(false)
    }
  }
  if (!data)
    return (
      <div>
        {error || 'Opening client…'} {error && <button onClick={reload}>Retry</button>}
      </div>
    )
  const current = data.works.find((w) => w.id === work)
  const props = { data, api, reload }
  return (
    <div className="cp-stack cp-profile">
      <div className="cp-hero cp-line">
        <div className="cp-stack">
          <span>Client · {data.engineers.map((m) => m.name).join(', ') || 'No engineer assigned'}</span>
          <h1>{data.name}</h1>
          <p>{[data.email, data.phone].filter(Boolean).join(' · ')}</p>
          <button
            className="primary"
            onClick={() => {
              go('Music')
              prepare(true)
            }}
          >
            Send files
          </button>
        </div>
      </div>
      <div className="cp-actions cp-tabs">
        {tabs.map((t) => (
          <button
            key={t}
            aria-pressed={t === page}
            onClick={() => {
              go(t)
              choose(undefined)
              prepare(false)
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {!!data.mailErrors && (
        <p role="alert">
          Email delivery failed. <button onClick={() => act('retryMail')}>Retry email</button>
        </p>
      )}
      <div className={'cp-stack ' + (page === 'Overview' ? 'cp-overview' : 'cp-sheet')}>
        {page === 'Overview' ? (
          <>
            <div className="cp-works cp-queue">
              <button className="cp-work" onClick={() => go('Sessions')}>
                <CalendarDays />
                {count(data.requests.length, 'session request')} <ChevronRight />
              </button>
              <button className="cp-work" onClick={() => go('Music')}>
                <FolderOpen />
                {count(data.files.filter((f) => f.incoming && !f.seen).length, 'new file')} <ChevronRight />
              </button>
              <button className="cp-work" onClick={() => go('Credits')}>
                <Clock3 />
                {data.balanceMinutes ? duration(data.balanceMinutes) + ' prepaid' : 'Add prepaid time'}
                <ChevronRight />
              </button>
            </div>
            <details className="cp-panel cp-access">
              <summary>Portal access · {data.access}</summary>
              {dir.admin ? (
                <>
                  <form
                    key={data.engineers.map((m) => m.id).join()}
                    className="cp-stack"
                    onSubmit={(e) => {
                      e.preventDefault()
                      void act('assign', { engineers: new FormData(e.currentTarget).getAll('engineer') })
                    }}
                  >
                    <p>Assigned engineers</p>
                    <div className="cp-fields">
                      {dir.engineers.map((m) => (
                        <label className="cp-check" key={m.id}>
                          <input
                            type="checkbox"
                            name="engineer"
                            value={m.id}
                            defaultChecked={data.engineers.some((x) => x.id === m.id)}
                          />
                          {m.name}
                        </label>
                      ))}
                    </div>
                    <button disabled={busy}>Save assignments</button>
                  </form>
                  <div className="cp-actions">
                    <button
                      className="primary"
                      disabled={busy || !data.email || !data.engineers.length}
                      onClick={() => {
                        if (
                          confirm(
                            demoApi
                              ? 'Simulate an invitation? No email will be sent.'
                              : 'Send a seven-day invitation to ' +
                                  data.email +
                                  '? This signs out any existing client session.',
                          )
                        )
                          void act('invite', { email: data.email })
                      }}
                    >
                      <Mail />
                      {demoApi
                        ? 'Simulate invitation'
                        : data.access === 'Off'
                          ? 'Invite client'
                          : 'Send new invitation'}
                    </button>
                    {data.access !== 'Off' && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (confirm('Remove portal access for ' + data.name + '?')) void act('revoke')
                        }}
                      >
                        Revoke access
                      </button>
                    )}
                  </div>
                  <small>
                    {!data.engineers.length || !data.email
                      ? 'Save an engineer and a contact email before inviting. '
                      : ''}
                    {!demoApi && <Link to="/sessions#clients">Edit directory</Link>}
                  </small>
                </>
              ) : (
                <p>Assigned to {data.engineers.map((x) => x.name).join(', ')}</p>
              )}
            </details>
            <Works
              staff
              data={data}
              open={(w) => {
                choose(w.id)
                go('Music')
              }}
            />
          </>
        ) : page === 'Sessions' ? (
          <Sessions {...props} />
        ) : page === 'Music' ? (
          upload ? (
            <Upload
              {...props}
              initial={work}
              done={(w) => {
                prepare(false)
                choose(w || work)
              }}
            />
          ) : current ? (
            <>
              <button onClick={() => choose(undefined)}>
                <ArrowLeft />
                All music
              </button>
              <Library key={current.id} {...props} work={current} upload={() => prepare(true)} />
              {!demoApi && <ProjectLink work={current} api={api} refresh={reload} />}
            </>
          ) : (
            <Works staff all data={data} open={(w) => choose(w.id)} />
          )
        ) : page === 'Credits' ? (
          <Credits {...props} admin={dir.admin} />
        ) : page === 'Notes' ? (
          <>
            <form
              className="cp-stack cp-panel"
              onSubmit={async (e) => {
                e.preventDefault()
                const form = e.currentTarget
                if (await act('note', { body: new FormData(form).get('note') })) form.reset()
              }}
            >
              <label>
                Private note · assigned staff and admins only
                <textarea name="note" rows={4} required />
              </label>
              <button className="primary" disabled={busy}>
                Save note
              </button>
            </form>
            {data.notes.map((n) => (
              <div className="cp-panel cp-copy" key={n.id}>
                {n.body}
                <small>
                  {dir.engineers.find((m) => m.id === n.author)?.name || 'Staff'} ·{' '}
                  {new Date(n.created).toLocaleString()}
                </small>
              </div>
            ))}
          </>
        ) : (
          data.events.map((e) => (
            <div key={e.id} className="cp-track">
              {e.label}
              <small>{new Date(e.created).toLocaleString()}</small>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export default function Staff({ demoApi }: StaffProps) {
  const directory = useMemo(() => (demoApi ? demoApi() : staffDirectory), [demoApi])
  const [params, navigate] = useSearchParams()
  const [dir, set] = useState<Directory>()
  const [error, warn] = useState('')
  const [q, search] = useState('')
  const client = params.get('client')
  function refresh() {
    void directory
      .post<Directory>('directory')
      .then((r) => {
        set(r)
        warn('')
      })
      .catch((e) => {
        warn(problem(e))
        set(undefined)
      })
  }
  useEffect(() => {
    refresh()
    const timer = setInterval(() => {
      if (!document.hidden) refresh()
    }, 60000)
    return () => clearInterval(timer)
  }, [])
  const people = dir?.people
    .filter((p) => p.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.requests + b.incoming + b.alerts - a.requests - a.incoming - a.alerts)
  return (
    <div className="cp cp-staff">
      <div className={'cp-body cp-stack ' + (!client ? 'cp-sheet' : '')}>
        <div className="cp-line">
          {client ? (
            <button onClick={() => navigate(demoApi ? { view: 'engineer' } : {})}>
              <ArrowLeft />
              Clients
            </button>
          ) : (
            <h1>Clients</h1>
          )}
          <div className="cp-actions">
            <Link to="/sessions#clients">
              {demoApi && !isSampleMode() ? 'Open live directory' : 'Booking directory'}
            </Link>
            <button onClick={refresh} aria-label="Refresh clients">
              <RefreshCw />
            </button>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        {!dir ? (
          !error && 'Loading…'
        ) : client ? (
          <Client demoApi={demoApi} key={client} id={client} dir={dir} update={refresh} />
        ) : (
          <>
            <input
              aria-label="Search clients"
              placeholder="Find a client"
              type="search"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            {people?.map((p) => (
              <button className="cp-work" key={p.id} onClick={() => navigate({ client: p.id })}>
                <strong>{p.name}</strong>
                <span>
                  {!!p.requests && <small>{count(p.requests, 'booking request')}</small>}
                  {!!p.incoming && <small>{count(p.incoming, 'new file')}</small>}
                  {!!p.alerts && (
                    <small>
                      {p.alerts} need{p.alerts === 1 ? 's' : ''} attention
                    </small>
                  )}
                </span>
                <ChevronRight />
              </button>
            ))}
            {!people?.length && (
              <p>No matching clients. An admin can assign clients in the booking directory.</p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
