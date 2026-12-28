// Deadlines are calendar dates. Keep them distinct from timestamps, which
// should still be converted to the viewer's local time.
const isoDay = /^\d{4}-\d{2}-\d{2}$/
export function taskCalendarDate(value: string): Date {
  return new Date(isoDay.test(value) ? value + 'T12:00:00' : value)
}

const studioDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit',
})
export function taskToday(now = new Date()): string {
  return studioDay.format(now)
}

function validDay(value: string): boolean {
  if (!isoDay.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function validTaskDates(start: string, due: string): boolean {
  return (!start || validDay(start)) && (!due || validDay(due)) && (!start || !due || start <= due)
}

type DatedTask = {
  title: string
  description: string | null
  due_date: string | null
  start_date?: string | null
  legacy_window?: string
  legacy_header?: string
}

// The deployed assignment, clone and approval RPCs all carry description.
// Reserve one readable first line so a schedule survives those round trips
// without a migration. Normal task notes stay separate in the UI and exports.
const startLine = /^\[Start date: (\d{4}-\d{2}-\d{2})\](?:\r?\n|$)/
const escapeLine = '[Task notes]'
export function taskDescription(notes: string, start: string): string | null {
  const body = notes.trim()
  if (start) return '[Start date: ' + start + ']' + (body ? '\n' + body : '')
  if (startLine.test(body) || body.startsWith(escapeLine)) return escapeLine + '\n' + body
  return body || null
}

const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const windowLine = /^([^·\r\n]+) · Start (and finish )?([A-Z][a-z]{2}) (\d{1,2})(?: · Due ([A-Z][a-z]{2}) (\d{1,2}))?(?:\r?\n|$)/

// Recognize previously planned tasks only when the title, owner, first
// line and saved deadline agree. A casual "Start ..." in notes is inert.
export function readTaskDates(task: Partial<DatedTask>) {
  const description = task.description ?? null
  const body = description ?? ''
  const raw = { description, start_date: null as string | null }
  const marker = startLine.exec(body)
  if (marker && validDay(marker[1]!)) {
    return { description: body.slice(marker[0].length) || null, start_date: marker[1]! }
  }
  if (body.startsWith(escapeLine + '\n')) {
    return { ...raw, description: body.slice(escapeLine.length + 1) || null }
  }

  const due = task.due_date
  const match = windowLine.exec(body)
  if (!match || !due || !validDay(due)) return raw
  const [header, owner, sameDay, month, day, dueMonth, dueDay] = match
  const endMonth = months[Number(due.slice(5, 7)) - 1]
  const endDay = Number(due.slice(-2))
  if (sameDay ? dueMonth || month !== endMonth || Number(day) !== endDay
    : dueMonth !== endMonth || Number(dueDay) !== endDay) return raw
  const monthNumber = months.indexOf(month!) + 1
  const year = Number(due.slice(0, 4)) - Number(monthNumber > Number(due.slice(5, 7)))
  const start = [year, String(monthNumber).padStart(2, '0'), day!.padStart(2, '0')].join('-')
  const range = month + ' ' + day + (sameDay ? '' : '–' + (month === endMonth ? '' : endMonth + ' ') + endDay)
  const parts = task.title?.split(' · ')
  if (parts?.[1] !== range || parts[2] !== owner || !parts[3] || !validTaskDates(start, due)) return raw
  return { start_date: start, description: body.slice(header.length) || null, legacy_window: range, legacy_header: header.trimEnd() }
}

type EditableTask = { title: string; description: string; startDate: string; dueDate: string }
export function taskChanges(task: DatedTask, edit: EditableTask) {
  const patch: { title?: string; description?: string | null; due_date?: string | null } = {}
  let title = edit.title.trim() || task.title
  const startChanged = edit.startDate !== (task.start_date ?? '')
  const dueChanged = edit.dueDate !== (task.due_date ?? '')
  const notesChanged = edit.description.trim() !== (task.description ?? '').trim()
  if (dueChanged) patch.due_date = edit.dueDate || null
  const keepHeader = task.legacy_header && !startChanged && !dueChanged &&
    title.split(' · ').slice(1, 3).join(' · ') === task.title.split(' · ').slice(1, 3).join(' · ')
  if (keepHeader) {
    if (notesChanged) patch.description = [task.legacy_header, edit.description.trim()].filter(Boolean).join('\n')
  } else if (startChanged || notesChanged || (task.legacy_window && (dueChanged || title !== task.title))) {
    patch.description = taskDescription(edit.description, edit.startDate)
    // Once converted, the date controls are authoritative. Remove only the
    // exact old window if it would become a stale second set of dates.
    if ((startChanged || dueChanged) && task.legacy_window && title.split(' · ')[1] === task.legacy_window) {
      title = title.replace(' · ' + task.legacy_window + ' · ', ' · ')
    }
  }
  if (title !== task.title) patch.title = title
  return patch
}

export function adminTaskChanges(task: DatedTask, edit: EditableTask) {
  if (!validTaskDates(edit.startDate, edit.dueDate)) throw new Error('Check the start and due dates.')
  const { title, description, due_date } = taskChanges(task, edit)
  return {
    ...(title && { title }),
    ...(description === null ? { clearDescription: true } : description && { description }),
    ...(due_date === null ? { clearDue: true } : due_date && { due_date }),
  }
}

type Scheduled = { is_completed: boolean; start_date?: string | null }
export function isScheduled(task: Scheduled, today: string): boolean {
  return !task.is_completed && !!task.start_date && task.start_date > today
}

export function compareStarts(a: Scheduled, b: Scheduled, today: string): number {
  const key = (task: Scheduled) => isScheduled(task, today) ? task.start_date! : ''
  return key(a).localeCompare(key(b))
}
