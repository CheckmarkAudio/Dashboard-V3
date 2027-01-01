// These two views share only this browser's sample records. There is no API route.
import { ApiError, today, type Payload, type StaffProfile, type RequestRow, type Asset } from './api.ts'
const members = [
  { id: 'gavin', name: 'Gavin' },
  { id: 'alex', name: 'Alex' },
]
// PLACEHOLDER-DATA. Only the in-memory walkthrough passes these call-specific fields.
type DemoInput = RequestRow & {
  engineers: string[]
  decision: string
  paidCents?: number
  reason: string
  title: string
  body: string
  work: string
  label: string
  files: string[]
  bytes: number
  offset: number
  downloads: boolean
}

const uid = () => crypto.randomUUID()
const now = () => new Date().toISOString()
const nextDay = (offset: number) =>
  new Date(Date.parse(today() + 'T12:00Z') + offset * 86400000).toISOString().slice(0, 10)
const hm = (m: number) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')
const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
function initial(): StaffProfile[] {
  return ['Sarah Rivers', 'Jordan Lee'].map((name, n) => {
    const client = n ? 'jordan' : 'sarah'
    const work = client + '00'
    const clip = {
      id: client + '-check',
      work,
      label: 'Stereo check.mp3',
      created: now(),
      bytes: 173914,
      state: 'ready',
      incoming: false,
      preview: true,
      downloads: true,
      seen: true,
      withdrawn: false,
    }
    return {
      name,
      client,
      email: client + '@example.test',
      phone: '',
      access: 'Active',
      maxBytes: 128 * 1024 * 1024,
      engineers: [members[n]!],
      mailErrors: 0,
      works: [
        { id: work, title: n ? 'Slow Motion' : 'Midnight Drive' },
        { id: client + '01', title: n ? 'Studio references' : 'Golden Hour' },
      ],
      sessions: [
        {
          id: client + '-session',
          day: nextDay(n + 4),
          starts: '15:00',
          ends: '17:00',
          service: 'Recording',
          engineer: members[n]!.name,
          room: n ? 'Studio B' : 'Studio A',
          status: 'Confirmed',
        },
      ],
      requests: n
        ? [
            {
              id: 'jordan-req',
              day: nextDay(2),
              starts: '12:00',
              engineer: 'alex',
              service: 'Mixing',
              kind: 'book',
              minutes: 90,
              status: 'requested',
              message: 'Can we work on the vocal balance?',
            },
          ]
        : [],
      files: [
        {
          ...clip,
          kind: 'Mix',
          delivery: client + '-mix',
          version: 1,
          message: 'Here’s a stereo check. Play it on headphones to hear each side.',
        },
        {
          ...clip,
          id: client + '-check2',
          work: client + '01',
          incoming: true,
          seen: false,
          label: 'Headphone test.mp3',
        },
        { ...clip, id: client + '-draft', label: 'Stereo check v2.mp3', downloads: false },
      ],
      notes: [],
      events: [{ id: uid(), label: 'Shared the first mix', created: now() }],
    }
  })
}
export function createStudioDemo(demoAudio: string) {
  const state = initial()
  const files = new Map<string, Blob>()
  const parts = new Map<string, Blob>()
  const sources = new Map<string, string>()
  const ext: Record<string, string> = {
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    m4a: 'audio/mp4',
    flac: 'audio/flac',
    ogg: 'audio/ogg',
    aac: 'audio/aac',
    webm: 'audio/webm',
  }
  function available(list: StaffProfile[], p: RequestRow) {
    const slots = []
    const time = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Denver',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date())
    const name = members.find((m) => m.id === p.engineer)?.name
    for (let m = 540; m + p.minutes <= 1320; m += 30) {
      if (p.day < today() || (p.day === today() && hm(m) <= time)) continue
      const busy = list
        .flatMap((c) => c.sessions)
        .filter(
          (s) =>
            s.day === p.day &&
            s.id !== p.booking &&
            s.status !== 'cancelled' &&
            m < min(s.ends) &&
            m + p.minutes > min(s.starts),
        )
      if (!busy.some((s) => s.engineer === name) && busy.length < 2) slots.push(hm(m))
    }
    return slots
  }
  function gateway(view: 'client' | 'studio', client = 'sarah') {
    const staff = view === 'studio'
    const resolveProfile = (list: StaffProfile[]) => {
      const c = list.find((c) => c.client === client)
      if (!c) throw new ApiError(404, 'Choose a sample client from the directory.')
      if (!staff && c.access === 'Off') throw new ApiError(401, 'Access off')
      return c
    }
    const visible = (f: Asset) => staff || f.incoming || (f.delivery && !f.withdrawn)
    async function url(id: string, mode: string) {
      const f = resolveProfile(state).files.find((f) => f.id === id && visible(f))
      if (!f || (!staff && mode === 'original' && !f.downloads)) throw Error('This file is unavailable.')
      if (sources.has(id)) return sources.get(id)!
      const data = files.get(id)
      if (!data) return demoAudio
      const src = URL.createObjectURL(data)
      sources.set(id, src)
      return src
    }
    async function post<T = unknown>(
      op: string,
      p: Payload = {},
      body?: Blob,
      signal?: AbortSignal,
    ): Promise<T> {
      if (signal?.aborted) throw new Error('Paused')
      const rows = state
      const list = structuredClone(rows)
      const d = { ...p } as DemoInput
      if (op === 'directory')
        return {
          admin: true,
          engineers: members,
          people: list.map((c) => ({
            id: c.client,
            name: c.name,
            requests: c.requests.length,
            incoming: c.files.filter((f) => f.incoming && !f.seen).length,
            alerts: 0,
          })),
        } as T
      if (
        !staff &&
        !['overview', 'request', 'accept', 'withdraw', 'slots', 'start', 'chunk', 'finish', 'work'].includes(
          op,
        )
      )
        throw new Error('Only studio staff can do that.')
      const c = resolveProfile(list)
      const actor = c.engineers.find((m) => m.id === c.requests[0]?.engineer) ?? c.engineers[0]
      if (op === 'overview') {
        const balanceMinutes = (c.credits || []).reduce((s, x) => s + x.minutes, 0)
        if (staff) return { ...c, balanceMinutes, viewerId: actor?.id } as T
        const { client, name, sessions, requests, works, engineers, maxBytes } = c
        const credits = c.credits?.map(({ id, minutes, reason, created }) => ({
          id,
          minutes,
          reason,
          created,
        }))
        return {
          client,
          name,
          sessions,
          requests,
          works,
          engineers,
          maxBytes,
          credits,
          balanceMinutes,
          files: c.files.filter(visible),
        } as T
      }
      if (op === 'slots') return available(list, d) as T

      let result: unknown = {}
      const request = c.requests.find((r) => r.id === d.id)
      if (['decide', 'propose'].includes(op) && (!staff || !request || request.engineer !== actor?.id))
        throw new Error('Only the assigned engineer can respond.')
      if (['accept', 'withdraw'].includes(op) && staff) throw new Error('Only clients can reply to an offer.')
      const remove = () => {
        c.requests = c.requests.filter((r) => r.id !== d.id)
      }
      let event = ''
      const ensureSlot = (r: RequestRow) => {
        if (!available(list, r).includes(r.starts))
          throw new ApiError(409, 'That time is taken. Try another opening.')
      }
      switch (op) {
        case 'work':
          c.works.unshift({ id: d.id, title: d.title.trim() })
          event = 'Created ' + d.title
          break
        case 'credit': {
          c.credits ??= []
          if (c.credits.some((x) => x.id === d.id)) return {} as T
          if (
            !Number.isInteger(d.minutes) ||
            !d.minutes ||
            c.credits.reduce((s, x) => s + x.minutes, 0) + d.minutes < 0
          )
            throw new Error('Check the amount of time.')
          c.credits.unshift({
            id: d.id,
            minutes: d.minutes,
            reason: d.reason,
            paidCents: d.paidCents,
            author: actor?.name || 'Studio',
            created: now(),
          })
          event = d.minutes > 0 ? 'Issued prepaid time' : 'Applied prepaid time'
          break
        }
        case 'note':
          c.notes.unshift({ id: uid(), body: d.body, author: actor?.id || 'gavin', created: now() })
          event = 'Saved a staff note'
          break
        case 'assign':
          if (c.requests.some((r) => !d.engineers.includes(r.engineer)))
            throw new Error('Respond to pending requests before removing the engineer.')
          c.engineers = members.filter((m) => d.engineers.includes(m.id))
          event = 'Updated assignments'
          break
        case 'invite':
          c.access = 'Active'
          event = 'Simulated client invitation'
          break
        case 'revoke':
          c.access = 'Off'
          event = 'Turned off sample access'
          break
        case 'request': {
          const from = c.sessions.find((s) => s.id === d.booking)
          if (d.kind !== 'cancel') ensureSlot(d)
          if (d.kind === 'cancel' && from)
            Object.assign(d, {
              day: from.day,
              service: from.service,
              engineer: members.find((m) => m.name === from.engineer)?.id,
              minutes: min(from.ends) - min(from.starts),
              starts: from.starts,
            })
          if (!c.engineers.some((m) => m.id === d.engineer)) throw new Error('Choose an assigned engineer.')
          c.requests.unshift({ ...d, status: 'requested' })
          event = 'Requested ' + d.service + ' · ' + d.day
          break
        }
        case 'propose':
          if (d.engineer !== request?.engineer || request?.kind === 'cancel')
            throw new Error('Choose a different time.')
          ensureSlot(d)
          if (request)
            Object.assign(request, {
              day: d.day,
              engineer: d.engineer,
              starts: d.starts,
              minutes: d.minutes,
              status: 'proposed',
            })
          event = 'Proposed a new time'
          break
        case 'withdraw':
          remove()
          event = 'Withdrew request'
          break
        case 'accept': {
          if (!request || request.status !== 'proposed') throw new Error('No new time to request.')
          ensureSlot(request)
          request.status = 'requested'
          event = 'Requested suggested time for engineer approval'
          break
        }
        case 'decide': {
          if (!request) throw new Error('Request is closed.')
          if (d.decision === 'decline') {
            remove()
            event = 'Declined request'
            break
          }
          if (request.status !== 'requested' || d.decision !== 'confirm')
            throw new Error('Wait for the client to request the new time.')
          const r = request
          const booked = c.sessions.find((s) => s.id === r.booking)
          if (r.kind === 'cancel' && booked) {
            booked.status = 'cancelled'
            event = 'Cancelled session'
          } else {
            ensureSlot(r)
            const ends = hm(min(r.starts) + r.minutes)
            const room = list
              .flatMap((l) => l.sessions)
              .some(
                (s) =>
                  s.day === r.day &&
                  s.id !== r.booking &&
                  s.status !== 'cancelled' &&
                  s.room === 'Studio A' &&
                  s.starts < ends &&
                  s.ends > r.starts,
              )
              ? 'Studio B'
              : 'Studio A'
            const record = {
              id: r.booking || uid(),
              day: r.day,
              starts: r.starts,
              ends,
              room,
              service: r.service,
              engineer: members.find((m) => m.id === r.engineer)?.name || 'Studio',
              status: 'Confirmed',
            }
            if (booked) Object.assign(booked, record)
            else c.sessions.push(record)
            c.sessions.sort((a, b) => (a.day + a.starts).localeCompare(b.day + b.starts))
            event = 'Confirmed ' + r.service + ' · ' + r.day
          }
          remove()
          break
        }
        case 'start':
          return { offset: parts.get(d.id)?.size || 0, finished: c.files.some((f) => f.id === d.id) } as T
        case 'chunk': {
          const before = parts.get(d.id) || new Blob()
          if (!body || before.size !== d.offset) throw new ApiError(400, 'Reselect this file to continue.')
          const next = new Blob([before, body])
          parts.set(d.id, next)
          return { offset: next.size, finished: false } as T
        }
        case 'finish': {
          const blob = parts.get(d.id)
          if (!blob || blob.size !== d.bytes) throw new ApiError(400, 'Select this file again to resume.')
          const mime = ext[d.label.split('.').pop()!.toLowerCase()]
          files.set(d.id, new Blob([blob], { type: mime || 'application/octet-stream' }))
          c.files.unshift({
            id: d.id,
            label: d.label,
            work: d.work,
            bytes: blob.size,
            state: 'ready',
            downloads: !staff,
            preview: !!mime,
            incoming: !staff,
            withdrawn: false,
            seen: false,
            created: now(),
          })
          result = { finished: true, offset: blob.size }
          event = staff ? 'Added a private draft' : 'Sent a file to the studio'
          break
        }
        case 'publish': {
          const version =
            Math.max(
              0,
              ...c.files.filter((f) => f.work === d.work && f.kind === d.kind).map((f) => f.version || 0),
            ) + 1
          const files = c.files.filter((f) => d.files.includes(f.id))
          files.forEach((f) =>
            Object.assign(f, {
              version,
              delivery: d.id,
              kind: d.kind,
              message: d.message,
              downloads: d.downloads,
              created: now(),
            }),
          )
          c.files = [...files, ...c.files.filter((f) => !d.files.includes(f.id))]
          event = 'Shared ' + d.kind + ' · Version ' + version
          break
        }
        case 'seen':
          c.files.filter((f) => f.id === d.id).forEach((f) => (f.seen = true))
          event = 'Marked file received'
          break
        case 'withdrawDelivery':
          c.files.filter((f) => f.delivery === d.id).forEach((f) => (f.withdrawn = true))
          event = 'Withdrew delivery'
          break
        default:
          throw new Error('This feature needs a connected studio account.')
      }
      if (event) c.events.unshift({ id: uid(), label: event, created: now() })

      if (op === 'finish') parts.delete(d.id)
      rows.splice(0, rows.length, ...list)
      return result as T
    }
    return { post, url, staff, demo: true as const }
  }

  return {
    staff: (id?: string) => gateway('studio', id),
    artist: (id: string) => gateway('client', id),
    dispose() {
      for (const url of sources.values()) URL.revokeObjectURL(url)
      sources.clear()
    },
  }
}
