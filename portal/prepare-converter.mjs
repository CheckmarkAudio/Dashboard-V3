// Package the unmodified single-threaded engine for on-demand, same-origin use.
import { createRequire } from 'node:module'
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const require = createRequire(import.meta.url)
const source = new URL('web/public/', import.meta.url)
const workspace = process.argv.includes('--workspace')
const target = workspace ? new URL('../public/client-tools/', import.meta.url) : source
const dir = new URL('codec/', target)
mkdirSync(dir, { recursive: true })
if (workspace) {
  for (const file of ['convert-audio.js', 'converter-license.txt', 'audio-tagging-licenses.txt']) {
    copyFileSync(new URL(file, source), new URL(file, target))
  }
}
copyFileSync(require.resolve('@ffmpeg/core'), new URL('core.js', dir))
writeFileSync(
  new URL('core.bin', dir),
  gzipSync(readFileSync(require.resolve('@ffmpeg/core/wasm')), { level: 7 }),
)
