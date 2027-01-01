import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpFromLine,
  Check,
  ChevronRight,
  Download,
  FileAudio,
  Headphones,
  Pause,
  Play,
} from 'lucide-react'
import { covers } from './studioArt'
import SongEditor from './SongEditor'
import { ApiError, problem, type Api, type Asset, type Profile, type StaffProfile, type Work } from './api'

type Props = { api: Api; data: Profile; reload: () => Promise<void> }
const size = (bytes: number) =>
  bytes < 1048576 ? Math.ceil(bytes / 1024) + ' KB' : (bytes / 1048576).toFixed(1) + ' MB'
const shortDate = (date: string) =>
  new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
const clock = (s: number) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
const chunkSize = 8 * 1024 * 1024

async function upload(
  api: Api,
  file: File,
  work: string,
  client: string,
  signal: AbortSignal,
  show: (n: number) => void,
) {
  const key =
    'cp-transfer:' + JSON.stringify([client, work, file.name, file.size, file.lastModified, api.staff])
  let id = crypto.randomUUID() as string
  if (!api.demo)
    try {
      id = localStorage.getItem(key) || id
      localStorage.setItem(key, id)
    } catch {
      /* in-memory only */
    }
  const info = { id, label: file.name, bytes: file.size, work }
  let offset = 0,
    started = false,
    retries = 0,
    resets = 0
  while (!signal.aborted) {
    const op = !started ? 'start' : offset === file.size ? 'finish' : 'chunk'
    try {
      const r = await api.post<{ offset: number; finished: boolean }>(
        op,
        { ...info, offset },
        op === 'chunk' ? file.slice(offset, offset + chunkSize, 'application/octet-stream') : undefined,
        signal,
      )
      if (started && r.offset <= offset && !r.finished && ++resets > 2)
        throw new ApiError(409, 'Could not resume. Try again.')
      started = true
      offset = r.offset
      show(offset)
      retries = 0
      if (r.finished) {
        if (!api.demo)
          try {
            localStorage.removeItem(key)
          } catch {
            /* no storage */
          }
        return
      }
    } catch (e) {
      if (signal.aborted || retries >= 3 || (e instanceof ApiError && e.status < 500)) throw e
      await new Promise((r) => setTimeout(r, 1000 * 2 ** retries++))
    }
  }
  throw Error('Paused')
}

