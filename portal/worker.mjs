import { PortalError, dropbox, transfer, maxFileBytes } from './dropbox.mjs'
const verbs = new Set([
  'directory',
  'overview',
  'invite',
  'assign',
  'revoke',
  'work',
  'link',
  'slots',
  'request',
  'propose',
  'accept',
  'withdraw',
  'decide',
  'note',
  'credit',
  'seen',
  'rescan',
  'publish',
  'withdrawDelivery',
  'retryMail',
])
const json = (value, headers) => Response.json(value, { headers })
const random = () => crypto.randomUUID() + crypto.randomUUID()
async function digest(value) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('')
}
function reject(status, message) {
  throw new PortalError(status, message)
}
export async function rpc(env, op, actor, session, p = {}) {
  const res = await fetch(env.WORKSPACE_URL + '/rest/v1/rpc/portal_api', {
    method: 'POST',
    headers: {
      apikey: env.WORKSPACE_KEY,
      Authorization: 'Bearer ' + env.WORKSPACE_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_op: op, p_actor: actor, p_session: session, p }),
  })
  if (!res.ok) {
    const { message, code } = await res.json().catch(() => ({}))
    if (code === 'P0001') reject(409, message)
    if (code === '23505') reject(409, 'Already exists. Refresh before trying again.')
    if (code === 'P0002') reject(actor ? 403 : 401, actor ? 'Access denied.' : 'Please sign in again.')
    console.error('portal api', op, res.status, code)
    reject(400, 'Could not complete this action. Check the information and retry.')
  }
  return res.json()
}
async function staffId(env, authorization) {
  const res = await fetch(env.WORKSPACE_URL + '/auth/v1/user', {
    headers: { apikey: env.WORKSPACE_ANON, authorization },
  })
  if (!res.ok) reject(401, 'Please sign in to Workspace again.')
  const user = await res.json()
  if (!user.id) reject(401, 'Sign in required.')
  return user.id
}
const cookie = (key, days) => ({
  'Set-Cookie':
    '__Host-checkmark=' + key + '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + days * 86400,
})
const challenge = (nonce) => ({
  'Set-Cookie': '__Host-code=' + nonce + '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=600',
})
async function signIn(env, op, p, request) {
  const email = String(p.email || '')
    .trim()
    .toLowerCase()
  if (!env.AUTH_URL || env.WORKSPACE_URL === env.AUTH_URL) reject(503, 'Client sign-in is unavailable.')
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
  if (!(await env.AUTH_LIMIT.limit({ key: ip })).success)
    reject(429, 'Too many attempts. Wait a minute and retry.')
  const nonce = random()
  const submitted = request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-code=([a-f0-9-]+)/)?.[1]
  if (op === 'code') {
    const allowed = await rpc(env, 'eligible', null, await digest(nonce), { email })
    if (!allowed) return json({}, challenge(nonce))
  } else if (!submitted) reject(401, 'Request a new code on this device.')
  const res = await fetch(env.AUTH_URL + '/auth/v1/' + (op === 'code' ? 'otp' : 'verify'), {
    method: 'POST',
    headers: { apikey: env.AUTH_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(
      op === 'code' ? { email, create_user: true } : { email, type: 'email', token: String(p.code || '') },
    ),
  })
  if (op === 'code') {
    if (!res.ok) console.error('OTP not delivered', res.status)
    return json({}, challenge(nonce))
  }
  if (!res.ok) reject(401, 'Check the code or request a fresh one.')
  const { user } = await res.json()
  if (!user?.email_confirmed_at || user.email.toLowerCase() !== email)
    reject(401, 'Please verify this email.')
  const key = random()
  if (
    !(await rpc(env, 'login', null, await digest(key), {
      principal: user.id,
      email,
      challenge: await digest(submitted),
    }))
  )
    reject(401, 'Invitation expired.')
  return json({}, cookie(key, 14))
}
async function handle(request, env, url) {
  const op = url.pathname.slice('/v1/'.length)
  const origin = request.headers.get('Origin')
  const bearer = request.headers.get('Authorization')
  const stream = op === 'file' && request.method === 'GET'
  if (
    !stream &&
    (request.method !== 'POST' || origin !== (bearer ? env.WORKSPACE_ORIGIN : env.PORTAL_ORIGIN))
  )
    reject(403, 'Invalid origin.')
  if (
    !stream &&
    op !== 'chunk' &&
    (Number(request.headers.get('content-length')) > 131072 ||
      !request.headers.get('content-type')?.startsWith('application/json'))
  )
    reject(400, 'Invalid request.')
  const p = stream
    ? Object.fromEntries(url.searchParams)
    : op === 'chunk'
      ? JSON.parse(decodeURIComponent(request.headers.get('X-Upload')))
      : await request.json()
  if (op === 'verify' || op === 'code') return signIn(env, op, p, request)
  const actor = bearer ? await staffId(env, bearer) : null
  const secret = request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-checkmark=([a-f0-9-]+)/)?.[1]
  const session = secret ? await digest(secret) : null
  const call = (name, data) => rpc(env, name, actor, session, { ...data, client: p.client })
  if (op === 'logout') {
    await call(op, {})
    return json({}, cookie('', 0))
  }
  if (stream) {
    const preview = p.mode === 'preview'
    const file = p.ticket
      ? await rpc(env, 'redeem', null, await digest(p.ticket), { id: p.id, mode: p.mode })
      : await call('read', { id: p.id, mode: p.mode })
    const range = request.headers.get('Range')
    if (range && !/^bytes=\d*-\d*$/.test(range)) reject(416, 'Invalid range.')
    let res
    try {
      res = await dropbox(env, 'download', { path: 'rev:' + file.rev }, undefined, range)
    } catch (err) {
      if (err.status === 404) {
        const data = { id: p.id, mode: p.mode }
        if (p.ticket) await rpc(env, 'missingTicket', null, await digest(p.ticket), data)
        else await call('missing', data)
      }
      throw err
    }
    const headers = new Headers({
      'Content-Type': preview ? 'audio/mpeg' : 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      'Content-Disposition': preview
        ? 'inline'
        : "attachment; filename*=UTF-8''" + encodeURIComponent(file.label).replace(/'/g, '%27'),
    })
    for (const h of ['content-length', 'content-range', 'etag'])
      if (res.headers.has(h)) headers.set(h, res.headers.get(h))
    return new Response(res.body, { status: res.status, headers })
  }
  if (!actor && !session) reject(401, 'Sign in required.')
  if (op === 'ticket' && actor) {
    const ticket = random()
    await call(op, { id: p.id, digest: await digest(ticket) })
    return json({ ticket })
  }
  if (['start', 'chunk', 'finish'].includes(op)) return json(await transfer(env, call, op, p, request))
  if (!verbs.has(op)) reject(404, 'Unknown operation.')
  const result = await call(op, p)
  if (op === 'overview') result.maxBytes = maxFileBytes(env)
  return json(result)
}
export async function sendMail(env) {
  for (let i = 0; i < 15; i++) {
    const job = await rpc(env, 'mailJob', null, null)
    if (!job) return
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + env.MAIL_KEY,
        'Idempotency-Key': job.id,
      },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [job.address],
        subject: 'Checkmark Audio • ' + job.subject,
        text:
          job.subject +
          '\n\nOpen your private music library and sessions at ' +
          env.PORTAL_ORIGIN +
          '\n\nUse this email address to sign in. New invitations expire in seven days.\n\nCheckmark Audio',
      }),
    })
    if (res.ok) await rpc(env, 'mailed', null, null, { id: job.id })
    else console.error('Portal mail failed', res.status)
  }
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    if (url.origin !== env.PORTAL_ORIGIN || env.ENABLED !== 'true')
      return new Response('Unavailable', { status: 503 })
    if (!url.pathname.startsWith('/v1/')) {
      const asset = await env.ASSETS.fetch(req)
      const result = new Response(asset.body, asset)
      result.headers.set(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' blob: data:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'",
      )
      result.headers.set('Referrer-Policy', 'no-referrer')
      result.headers.set('X-Content-Type-Options', 'nosniff')
      return result
    }
    let response
    try {
      response = req.method === 'OPTIONS' ? new Response(null, { status: 204 }) : await handle(req, env, url)
    } catch (e) {
      const status = e instanceof PortalError ? e.status : 500
      if (status >= 500) console.error('Portal failed', url.pathname, status)
      response = Response.json(
        { error: status === 500 ? 'Service unavailable. Please try again.' : e.message },
        { status },
      )
    }
    const h = response.headers
    h.set('Cache-Control', 'private, no-store')
    h.set('X-Content-Type-Options', 'nosniff')
    h.set('Referrer-Policy', 'no-referrer')
    h.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
    if (req.headers.get('Origin') === env.WORKSPACE_ORIGIN) {
      h.set('Access-Control-Allow-Origin', env.WORKSPACE_ORIGIN)
      h.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
      h.set('Access-Control-Allow-Headers', 'authorization,content-type,x-upload')
      h.set('Vary', 'Origin')
    }
    return response
  },
  async scheduled(_, env, ctx) {
    if (env.ENABLED === 'true') ctx.waitUntil(sendMail(env))
  },
}
