import type { AudioFile, Picture, TagLib } from 'taglib-wasm'
import wasmUrl from 'taglib-wasm/taglib-web.wasm?url'
import type { Asset } from './api'

const formats: Record<string, string[]> = {
  mp3: ['MP3'],
  m4a: ['MP4'],
  flac: ['FLAC'],
  wav: ['WAV'],
  wave: ['WAV'],
  aif: ['AIFF'],
  aiff: ['AIFF'],
  ogg: ['OGG', 'OPUS', 'OggFLAC'],
  aac: ['AAC'],
}
export const audioTypes = Object.keys(formats)
  .map((ext) => '.' + ext)
  .join(',')
const extension = (name: string) => name.split('.').pop()!.toLowerCase()
export const canEdit = (f: Asset) =>
  f.downloads && !f.withdrawn && f.state === 'ready' && !!formats[extension(f.label)]?.length

// Full-file saves hold multiple buffers. Limit this local tool, never the original download.
export function checkSize(size: number) {
  if (!size || size > 128 * 1024 ** 2) throw Error('Choose a non-empty audio file up to 128 MB.')
}
export const fields = {
  title: 'Song title',
  artist: 'Artist',
  album: 'Album',
  genre: 'Genre',
  date: 'Release date',
  trackNumber: 'Track number',
}
export type Key = keyof typeof fields
export type TextTags = Record<Key, string>
type Cover = Picture<Uint8Array<ArrayBuffer>>
export type Info = { values: TextTags; cover?: Cover }
const keys = Object.keys(fields) as Key[]
let engine: Promise<TagLib> | undefined
async function loadEngine() {
  const [{ TagLib }, response] = await Promise.all([import('taglib-wasm'), fetch(wasmUrl)])
  if (!response.ok) throw Error('Could not load the editor.')
  return TagLib.initialize({ wasmBinary: await response.arrayBuffer() })
}
async function open(bytes: ArrayBuffer, label: string) {
  const lib = await (engine ??= loadEngine().catch((e) => {
    engine = undefined
    throw e
  }))
  const file = await lib.open(bytes, { partial: false })
  if (
    !file.isValid() ||
    !formats[extension(label)]?.includes(file.getFormat()) ||
    !file.audioProperties()?.sampleRate
  ) {
    file.dispose()
    throw Error('This is not a valid audio file for that extension.')
  }
  return file
}
function info(file: AudioFile): Info {
  const properties = file.properties()
  const values = Object.fromEntries(keys.map((k) => [k, properties[k]?.join('; ') || ''])) as TextTags
  const pictures = file.getPictures()
  return {
    values,
    cover: pictures.find((p) => p.type === 'FrontCover') || pictures.find((p) => p.type === 'Other'),
  }
}
export async function readSong(source: Blob, label: string) {
  checkSize(source.size)
  const file = await open(await source.arrayBuffer(), label)
  try {
    return info(file)
  } finally {
    file.dispose()
  }
}
export async function editSong(source: Blob, label: string, before: Info, after: Info) {
  checkSize(source.size)
  const file = await open(await source.arrayBuffer(), label)
  let output: Uint8Array<ArrayBuffer>
  const changes = keys.filter((k) => before.values[k] !== after.values[k])
  try {
    const patch = Object.fromEntries(changes.map((k) => [k, after.values[k] ? [after.values[k]] : []]))
    if (changes.length) file.setProperties(patch, { strict: true })
    if (before.cover !== after.cover) {
      const remaining = file
        .getPictures()
        .filter(
          (p) =>
            p.type !== 'FrontCover' &&
            !(
              before.cover?.type === 'Other' &&
              p.type === 'Other' &&
              p.data.every((b, i) => b === before.cover!.data[i])
            ),
        )
      file.setPictures(after.cover ? [after.cover, ...remaining] : remaining)
    }
    if (!changes.length && before.cover === after.cover) return source
    file.save()
    output = file.getFileBuffer()
  } finally {
    file.dispose()
  }
  // Reopen the actual output. Some containers silently omit unsupported values.
  const check = await open(output.buffer, label)
  try {
    const saved = info(check)
    const expected = after.cover?.data
    const actual = saved.cover?.data
    if (
      changes.some((k) => saved.values[k] !== after.values[k]) ||
      (before.cover !== after.cover &&
        (expected?.length !== actual?.length || expected?.some((b, i) => b !== actual?.[i])))
    )
      throw Error(
        'This format could not save those details. Check the track number and artwork and try again.',
      )
  } finally {
    check.dispose()
  }
  return new Blob([output], { type: 'application/octet-stream' })
}
export function downloadName(stem: string, original: string) {
  const ext = original.slice(original.lastIndexOf('.'))
  let name = stem
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .trim()
    .replace(/[. ]+$/, '')
  if (name.toLowerCase().endsWith(ext.toLowerCase())) name = name.slice(0, -ext.length)
  return (name || 'My song') + ext
}
export async function readCover(file: File): Promise<Cover> {
  if (!file.size || file.size > 15 * 1024 ** 2) throw Error('Choose a JPG or PNG up to 15 MB.')
  const data = new Uint8Array(await file.arrayBuffer())
  const mimeType = [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => data[i] === b)
    ? 'image/png'
    : [255, 216, 255].every((b, i) => data[i] === b)
      ? 'image/jpeg'
      : ''
  if (!mimeType) throw Error('Choose a JPG or PNG image.')
  const src = URL.createObjectURL(new Blob([data], { type: mimeType }))
  try {
    const image = new Image()
    image.src = src
    await image.decode()
  } catch {
    throw Error('This image could not be opened. Try another JPG or PNG.')
  } finally {
    URL.revokeObjectURL(src)
  }
  return { data, type: 'FrontCover', mimeType, description: 'Cover' }
}