export function Upload({
  data,
  api,
  reload,
  initial,
  done,
}: Props & { initial?: string; done: (id?: string) => void }) {
  const [work, select] = useState(initial || '')
  const [title, name] = useState('')
  const [queue, set] = useState<File[]>([])
  const [error, warn] = useState('')
  const [progress, update] = useState(0)
  const [busy, lock] = useState(false)
  const control = useRef<AbortController | null>(null)
  const oversized = queue.find((file) => !file.size || file.size > data.maxBytes)
  const limit = Math.floor(data.maxBytes / 1048576).toLocaleString() + ' MiB'
  const picker = useRef<HTMLInputElement>(null)
  useEffect(() => () => control.current?.abort(), [])
  async function send() {
    const controller = new AbortController()
    control.current = controller
    lock(true)
    warn('')
    try {
      let target = work
      if (!target) {
        target = crypto.randomUUID()
        await api.post('work', { id: target, title })
        select(target)
      }
      for (const file of queue) {
        update(0)
        await upload(api, file, target, data.client, controller.signal, update)
        set((q) => q.slice(1))
      }
      await reload()
      done(target)
    } catch (e) {
      warn(controller.signal.aborted ? 'Paused. Resume when you’re ready.' : problem(e))
    } finally {
      lock(false)
    }
  }
  return (
    <section className="cp-panel cp-stack">
      <h2>{api.staff ? 'Prepare files' : 'Send files'}</h2>
      <label>
        Project
        <select value={work} onChange={(e) => select(e.target.value)} disabled={busy}>
          <option value="">Start something new</option>
          {work && !data.works.some((w) => w.id === work) && <option value={work}>{title}</option>}
          {data.works.map((w) => (
            <option value={w.id} key={w.id}>
              {w.title}
            </option>
          ))}
        </select>
      </label>
      {!work && (
        <label>
          Song or project name
          <input
            value={title}
            onChange={(e) => name(e.target.value)}
            placeholder="Name your project"
            disabled={busy}
          />
        </label>
      )}
      <button
        className="cp-drop"
        disabled={busy}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          if (!busy) set(Array.from(e.dataTransfer.files))
        }}
        onClick={() => picker.current?.click()}
      >
        <ArrowUpFromLine />
        Choose files or drop them here
        <small>Audio, ZIP, PDF, DOCX, text or images · Up to {limit} each</small>
      </button>
      <input
        type="file"
        hidden
        multiple
        ref={picker}
        onChange={(e) => {
          set(Array.from(e.target.files || []))
          e.target.value = ''
        }}
      />
      {queue.map((file, i) => (
        <div className="cp-stack" key={i}>
          <p>
            {file.name} · {size(file.size)}
          </p>
          {i === 0 && busy && <progress max={file.size} value={progress} />}
        </div>
      ))}
      <small>
        {api.demo
          ? 'Practice with sample files only. Files stay in this tab and disappear when you leave Clients.'
          : api.staff
            ? 'Files stay private until you review and send them.'
            : 'Keep this page open. If interrupted, reselect the same project and file to resume.'}
      </small>
      {oversized && (
        <p role="alert">
          {oversized.name}{' '}
          {oversized.size
            ? 'is over ' + limit + '. Split it into smaller files.'
            : 'is empty. Select another file.'}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="cp-actions">
        <button
          className="primary"
          disabled={!!oversized || busy || !queue.length || (!work && !title.trim())}
          onClick={() => void send()}
        >
          {busy ? 'Uploading…' : error ? 'Retry' : api.staff ? 'Upload privately' : 'Send'}{' '}
          {queue.length || ''}
        </button>
        {busy ? (
          <button onClick={() => control.current?.abort()}>Pause</button>
        ) : (
          <button onClick={() => done()}>Back</button>
        )}
      </div>
    </section>
  )
}

