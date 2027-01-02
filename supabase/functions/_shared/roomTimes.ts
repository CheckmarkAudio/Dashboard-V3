// Half-open intervals in Albuquerque wall time. Keep Google's raw event data server-side.
export const rooms = ['Studio A', 'Studio B'] as const
export type Room = typeof rooms[number]
export type Busy = {
  start: number
  end: number
  room: Room | 'Both' | 'Unassigned'
  source: 'google' | 'workspace'
  by?: string
  mine?: boolean
  id?: string
  status?: string
  sync?: string
}
export type RoomDay = {
  date: string
  hours: { open: number; close: number } | null
  busy: Busy[]
  google: boolean
}

const local = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit',
  hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
})
export function studioTime(at = new Date()) {
  const stamp = local.format(at)
  return { date: stamp.slice(0, 10), minute: minutes(stamp.slice(11)) }
}
export function minutes(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + (Number(time.slice(6)) || 0) / 60
}
export function dayOffset(day: string, delta: number) {
  const date = new Date(day + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + delta)
  return date.toISOString().slice(0,10)
}
export function validDate(day: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && dayOffset(day,0) === day
}
export function conflicts(block: Busy, room: Room, start: number, end: number) {
  return (block.room === room || block.room === 'Both' || block.room === 'Unassigned')
    && block.start < end && start < block.end
}
export function slotOpen(day: RoomDay, room: Room, start: number, duration: number, now = studioTime()) {
  return !!day.google && !!day.hours && rooms.includes(room)
    && Number.isInteger(start) && start % 30 === 0 && [30,60,90,120,180,240].includes(duration)
    && start >= day.hours.open && start + duration <= day.hours.close
    && (day.date > now.date || (day.date === now.date && start >= now.minute))
    && !day.busy.some(b => conflicts(b, room, start, start + duration))
}

type EventTime = {date?: string; dateTime?: string}
interface ExternalEvent {
  id: string
  location?: string | null
  summary?: string
  status?: string
  transparency?: string
  start?: EventTime
  end?: EventTime
  attendees?: {self?: boolean; responseStatus?: string}[]
}
function boundary(t: EventTime | undefined, day: string) {
  const point = t?.dateTime ? studioTime(new Date(t.dateTime)) : {date:t?.date, minute:0}
  if (!point.date) throw new Error('Missing event time')
  return point.date < day ? 0 : point.date > day ? 1440 : point.minute
}
export function googleBusy(day: string, events: ExternalEvent[], existing: Map<string, Busy>): Busy[] {
  const result: Busy[] = []
  for (const e of events) {
    if (e.status === 'cancelled' || e.transparency === 'transparent' ||
        e.attendees?.some(a=>a.self && a.responseStatus === 'declined')) continue
    const start = Math.floor(boundary(e.start,day))
    const end = Math.ceil(boundary(e.end,day))
    if (end <= start) continue
    const label = [e.location,e.summary].join(' ')
    const a = /\b(?:studio|room)\s*[-:]?\s*a\b|\ba[- ]studio\b/i.test(label)
    const b = /\b(?:studio|room)\s*[-:]?\s*b\b|\bb[- ]studio\b/i.test(label)
    const room = (a && b) || /\b(?:both studios|studios? a\s*(?:and|&|\+|\/)\s*b)\b/i.test(label)
      ? 'Both' : a ? 'Studio A' : b ? 'Studio B' : 'Unassigned'
    const mirror = existing.get(day+e.id)
    // A moved Google copy still protects the new time until the linked booking is reconciled.
    if (mirror && mirror.start === start && mirror.end === end &&
      (mirror.room === room || room === 'Unassigned')) continue
    result.push({source:'google', start, end, room})
  }
  return result
}
