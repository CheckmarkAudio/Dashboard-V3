// Run on a private worker with temporary disk, up-to-date ClamAV and FFmpeg.
// Never serve originals or their previews until validation has completed.
import { createWriteStream } from 'node:fs'
import { mkdtemp, rm, stat, open } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { pathToFileURL } from 'node:url'
import { dropbox, chunkSize, clamLimit } from './dropbox.mjs'
import { rpc } from './worker.mjs'
const run = promisify(execFile)
const options = { timeout: 1800000, env: { PATH: process.env.PATH, LANG: 'C' } }
export async function scan(path) {
  if ((await stat(path)).size > clamLimit) {
    const scanner = process.env.LARGE_FILE_SCANNER
    if (!scanner?.startsWith('/')) throw Error('Large-file scanner unavailable')
    const result = await run(scanner, [path], options)
    if (result.stdout.trim() !== 'CLEAN') throw Error('Inspection incomplete')
    return
  }
  const { stdout } = await run(
    'clamscan',
    [
      '--alert-exceeds-max=yes',
      '--alert-encrypted=yes',
      '--max-filesize=2047M',
      '--max-scansize=4000M',
      path,
    ],
    options,
  )
  if (!stdout.includes(path + ': OK') || !stdout.includes('Scanned files: 1'))
    throw Error('Inspection incomplete')
}
export async function render(path, out, ext) {
  if (['mp3', 'wav', 'wave', 'flac', 'm4a', 'aiff', 'aif', 'aac', 'ogg'].includes(ext)) {
    await run(
      'ffmpeg',
      [
        '-nostdin',
        '-v',
        'error',
        '-xerror',
        '-protocol_whitelist',
        'file',
        '-format_whitelist',
        'mp3,wav,flac,mov,aiff,aac,ogg',
        '-i',
        path,
        '-map',
        '0:a:0',
        '-map_metadata',
        '-1',
        '-vn',
        '-ar',
        '44100',
        '-ac',
        '2',
        '-b:a',
        '128k',
        '-codec:a',
        'libmp3lame',
        out,
      ],
      options,
    )
    if ((await stat(out)).size <= 512) throw Error('Empty preview')
    return true
  }
  const { stdout } = await run('file', ['--brief', '--mime-type', path], options)
  const allowed = {
    pdf: ['application/pdf'],
    png: ['image/png'],
    jpg: ['image/jpeg'],
    jpeg: ['image/jpeg'],
    webp: ['image/webp'],
    txt: ['text/plain'],
    zip: ['application/zip'],
    docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  }
  if (!allowed[ext]?.includes(stdout.trim())) throw Error('Unexpected format')
  return false
}
async function preview(env, path, job) {
  const { session_id } = await dropbox(env, 'upload_session/start', { close: false }, new Uint8Array())
  const cursor = { session_id, offset: 0 }
  const source = await open(path)
  try {
    for (;;) {
      const buffer = Buffer.alloc(chunkSize)
      const { bytesRead } = await source.read(buffer)
      if (!bytesRead) break
      await dropbox(env, 'upload_session/append_v2', { cursor, close: false }, buffer.subarray(0, bytesRead))
      cursor.offset += bytesRead
    }
  } finally {
    await source.close()
  }
  const result = await dropbox(
    env,
    'upload_session/finish',
    {
      cursor,
      commit: {
        path: '/Previews/' + job.id + '/' + job.lease + '.mp3',
        mode: 'add',
        autorename: false,
      },
    },
    new Uint8Array(),
  )
  if (!result.rev || result.size !== cursor.offset) throw Error('Bad preview')
  return result.rev
}
export async function processNext(env, inspect = scan) {
  const job = await rpc(env, 'scanJob', null, null)
  if (!job) return false
  const dir = await mkdtemp(join(tmpdir(), 'checkmark-'))
  const input = join(dir, 'original'),
    out = join(dir, 'preview.mp3')
  const result = { id: job.id, lease: job.lease, result: 'blocked' }
  try {
    const download = await dropbox(env, 'download', { path: 'rev:' + job.revision })
    await pipeline(download.body, createWriteStream(input, { mode: 0o600 }))
    if ((await stat(input)).size !== job.bytes) throw Error('Size mismatch')
    await inspect(input)
    if (await render(input, out, job.label.split('.').pop().toLowerCase()))
      result.preview = await preview(env, out, job)
    result.result = 'ready'
  } catch {
    console.error('File quarantined', job.id)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
  await rpc(env, 'scanned', null, null, result)
  return true
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href &&
  process.env.ENABLED === 'true'
) {
  while (await processNext(process.env)) {}
}
