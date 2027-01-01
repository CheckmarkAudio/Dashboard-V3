// Separate, App Folder-only Dropbox application. Never return provider tokens,
// paths, upload sessions or permanent links to a browser.
export class PortalError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
let token,
  expires = 0
export async function dropbox(env, method, arg, content, range) {
  if (!token || Date.now() > expires) {
    const res = await fetch('https://api.dropboxapi.com/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: env.BOX_REFRESH,
        client_id: env.BOX_KEY,
        client_secret: env.BOX_SECRET,
      }),
    })
    if (!res.ok) throw new PortalError(503, 'Studio storage needs reconnecting. Contact the studio.')
    const data = await res.json()
    token = data.access_token
    expires = Date.now() + (data.expires_in - 120) * 1000
  }
  const headers = { Authorization: 'Bearer ' + token }
  const binary = method !== 'get_metadata'
  if (binary)
    headers['Dropbox-API-Arg'] = JSON.stringify(arg).replace(
      /[\u007f-\uffff]/g,
      (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'),
    )
  if (range) headers.Range = range
  if (method !== 'download')
    headers['Content-Type'] = binary ? 'application/octet-stream' : 'application/json'
  const res = await fetch('https://' + (binary ? 'content' : 'api') + '.dropboxapi.com/2/files/' + method, {
    method: 'POST',
    headers,
    body: binary ? content : JSON.stringify(arg),
  })
  if (res.ok) return method === 'download' ? res : method.endsWith('append_v2') ? null : res.json()
  if (res.status === 401) expires = 0
  if (res.status === 416) throw new PortalError(416, 'Invalid range.')
  if (res.status === 409) {
    const error = await res.json()
    if (
      method.endsWith('append_v2') &&
      error.error?.correct_offset === arg.cursor.offset + content.byteLength
    )
      return null // previous response was lost
    if (method === 'download' || method === 'get_metadata')
      throw new PortalError(404, 'File unavailable. Ask the studio to restore it.')
    throw new PortalError(409, 'Transfer interrupted. Retry the same file.')
  }
  if (res.status === 507) throw new PortalError(507, 'Studio storage is full. Contact the studio.')
  throw new PortalError(503, 'Storage is temporarily unavailable. Try again.')
}
export const chunkSize = 8 * 1024 * 1024
export const clamLimit = 2047 * 1024 * 1024
export function maxFileBytes(env) {
  const max = Number(env.MAX_FILE_BYTES || clamLimit)
  if (!Number.isSafeInteger(max) || max < 1 || max > 10737418240)
    throw new PortalError(503, 'Studio upload limits need configuration.')
  return max
}
export async function transfer(env, call, action, p, request) {
  const limit = maxFileBytes(env)
  if (!Number.isSafeInteger(p.bytes) || p.bytes < 1 || p.bytes > limit)
    throw new PortalError(413, 'Select a nonempty file up to ' + Math.floor(limit / 1048576) + ' MiB.')
  const ext = /\.(wav|wave|aif|aiff|mp3|flac|m4a|ogg|aac|zip|pdf|docx|txt|png|jpg|jpeg|webp)$/i
  if (typeof p.label !== 'string' || !ext.test(p.label) || /[\x00-\x1f/\\]/.test(p.label))
    throw new PortalError(400, 'Use an audio file, ZIP, PDF, DOCX, TXT or image.')
  const file = await call('start', { ...p, filename: 'original.' + p.label.split('.').pop().toLowerCase() })
  const progress = (f) => ({ offset: Number(f.received), finished: f.state !== 'uploading' })
  if (file.state !== 'uploading') return progress(file)
  const cursor = async (old) => {
    const { session_id } = await dropbox(env, 'upload_session/start', { close: false }, new Uint8Array())
    return call('cursor', { id: p.id, cursor: session_id, old })
  }
  if (!file.cursor_id) return progress(await cursor(null))
  if (action === 'start') return progress(file)
  const pos = { session_id: file.cursor_id, offset: Number(file.received) }
  const meta = { id: p.id, cursor: file.cursor_id }
  if (action === 'chunk') {
    if (p.offset !== pos.offset) return progress(file)
    const length = Number(request.headers.get('content-length'))
    if (length !== Math.min(chunkSize, p.bytes - p.offset) || length <= 0)
      throw new PortalError(400, 'Incorrect chunk size.')
    const bytes = await request.arrayBuffer()
    if (bytes.byteLength !== length) throw new PortalError(400, 'Incomplete upload.')
    try {
      await dropbox(env, 'upload_session/append_v2', { cursor: pos, close: false }, bytes)
    } catch (e) {
      if (e.status === 409) return progress(await cursor(file.cursor_id))
      throw e
    }
    return progress(await call('advance', { ...meta, previous: p.offset, offset: p.offset + length }))
  }
  if (pos.offset !== p.bytes) return progress(file)
  let result
  try {
    result = await dropbox(
      env,
      'upload_session/finish',
      { cursor: pos, commit: { path: file.path, mode: 'add', autorename: false, strict_conflict: true } },
      new Uint8Array(),
    )
  } catch (e) {
    if (e.status !== 409) throw e
    // A crash between the provider commit and the database commit is recoverable.
    try {
      result = await dropbox(env, 'get_metadata', { path: file.path })
    } catch (err) {
      if (err.status === 404) return progress(await cursor(file.cursor_id))
      throw err
    }
  }
  if (result.size !== p.bytes || !result.rev || !result.id)
    throw new PortalError(409, 'Stored size mismatch. Contact the studio.')
  return progress(await call('finish', { ...meta, provider: result.id, rev: result.rev }))
}
