import { isScheduled, taskCalendarDate } from './taskDates.ts'

export interface DayTask {
  id: string
  title: string
  is_completed: boolean
  is_required: boolean
  due_date: string | null
  start_date?: string | null
  project_id?: string | null
  can_complete?: boolean
  assigned_to?: string | null
}
export type WorkItem = DayTask & { key: string; personal: boolean }

export function dailyWork(shared: DayTask[], reminders: DayTask[], owner: string, today: string,
  waiting: Set<string>, order: string[], selected: string) {
  const team = shared.filter(t => (!t.assigned_to || t.assigned_to === owner) && t.can_complete &&
    !waiting.has(t.id) && !isScheduled(t, today)).map(t => ({...t, key:'team:'+t.id, personal:false}))
  const mine = reminders.map(t => ({...t,key:'private:'+t.id, personal:true}))
  const available = [...team, ...mine].filter(t => !t.is_completed)
  const position = new Map(order.map((id, index) => [id, index]))
  function rank(t: WorkItem) {
    if (selected === t.key) return 0
    if (t.due_date && t.due_date <= today) return t.is_required ? 1 : t.due_date < today ? 2 : 3
    return 4
  }
  const byOrder = (task: WorkItem) => task.personal ? Infinity : position.get(task.id) ?? Infinity
  const now = available.filter(t => rank(t) < 4).sort((a,b) => rank(a)-rank(b) ||
    (a.due_date || '').localeCompare(b.due_date || '') || byOrder(a)-byOrder(b))
  const later = available.filter(t => rank(t) === 4).sort((a,b) =>
    (a.due_date || '9999').localeCompare(b.due_date || '9999') || byOrder(a)-byOrder(b))
  // Give a person who only has undated work a starting point without inventing a deadline.
  if (!now.length) {
    const priority = later.findIndex(task => !task.due_date && task.is_required)
    const suggestion = priority < 0 ? later.findIndex(task => !task.due_date) : priority
    if (suggestion >= 0) now.push(...later.splice(suggestion, 1))
  }
  return { now, later, sharedCount: team.filter(t=>!t.is_completed).length,
    privateCount: mine.filter(t=>!t.is_completed).length }
}

export function dueReason(date: string | null, today: string) {
  if (!date) return 'No deadline'
  if (date === today) return 'Due today'
  if (date < today) {
    const days = Math.round((Date.parse(today)-Date.parse(date))/86400000)
    return 'Overdue by ' + days + (days === 1 ? ' day' : ' days')
  }
  return 'Due ' + taskCalendarDate(date).toLocaleDateString(undefined,{month:'short',day:'numeric'})
}

export function startPage(search: string, preference: 'today'|'projects') {
  const params = new URLSearchParams(search)
  params.delete('source')
  if (preference === 'today') params.set('view','today')
  return (preference === 'today' ? '/daily' : '/projects') + (params.size ? '?' + params.toString() : '')
}
