import { useEffect, useRef, useState } from 'react'
import Converter from './Converter'
import { Repeat2, Disc3, Download, ImagePlus, Music2, Pencil, X } from 'lucide-react'
import { problem, type Api, type Asset, type Profile } from './api'
import { covers } from './studioArt'
import {
  audioTypes,
  canEdit,
  checkSize,
  downloadName,
  editSong,
  fields,
  readCover,
  readSong,
  type Info,
  type Key,
} from './songInfo'

type Source = { api: Api; data: Profile; file?: Asset }
type Song = { label: string; blob: Blob; initial: Info }

export default function SongEditor(props: Source) {
  const [open, show] = useState<'edit' | 'convert' | null>(null)
  if (props.api.staff || (props.file && !canEdit(props.file))) return null
  return (
    <div className="cp-actions cp-tools">
      <button type="button" onClick={() => show('edit')} aria-haspopup="dialog">
        <Pencil /> Edit song info
      </button>
      <button type="button" onClick={() => show('convert')} aria-haspopup="dialog">
        <Repeat2 /> Convert audio
      </button>
      {open && <Editor {...props} convert={open === 'convert'} close={() => show(null)} />}
    </div>
  )
}

function Editor({ api, data, file, close, convert }: Source & { close: () => void; convert: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [conversion, prepare] = useState<{ blob: Blob; label: string }>()
  const [song, setSong] = useState<Song>()
  const [reading, setReading] = useState(false)
  const [error, warn] = useState('')
  const loading = useRef<AbortController | null>(null)

  async function load(source: Asset | File) {
    const task = new AbortController()
    loading.current?.abort()
    loading.current = task
    setReading(true)
    warn('')
    try {
      const local = source instanceof File
      const label = local ? source.name : source.label
      checkSize(local ? source.size : source.bytes)
      let blob: Blob
      if (local) blob = source
      else {
        if (!canEdit(source)) throw Error('This file isn’t available for download.')
        const result = await fetch(await api.url(source.id, 'original'), { signal: task.signal })
        if (!result.ok) throw Error('Unable to open this file. Refresh your Music page and try again.')
        blob = await result.blob()
      }
      if (convert) {
        if (!task.signal.aborted) prepare({ label, blob })
        return
      }
      const initial = await readSong(blob, label).catch(() => {
        throw Error('Couldn’t read this song. Check the audio format or try another file.')
      })
      if (!task.signal.aborted) setSong({ blob, label, initial })
    } catch (e) {
      if (!task.signal.aborted) warn(problem(e))
    } finally {
      if (!task.signal.aborted) setReading(false)
    }
  }
  useEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    if (file) void load(file)
    return () => {
      loading.current?.abort()
      modal.close()
    }
  }, [])
  const options = data.files.filter(canEdit)
  return (
    <dialog ref={dialog} className="cp-editor" aria-labelledby="song-editor-title" onCancel={close}>
      <header className="cp-line">
        <h2 id="song-editor-title">{convert ? 'Convert audio' : 'Edit song info'}</h2>
        <button type="button" aria-label="Close editor" onClick={close}>
          <X />
        </button>
      </header>
      {conversion ? (
        <Converter {...conversion} close={close} />
      ) : song ? (
        <Details song={song} close={close} />
      ) : reading ? (
        <p role="status">Reading your song…</p>
      ) : (
        <div className="cp-stack">
          <p>
            {convert
              ? 'Choose a track and download it in a different audio format.'
              : 'Choose a song to add cover art, change its details and download your own copy.'}
          </p>
          {error && <p role="alert">{error}</p>}
          <input
            ref={picker}
            hidden
            type="file"
            accept={audioTypes}
            aria-label="Audio file"
            onChange={(e) => {
              const next = e.target.files?.[0]
              if (next) void load(next)
              e.target.value = ''
            }}
          />
          <button className="primary" onClick={() => picker.current?.click()}>
            <Music2 /> Choose audio file
          </button>
          <small>
            MP3, WAV, M4A, FLAC, AIFF, OGG or AAC up to 128 MB. Files you choose stay on this device.
          </small>
          {!!options.length && <h3>From your music</h3>}
          {options.map((f) => (
            <button key={f.id} className="cp-work" onClick={() => void load(f)}>
              <span className="cp-album">
                <Disc3 />
              </span>
              <span>
                {f.label}
                <small>
                  {data.works.find((w) => w.id === f.work)?.title}
                  {f.version ? ' · Version ' + f.version : ''}
                </small>
              </span>
            </button>
          ))}
        </div>
      )}
    </dialog>
  )
}

