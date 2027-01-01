import { useEffect, useRef, useState } from 'react'
import { Download, Repeat2 } from 'lucide-react'
import { downloadName, readSong, editSong } from './songInfo'

const formats = {
  mp3: ['MP3 · easy sharing', 'libmp3lame', 'mp3'],
  wav: ['WAV · studio audio', 'pcm', 'wav'],
  flac: ['FLAC · lossless', 'flac', 'flac'],
  m4a: ['M4A · AAC', 'aac', 'm4a'],
  alac: ['M4A · Apple Lossless', 'alac', 'm4a'],
  aiff: ['AIFF · studio audio', 'pcm', 'aiff'],
  aac: ['AAC · raw audio', 'aac', 'aac'],
  ogg: ['OGG · Vorbis', 'libvorbis', 'ogg'],
  opus: ['Opus · small files', 'libopus', 'opus'],
  wma: ['WMA · Windows Media', 'wmav2', 'wma'],
} as const
type Format = keyof typeof formats

export default function Converter({ blob, label, close }: { blob: Blob; label: string; close: () => void }) {
  const [format, select] = useState<Format>(label.toLowerCase().endsWith('.mp3') ? 'wav' : 'mp3')
  const [quality, change] = useState('')
  const [progress, show] = useState('')
  const [warning, warn] = useState('')
  const [url, setUrl] = useState('')
  const running = useRef<Worker | null>(null)
  const [name, codec, ext] = formats[format]
  const output = downloadName(label.replace(/\.[^.]+$/, '') + ' - ' + format.toUpperCase(), 'file.' + ext)
  const choices =
    codec === 'pcm'
      ? ['24', '16', '32']
      : codec === 'alac' || codec === 'flac'
        ? []
        : codec === 'wmav2' || codec === 'libopus' || codec === 'libvorbis'
          ? ['192', '128', '96']
          : ['320', '256', '192', '128']
  const option = quality || choices[0] || ''
  useEffect(
    () => () => {
      running.current?.terminate()
      running.current = null
    },
    [],
  )
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  function clear() {
    setUrl('')
    warn('')
    show('')
  }
  async function convert() {
    clear()
    show('Loading converter…')
    try {
      const worker = new Worker(
        import.meta.env.BASE_URL + (import.meta.env.STUDIO_SITE ? '' : 'client-tools/') + 'convert-audio.js',
      )
      running.current = worker
      const encoding =
        codec === 'pcm'
          ? 'pcm_' + (option === '32' ? 'f' : 's') + option + (ext === 'wav' ? 'le' : 'be')
          : codec
      const args = ['-c:a', encoding]
      if (option && codec !== 'pcm') args.push('-b:a', option + 'k')
      if (codec === 'wmav2') args.push('-ar', '44100', '-ac', '2')
      if (codec === 'libopus') args.push('-ar', '48000')
      const input = await blob.arrayBuffer()
      if (running.current !== worker) return
      const file = await new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
        worker.onerror = () => reject(new Error())
        worker.onmessage = ({ data }) => {
          if (data.error) reject(new Error())
          else if (data.file) resolve(data.file)
          else show('Converting · ' + data.progress + '%')
        }
        worker.postMessage({ input, output: 'converted.' + ext, args }, [input])
      })
      worker.terminate()
      let result = new Blob([file], { type: 'application/octet-stream' })
      show('Finishing copy…')
      if (ext === 'wma' || ext === 'opus') warn('This format exports audio without cover art.')
      else {
        try {
          const source = await readSong(blob, label)
          if (source.cover) {
            const target = await readSong(result, output)
            result = await editSong(result, output, target, { ...target, cover: source.cover })
          }
        } catch {
          warn('Audio converted. Artwork could not be verified for this format.')
        }
      }
      if (running.current === worker) setUrl(URL.createObjectURL(result))
    } catch {
      warn('Couldn’t convert this audio. Try another format or a smaller file.')
    } finally {
      running.current?.terminate()
      running.current = null
      show('')
    }
  }
  return (
    <div className="cp-stack">
      <strong>{label}</strong>
      <label>
        Convert to
        <select
          disabled={!!progress}
          value={format}
          onChange={(e) => {
            clear()
            select(e.target.value as Format)
            change('')
          }}
        >
          {Object.entries(formats).map(([key, [title]]) => (
            <option key={key} value={key}>
              {title}
            </option>
          ))}
        </select>
      </label>
      {!!choices.length && (
        <label>
          {codec === 'pcm' ? 'Bit depth' : 'Audio quality'}
          <select
            disabled={!!progress}
            value={option}
            onChange={(e) => {
              clear()
              change(e.target.value)
            }}
          >
            {choices.map((q) => (
              <option key={q} value={q}>
                {q}
                {codec === 'pcm' ? (q === '32' ? ' bit float' : ' bit') : ' kbps'}
              </option>
            ))}
          </select>
        </label>
      )}
      <small>
        Conversion runs on your device. Your original file stays unchanged. A larger format can’t recover
        quality lost in a smaller file.
      </small>
      {progress && <p role="status">{progress}</p>}
      {warning && <p role="alert">{warning}</p>}
      {url && <strong role="status">{output}</strong>}
      <div className="cp-actions">
        {url ? (
          <a download={output} href={url} className="primary">
            <Download /> Download {format.toUpperCase()}
          </a>
        ) : (
          <button className="primary" disabled={!!progress} onClick={convert}>
            <Repeat2 />
            Convert to {name.split(' · ')[0]}
          </button>
        )}
        <button onClick={close}>{url ? 'Done' : 'Cancel'}</button>
      </div>
    </div>
  )
}
