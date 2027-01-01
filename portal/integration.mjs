// Local only. Exercise the production Worker, Postgres functions and FFmpeg.
// Replace outbound providers in memory. Never contact a real service.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { fixture, id } from './fixture.mjs'
import worker, { sendMail } from './worker.mjs'
import { processNext } from './process.mjs'
import { chunkSize } from './dropbox.mjs'
const { call, db, staff } = await fixture()
const env = {
  WORKSPACE_URL: 'https://studio.invalid',
  AUTH_URL: 'https://clients.invalid',
  PORTAL_ORIGIN: 'http://127.0.0.1:5271',
  WORKSPACE_ORIGIN: 'http://127.0.0.1:5270',
  ENABLED: 'true',
  AUTH_LIMIT: { limit: async () => ({ success: true }) },
}
const chunks = new Map(),
  store = new Map(),
  sent = [],
  email = 'sarah@example.test'
let fail = false
globalThis.fetch = async (url, opts) => {
  const { hostname, pathname } = new URL(url)
  if (hostname === 'studio.invalid') {
    if (pathname === '/auth/v1/user')
      return opts.headers.authorization === 'Bearer test-staff'
        ? Response.json({ id: id(2) })
        : new Response('', { status: 401 })
    const { p_op, p_actor, p_session, p } = JSON.parse(opts.body)
    try {
      return Response.json(await call(p_op, p_actor, p_session, p))
    } catch (e) {
      return Response.json({ code: e.code, message: e.message }, { status: 400 })
    }
  }
  if (hostname === 'clients.invalid') {
    if (pathname === '/auth/v1/otp') return Response.json({})
    if (JSON.parse(opts.body).token !== '123456') return new Response('', { status: 400 })
    return Response.json({ user: { id: id(99), email, email_confirmed_at: '2026-01-01' } })
  }
  if (hostname === 'api.resend.com') {
    sent.push(JSON.parse(opts.body))
    return Response.json({})
  }
  if (hostname === 'api.dropboxapi.com' && pathname.endsWith('/token'))
    return Response.json({ access_token: 'mock', expires_in: 4000 })
  if (hostname !== 'content.dropboxapi.com') throw Error('Unexpected network request')
  const a = JSON.parse(opts.headers['Dropbox-API-Arg'])
  if (pathname.endsWith('/start')) {
    const session_id = crypto.randomUUID()
    chunks.set(session_id, Buffer.alloc(0))
    return Response.json({ session_id })
  }
  if (pathname.endsWith('/download')) {
    assert.match(a.path, /^rev:/)
    const bytes = store.get(a.path.slice(4))
    if (!bytes) return Response.json({}, { status: 409 })
    const range = opts.headers.Range
    if (range) {
      const [start, last] = range.slice(6).split('-')
      const end = last ? Math.min(+last, bytes.length - 1) : bytes.length - 1
      return new Response(bytes.subarray(+start, end + 1), {
        status: 206,
        headers: { 'Content-Range': 'bytes ' + start + '-' + end + '/' + bytes.length },
      })
    }
    return new Response(bytes)
  }
  const prior = chunks.get(a.cursor.session_id)
  if (prior.length !== a.cursor.offset)
    return Response.json({ error: { correct_offset: prior.length } }, { status: 409 })
  if (pathname.endsWith('/append_v2')) {
    chunks.set(a.cursor.session_id, Buffer.concat([prior, Buffer.from(opts.body)]))
    if (fail) {
      fail = false
      return new Response('', { status: 503 })
    }
    return Response.json(null)
  }
  assert.ok(pathname.endsWith('/finish'))
  const rev = crypto.randomUUID()
  store.set(rev, prior)
  return Response.json({ rev, id: 'id:' + rev, size: prior.length })
}
await staff('assign', { engineers: [id(3)] })
await staff('invite', { email })
const fixtureMode = process.argv.includes('--serve')
if (fixtureMode) {
  const backend = createServer(async (req, res) => {
    try {
      const request = new Request(env.PORTAL_ORIGIN + req.url, {
        headers: req.headers,
        method: req.method,
        ...(req.method === 'POST' ? { body: req, duplex: 'half' } : {}),
      })
      const response = await worker.fetch(request, env)
      res.writeHead(response.status, Object.fromEntries(response.headers))
      res.end(Buffer.from(await response.arrayBuffer()))
    } catch (e) {
      console.error(e)
      res.writeHead(500)
      res.end()
    }
  })
  backend.listen(5272, '127.0.0.1', () => console.log('Local sample backend ready'))
  setInterval(async () => {
    await processNext(env, async () => {})
    await sendMail(env)
  }, 1500)
} else {
  const post = (op, p = {}, session = '', body) =>
    worker.fetch(
      new Request(env.PORTAL_ORIGIN + '/v1/' + op, {
        method: 'POST',
        headers: {
          origin: session === 'staff' ? env.WORKSPACE_ORIGIN : env.PORTAL_ORIGIN,
          ...(session === 'staff' ? { authorization: 'Bearer test-staff' } : { cookie: session }),
          ...(body
            ? {
                'content-type': 'application/octet-stream',
                'content-length': body.byteLength + '',
                'x-upload': encodeURIComponent(JSON.stringify(p)),
              }
            : { 'content-type': 'application/json' }),
        },
        body: body || JSON.stringify(p),
      }),
      env,
    )
  const check = async (...args) => {
    const r = await post(...args)
    const data = await r.json()
    assert.equal(r.status, 200, JSON.stringify(data))
    return data
  }
  await sendMail(env)
  assert.equal(sent[0].to[0], email)
  assert.equal((await post('overview')).status, 401)
  assert.equal((await post('verify', { email, code: 'bad' })).status, 401)
  const code = await post('code', { email })
  const challenge = code.headers.get('set-cookie').split(';')[0]
  const verified = await post('verify', { email, code: '123456' }, challenge)
  assert.equal(verified.status, 200)
  const cookie = verified.headers.get('set-cookie').split(';')[0]
  assert.equal((await check('overview', { client: id(7) }, cookie)).client, id(6))
  assert.equal((await post('scanJob', {}, cookie)).status, 404)
  assert.ok(!(await post('invite', { email }, cookie)).ok)
  const work = id(51)
  await check('work', { title: 'New mix', id: work }, cookie)
  const file = { id: id(52), work, label: 'sample.txt', bytes: chunkSize + 2 }
  assert.equal((await post('start', { ...file, bytes: 2147483648 }, cookie)).status, 413)
  assert.deepEqual(await check('start', file, cookie), { offset: 0, finished: false })
  fail = true
  const bytes = Buffer.alloc(chunkSize, 'a')
  assert.equal((await post('chunk', { ...file, offset: 0 }, cookie, bytes)).status, 503)
  await check('chunk', { ...file, offset: 0 }, cookie, bytes)
  assert.equal((await check('start', file, cookie)).offset, chunkSize)
  await check('chunk', { ...file, offset: chunkSize }, cookie, Buffer.from('ok'))
  assert.ok((await check('finish', file, cookie)).finished)
  assert.ok((await check('finish', file, cookie)).finished)
  assert.equal(store.size, 1)
  await processNext(env, async () => {
    throw Error('quarantine')
  })
  assert.equal((await check('overview', {}, cookie)).files[0].state, 'blocked')
  // Two seconds of silence, no external recordings.
  const wav = Buffer.alloc(32044)
  wav.write('RIFF')
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(8000, 24)
  wav.writeUInt32LE(16000, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(wav.length - 44, 40)
  const mix = { id: id(53), work, client: id(6), label: 'Final 🎧.wav', bytes: wav.length }
  await check('start', mix, 'staff')
  await check('chunk', { ...mix, offset: 0 }, 'staff', wav)
  await check('finish', mix, 'staff')
  await processNext(env, async () => {})
  const read = (mode) =>
    worker.fetch(
      new Request(env.PORTAL_ORIGIN + '/v1/file?id=' + mix.id + '&mode=' + mode, {
        headers: { cookie, range: 'bytes=0-99' },
      }),
      env,
    )
  assert.ok(!(await read('preview')).ok)
  await check(
    'publish',
    { work, id: id(54), client: id(6), files: [mix.id], recipient: email, kind: 'Mix', downloads: false },
    'staff',
  )
  const preview = await read('preview')
  assert.equal(preview.status, 206)
  assert.equal((await preview.arrayBuffer()).byteLength, 100)
  assert.ok(!(await read('original')).ok)
  assert.equal((await check('overview', {}, cookie)).files.length, 2)
  await check('logout', {}, cookie)
  assert.equal((await post('overview', {}, cookie)).status, 401)
  console.log(
    'PASS OTP, notice, retry after lost chunk, quarantine, private draft, preview seek, original denial, logout',
  )
  await db.close()
}