function Details({ song, close }: { song: Song; close: () => void }) {
  const { initial, label, blob } = song
  const stem = label.slice(0, label.lastIndexOf('.'))
  const [values, update] = useState({ ...initial.values, title: initial.values.title || stem })
  const [filename, rename] = useState(stem)
  const [custom, customize] = useState(false)
  const [cover, setCover] = useState(initial.cover)
  const [src, preview] = useState('')
  const [busy, wait] = useState('')
  const [error, warn] = useState('')
  const [download, saved] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const alive = useRef(true)
  const outputName = downloadName(filename, label)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  useEffect(() => {
    const url =
      cover && /^image\/(jpeg|png|gif|webp)$/i.test(cover.mimeType)
        ? URL.createObjectURL(new Blob([cover.data], { type: cover.mimeType }))
        : ''
    preview(url)
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [cover])
  async function choose(image: File) {
    wait('Opening artwork…')
    warn('')
    saved('')
    try {
      setCover(await readCover(image))
    } catch (e) {
      warn(problem(e))
    } finally {
      wait('')
    }
  }
  async function save() {
    wait('Preparing copy…')
    warn('')
    saved('')
    try {
      const result = await editSong(blob, label, initial, { values, cover })
      if (!alive.current) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(result)
      link.download = outputName
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(link.href), 60000)
      saved(outputName)
    } catch (e) {
      warn(
        e instanceof Error && e.message.startsWith('This format')
          ? e.message
          : 'Couldn’t save this copy. Check the song details or try smaller artwork. Your original is safe.',
      )
    } finally {
      wait('')
    }
  }
  return (
    <form
      className="cp-stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (!busy) void save()
      }}
      onChange={() => saved('')}
    >
      <section className="cp-sleeve">
        <button
          type="button"
          className="cp-cover"
          aria-label="Choose cover image"
          disabled={!!busy}
          onClick={() => picker.current?.click()}
        >
          {src ? <img alt="Cover art preview" src={src} /> : <Disc3 />}
        </button>
        <div className="cp-stack">
          <div>
            <h3>{values.title || stem}</h3>
            <p>{values.artist || 'Artist'}</p>
          </div>
          <input
            ref={picker}
            hidden
            type="file"
            accept="image/png,image/jpeg"
            aria-label="Cover artwork"
            onChange={(e) => {
              const img = e.target.files?.[0]
              if (img) void choose(img)
              e.target.value = ''
            }}
          />
          <div className="cp-actions">
            <button type="button" disabled={!!busy} onClick={() => picker.current?.click()}>
              <ImagePlus /> {cover ? 'Change artwork' : 'Add artwork'}
            </button>
            {cover && (
              <button
                type="button"
                disabled={!!busy}
                onClick={() => {
                  setCover(undefined)
                  saved('')
                  warn('')
                }}
              >
                Remove
              </button>
            )}
          </div>
          <small>JPG or PNG · Up to 15 MB</small>
        </div>
      </section>
      <div className="cp-art-row">
        <strong>Studio artwork</strong>
        {covers.map(({ title, url }) => (
          <button
            type="button"
            key={title}
            disabled={!!busy}
            aria-label={'Use ' + title + ' artwork'}
            onClick={async () => {
              wait('Opening artwork…')
              try {
                const res = await fetch(url)
                if (!res.ok) throw Error()
                await choose(new File([await res.blob()], title + '.jpg', { type: 'image/jpeg' }))
              } catch {
                warn('Artwork unavailable. Try another image.')
                wait('')
              }
            }}
          >
            <img src={url} alt={title} />
          </button>
        ))}
      </div>
      <div className="cp-fields">
        {(Object.keys(fields) as Key[]).map((k) => (
          <label key={k}>
            {fields[k]}
            <input
              value={values[k]}
              disabled={!!busy}
              placeholder={k === 'date' ? 'Year or YYYY-MM-DD' : k === 'trackNumber' ? '1 or 1/12' : ''}
              onChange={(e) => {
                const value = e.target.value
                update({ ...values, [k]: value })
                if (k === 'title' && !custom) rename(value || stem)
              }}
            />
          </label>
        ))}
      </div>
      <label>
        File name
        <span className="cp-name">
          <input
            required
            value={filename}
            disabled={!!busy}
            onChange={(e) => {
              customize(true)
              rename(e.target.value)
            }}
          />
          <span>{label.slice(label.lastIndexOf('.'))}</span>
        </span>
      </label>
      <small>Only your downloaded copy changes. Your original stays as it is.</small>
      {error && <p role="alert">{error}</p>}
      {download && <p role="status">Download started · {download}</p>}
      <div className="cp-actions cp-save">
        <button className="primary" disabled={!!busy || !filename.trim()}>
          <Download />
          {busy || 'Download edited copy'}
        </button>
        <button type="button" onClick={close}>
          {download ? 'Done' : 'Cancel'}
        </button>
      </div>
    </form>
  )
}
