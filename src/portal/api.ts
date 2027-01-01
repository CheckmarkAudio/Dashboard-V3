export type Person = { id: string; name: string }
export type Directory = {
  admin: boolean
  engineers: Person[]
  people: (Person & { requests: number; incoming: number; alerts: number })[]
}
export type Session = {
  id: string
  day: string
  starts: string
  ends: string
  service: string
  engineer: string
  status: string
  room: string
}
export type RequestRow = {
  id: string
  day: string
  starts: string
  service: string
  minutes: number
  engineer: string
  status: string
  message?: string
  kind: string
  booking?: string
}
export type Work = { id: string; title: string; workspace?: string }
export type Asset = {
  id: string
  work: string
  label: string
  created: string
  bytes: number
  state: string
  incoming: boolean
  preview: boolean
  downloads: boolean
  seen: boolean
  kind?: string
  version?: number
  delivery?: string
  withdrawn: boolean
  message?: string
}
export type Profile = {
  viewerId?: string | null
  balanceMinutes?: number
  credits?: {
    id: string
    minutes: number
    reason: string
    created: string
    paidCents?: number | null
    author?: string
  }[]
  maxBytes: number
  client: string
  name: string
  engineers: Person[]
  sessions: Session[]
  requests: RequestRow[]
  works: Work[]
  files: Asset[]
}
export type StaffProfile = Profile & {
  access: string
  email: string
  phone: string
  notes: { id: string; author: string; body: string; created: string }[]
  events: { id: string; label: string; created: string }[]
  mailErrors: number
}
export type Payload = Record<string, unknown>
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
export function gateway(base = '', token?: () => Promise<string>, client?: string) {
  async function post<T = unknown>(
    op: string,
    data: Payload = {},
    body?: Blob,
    signal?: AbortSignal,
  ): Promise<T> {
    const input = JSON.stringify({ ...data, client })
    const headers = new Headers({ 'Content-Type': body ? 'application/octet-stream' : 'application/json' })
    if (body) headers.set('X-Upload', encodeURIComponent(input))
    if (token) headers.set('Authorization', 'Bearer ' + (await token()))
    const response = await fetch(base + '/v1/' + op, {
      method: 'POST',
      headers,
      credentials: token ? 'omit' : 'same-origin',
      body: body ?? input,
      signal,
    })
    const result = await response.json().catch(() => null)
    if (!response.ok || result === null)
      throw new ApiError(response.status, result?.error || 'Service unavailable. Try again.')
    return result
  }
  async function url(id: string, mode: string) {
    const query = new URLSearchParams({ id, mode })
    if (token) query.set('ticket', (await post<{ ticket: string }>('ticket', { id })).ticket)
    return base + '/v1/file?' + query
  }
  return { post, url, staff: !!token }
}
export type Api = ReturnType<typeof gateway> & { demo?: true }
export function problem(e: unknown) {
  return e instanceof Error ? e.message : 'Please try again.'
}
export function today() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Denver',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  return ['year', 'month', 'day'].map((k) => parts.find((p) => p.type === k)?.value).join('-')
}
export const prettyDay = (day: string) =>
  new Date(day + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
export function when(day: string, time: string) {
  const hh = Number(time.slice(0, 2))
  const formatted = (hh % 12 || 12) + time.slice(2, 5) + (hh < 12 ? ' am' : ' pm') + ' MT'
  const zone = 'America/Denver'
  if (Intl.DateTimeFormat().resolvedOptions().timeZone === zone) return formatted
  const noon = new Date(day + 'T18:00:00Z')
  const localHour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', timeZone: zone }).format(noon))
  const instant = new Date(Date.parse(day + 'T' + time.slice(0, 5) + ':00Z') + (18 - localHour) * 3600000)
  return (
    formatted +
    ' · ' +
    instant.toLocaleString(undefined, {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    })
  )
}
export function upcoming(s: Session) {
  const day = today()
  const now = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Denver',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date())
  return s.status !== 'cancelled' && (s.day > day || (s.day === day && s.starts > now))
}