export function Player({ api, file }: { api: Api; file: Asset }) {
  const ref = useRef<HTMLAudioElement>(null)
  const [playing, set] = useState(false)
  const [elapsed, at] = useState(0)
  const [duration, total] = useState(0)
  const [error, warn] = useState('')
  async function toggle() {
    const audio = ref.current!
    if (!audio.paused) {
      audio.pause()
      return
    }
    try {
      warn('')
      if (!audio.src || audio.error) audio.src = await api.url(file.id, 'preview')
      await audio.play()
    } catch {
      warn('Preview unavailable. Try again.')
    }
  }
  return (
    <div>
      <div className="cp-audio">
        <button className="cp-play" onClick={toggle} aria-label={(playing ? 'Pause ' : 'Play ') + file.label}>
          {playing ? <Pause /> : <Play />}
        </button>
        <audio
          ref={ref}
          preload="none"
          onTimeUpdate={(e) => at(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => total(e.currentTarget.duration)}
          onPlay={(e) => {
            document.querySelectorAll('.cp audio').forEach((a) => {
              if (a !== e.currentTarget) (a as HTMLAudioElement).pause()
            })
            set(true)
          }}
          onPause={() => set(false)}
          onError={() => warn('Preview unavailable. Try again.')}
        />
        <input
          aria-label={'Seek ' + file.label}
          type="range"
          min="0"
          max={duration}
          value={elapsed}
          step=".1"
          onChange={(e) => {
            ref.current!.currentTime = +e.target.value
            at(+e.target.value)
          }}
        />
        <small>{duration ? clock(elapsed) + ' / ' + clock(duration) : 'Preview'}</small>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

export function Works({
  data,
  open,
  all = false,
  staff = false,
  api,
}: {
  data: Profile
  open: (w: Work) => void
  all?: boolean
  staff?: boolean
  api?: Api
}) {
  const sorted = [...data.works].sort((a, b) => last(b) - last(a))
  function last(w: Work) {
    return Date.parse(data.files.find((f) => f.work === w.id)?.created || '1970-01-01')
  }
  return (
    <section className="cp-stack cp-projects">
      <div className="cp-line">
        <h2>{staff ? 'Music and files' : all ? 'My music' : 'Your music'}</h2>
        {api && <SongEditor api={api} data={data} />}
      </div>
      {!sorted.length && <p className="cp-panel">Your uploads and studio deliveries will appear here.</p>}
      <div className="cp-works">
        {sorted.map((w, index) => {
          const items = data.files.filter((f) => f.work === w.id)
          const latest = items.find((f) => f.delivery && !f.withdrawn)
          return (
            <button key={w.id} className="cp-work" onClick={() => open(w)}>
              <img
                className="cp-album"
                alt=""
                src={(covers.find((c) => c.title === w.title) || covers[index % covers.length])!.url}
              />
              <span>
                <strong>{w.title}</strong>
                <small>
                  {staff && items.some((f) => ['blocked', 'missing'].includes(f.state))
                    ? 'Needs attention'
                    : staff && items.some((f) => f.incoming && !f.seen)
                      ? 'New files'
                      : latest
                        ? latest.kind + ' · Version ' + latest.version
                        : items.length
                          ? 'Files received'
                          : 'In progress'}
                </small>
              </span>
              <ChevronRight />
            </button>
          )
        })}
      </div>
    </section>
  )
}

function Publish({ data, api, reload, work, available }: Props & { work: Work; available: Asset[] }) {
  const [review, set] = useState(false)
  const [ids, pick] = useState<string[]>([])
  const [kind, choose] = useState('Mix')
  const [downloads, allow] = useState(false)
  const [message, note] = useState('')
  const [busy, lock] = useState(false)
  const [error, warn] = useState('')
  const files = available.filter((f) => ids.includes(f.id))
  const audioOnly = files.every((f) => f.preview)
  const download = downloads || !audioOnly
  const email = (data as StaffProfile).email
  const [recipient, confirmRecipient] = useState(email)
  async function publish() {
    lock(true)
    warn('')
    try {
      await api.post('publish', {
        work: work.id,
        id: crypto.randomUUID(),
        kind,
        downloads: download,
        files: ids,
        message,
        recipient,
      })
      await reload()
      set(false)
      pick([])
      note('')
    } catch (e) {
      warn(problem(e))
    } finally {
      lock(false)
    }
  }
  return (
    <section className="cp-panel cp-stack">
      <h3>{review ? 'Review delivery' : 'Prepare a delivery'}</h3>
      {review ? (
        <>
          <p>
            To <strong>{data.name}</strong> · {recipient}
          </p>
          <p>
            {work.title} · {kind} · {download ? 'Downloads allowed' : 'Listen only'}
          </p>
          {files.map((f) => (
            <p key={f.id}>{f.label}</p>
          ))}
          <p className="cp-copy">{message}</p>
          <div className="cp-actions">
            <button disabled={busy || files.length !== ids.length} className="primary" onClick={publish}>
              Send to {data.name}
            </button>
            <button onClick={() => set(false)} disabled={busy}>
              Back
            </button>
          </div>
        </>
      ) : (
        <>
          {available.map((f) => (
            <label key={f.id} className="cp-check">
              <input
                type="checkbox"
                checked={ids.includes(f.id)}
                onChange={(e) => pick(e.target.checked ? [...ids, f.id] : ids.filter((id) => id !== f.id))}
              />
              {f.label}
            </label>
          ))}
          <div className="cp-fields">
            <label>
              Delivery
              <select value={kind} onChange={(e) => choose(e.target.value)}>
                {['Mix', 'Master', 'Stems', 'Other'].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Client access
              <select
                disabled={!audioOnly}
                value={download ? 'yes' : 'no'}
                onChange={(e) => allow(e.target.value === 'yes')}
              >
                <option value="no">Listen only</option>
                <option value="yes">Allow downloads</option>
              </select>
            </label>
          </div>
          <label>
            Message (optional)
            <textarea value={message} onChange={(e) => note(e.target.value)} />
          </label>
          <button
            className="primary"
            disabled={!files.length}
            onClick={() => {
              confirmRecipient(email)
              set(true)
            }}
          >
            Review delivery
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}

export function Library(props: Props & { work: Work; upload: () => void }) {
  const { data, api, work, reload } = props
  const [error, warn] = useState('')
  const assets = data.files.filter((f) => f.work === work.id)
  const drafts = assets.filter((f) => !f.incoming && !f.delivery && f.state === 'ready')
  const groups = Array.from(new Set(assets.map((f) => f.delivery || (f.incoming ? 'incoming' : 'draft'))))
  async function act(op: string, id: string) {
    try {
      warn('')
      await api.post(op, { id })
      await reload()
    } catch (e) {
      warn(problem(e))
    }
  }
  return (
    <section className="cp-stack">
      <div className="cp-line">
        <h2>{work.title}</h2>
        <button className="primary" onClick={props.upload}>
          <ArrowUpFromLine />
          {api.staff ? 'Prepare files' : 'Send files'}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {api.staff && drafts.length > 0 && <Publish {...props} available={drafts} />}
      {groups.map((group) => {
        const rows = assets.filter((f) => (f.delivery || (f.incoming ? 'incoming' : 'draft')) === group)
        const first = rows[0]!
        return (
          <article key={group} className="cp-stack cp-panel">
            <div className="cp-line">
              <h3>
                {first.delivery
                  ? first.kind + ' · Version ' + first.version
                  : first.incoming
                    ? api.staff
                      ? 'From client'
                      : 'Files you sent'
                    : 'Private drafts'}
              </h3>
              {first.delivery && (
                <span className="cp-tag">
                  {first.withdrawn ? 'Withdrawn' : first.downloads ? 'Downloads enabled' : 'Listen only'}
                </span>
              )}
            </div>
            {first.message && <p className="cp-copy">{first.message}</p>}
            {rows.map((f) => (
              <div className="cp-stack cp-track" key={f.id}>
                <div className="cp-line">
                  <div>
                    <strong>{f.label}</strong>
                    <small>
                      {size(f.bytes)} · {shortDate(f.created)}
                    </small>
                  </div>
                  {f.state === 'ready' ? (
                    api.staff || f.downloads ? (
                      <button
                        aria-label={'Download ' + f.label}
                        onClick={async () => {
                          try {
                            const href = await api.url(f.id, 'original')
                            if (api.demo) {
                              const link = document.createElement('a')
                              link.href = href
                              link.download = f.label
                              link.click()
                            } else location.assign(href)
                          } catch (e) {
                            warn(problem(e))
                          }
                        }}
                      >
                        <Download />
                        Download
                      </button>
                    ) : (
                      <Headphones aria-label="Listen only" />
                    )
                  ) : ['pending', 'processing'].includes(f.state) ? (
                    <span role="status">
                      <FileAudio /> Checking file…
                    </span>
                  ) : (
                    <span role="alert">File unavailable · {f.state}</span>
                  )}
                  {api.staff && ['blocked', 'missing'].includes(f.state) && (
                    <button onClick={() => act('rescan', f.id)}>Retry check</button>
                  )}
                  {api.staff && f.incoming && !f.seen && f.state === 'ready' && (
                    <button onClick={() => act('seen', f.id)}>
                      <Check />
                      Mark received
                    </button>
                  )}
                </div>
                <SongEditor api={api} data={data} file={f} />
                {f.preview && f.state === 'ready' && <Player api={api} file={f} />}
              </div>
            ))}
            {api.staff && first.delivery && !first.withdrawn && (
              <button
                onClick={() => {
                  if (confirm('Remove this whole version from the client library?'))
                    void act('withdrawDelivery', group)
                }}
              >
                Withdraw version
              </button>
            )}
          </article>
        )
      })}
    </section>
  )
}
