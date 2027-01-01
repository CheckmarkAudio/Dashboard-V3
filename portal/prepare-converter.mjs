// Package the unmodified single-threaded engine for on-demand, same-origin use.
import { createRequire } from 'node:module'
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const require = createRequire(import.meta.url)
const dir = new URL('web/public/codec/', import.meta.url)
mkdirSync(dir, { recursive: true })
copyFileSync(require.resolve('@ffmpeg/core'), new URL('core.js', dir))
writeFileSync(
  new URL('core.bin', dir),
  gzipSync(readFileSync(require.resolve('@ffmpeg/core/wasm')), { level: 7 }),
)
