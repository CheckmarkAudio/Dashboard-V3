import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// The auth-link detector in src/index.html runs inline so it can record
// type=invite / type=recovery before supabase-js strips the URL hash.
// vercel.json's CSP only allows inline scripts by hash, so an edit to the
// inline script without updating the hash silently breaks setup links.
test('every inline script in index.html is allowed by the CSP hash in vercel.json', () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8')
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
  const csp = config.headers.flatMap(entry => entry.headers).find(header => header.key === 'Content-Security-Policy')?.value
  assert.ok(csp, 'CSP header is configured')
  const scriptSrc = csp.split(';').map(part => part.trim()).find(part => part.startsWith('script-src '))
  assert.ok(scriptSrc, 'script-src is configured')
  const inline = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(match => match[1])
  assert.ok(inline.length > 0, 'index.html has the inline auth-link script')
  for (const body of inline) {
    const hash = `'sha256-${createHash('sha256').update(body).digest('base64')}'`
    assert.ok(scriptSrc.includes(hash), `CSP script-src is missing ${hash}`)
  }
})
