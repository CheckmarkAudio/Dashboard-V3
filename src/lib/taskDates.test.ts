import assert from 'node:assert/strict'
import test from 'node:test'
import {
  adminTaskChanges, compareStarts, isScheduled, readTaskDates, taskCalendarDate, taskChanges,
  taskDescription, taskToday, validTaskDates,
} from './taskDates.ts'

const early = {
  title: 'Series · Dec 29–31 · Sam · Review',
  description: 'Sam · Start Dec 29 · Due Dec 31\nReview the draft.',
  due_date: '2026-12-31',
}
const edit = {
  title: early.title, startDate: '2026-12-29', dueDate: '2026-12-31', description: 'Review the draft.',
}

test('deadline day remains local and event timestamps retain their time', () => {
  for (const iso of ['2026-12-28', '2027-01-01', '2027-03-14', '2027-11-07', '2028-02-29']) {
    const d = taskCalendarDate(iso)
    assert.deepEqual([d.getFullYear(), d.getMonth() + 1, d.getDate()], iso.split('-').map(Number))
  }
  const instant = '2027-05-10T03:30:00.000Z'
  assert.equal(taskCalendarDate(instant).toISOString(), instant)
})

test('switches at Mountain midnight in winter, summer, and across DST changes', () => {
  for (const midnight of ['2027-01-01T07:00Z', '2027-05-01T06:00Z', '2027-03-15T06:00Z', '2027-11-08T07:00Z']) {
    const start_date = midnight.slice(0, 10)
    const task = { start_date, is_completed: false }
    const now = new Date(midnight)
    const before = taskToday(new Date(now.valueOf() - 1))
    assert.equal(isScheduled(task, before), true)
    assert.equal(taskToday(now), start_date)
    assert.equal(isScheduled(task, taskToday(now)), false)
    assert.equal(isScheduled({ ...task, is_completed: true }, before), false)
    assert.equal(isScheduled({ is_completed: false }, before), false)
  }
})

test('active work precedes upcoming work, then nearest starts first', () => {
  const data = ['2027-05-21', '2027-01-02', null].map(start_date => ({ start_date, is_completed: false }))
  assert.deepEqual(data.sort((a,b) => compareStarts(a,b,'2026-12-26')).map(t => t.start_date), [null,'2027-01-02','2027-05-21'])
})

test('same-day and optional dates are valid, reversed and impossible dates are rejected', () => {
  for (const pair of [['',''], ['2027-01-05',''], ['','2027-01-05'], ['2027-01-05','2027-01-05']]) {
    assert.ok(validTaskDates(pair[0], pair[1]))
  }
  assert.equal(validTaskDates('2027-01-06','2027-01-05'), false)
  assert.equal(validTaskDates('2027-02-29',''), false)
  assert.throws(() => adminTaskChanges(early, { ...edit, dueDate: '2026-12-28' }))
})

test('round trips start-only, notes, special first lines and a cleared start', () => {
  for (const start of ['2027-02-14','']) {
    for (const notes of ['','First\nSecond', '[Start date: 2027-05-05]\nAn example', '[Task notes]\nLiteral']) {
      const parsed = readTaskDates({ description: taskDescription(notes, start) })
      assert.equal(parsed.start_date, start || null)
      assert.equal(parsed.description, notes || null)
    }
  }
})

test('long task edits keep the full title, multiline notes and schedule', () => {
  const title = 'Record the set 🎧 '.repeat(15).trim()
  const description = 'Line one: café 演出 🎧\n\nSecond line.\n'.repeat(1200).trim()
  const task = { ...early, ...readTaskDates(early) }
  const patch = taskChanges(task, { ...edit, title, description })
  const updated = { ...task, ...patch }
  assert.equal(updated.title, title)
  assert.equal(updated.due_date, edit.dueDate)
  assert.deepEqual(readTaskDates(updated), { description, start_date: edit.startDate })
})

test('prior structured multi-day, same-day and year-crossing plans require matching deadlines', () => {
  const result = readTaskDates(early)
  assert.equal(result.start_date, edit.startDate)
  assert.equal(result.description, edit.description)
  assert.equal(readTaskDates({ title:'Series · Jan 5 · Lee · Review', description:'Lee · Start and finish Jan 5', due_date:'2027-01-05' }).start_date, '2027-01-05')
  assert.equal(readTaskDates({ title:'Series · Dec 29–Jan 2 · Lee · Review', description:'Lee · Start Dec 29 · Due Jan 2', due_date:'2027-01-02' }).start_date, '2026-12-29')
  for (const diff of [{title:'Review'}, {due_date:'2026-12-30'}, {due_date:null}, {description:'Start in December'}, {description:'[Start date: 2027-02-30]'}]) {
    assert.equal(readTaskDates({ ...early, ...diff }).start_date, null)
  }
})

test('editing legacy schedule keeps notes and clearing a start persists after reload', () => {
  const task = { ...early, ...readTaskDates(early) }
  assert.deepEqual(taskChanges(task, edit), {})
  const notes = taskChanges(task, { ...edit, description:'Only the instructions changed.' })
  assert.equal(notes.title, undefined)
  assert.equal(readTaskDates({ ...early, ...notes }).start_date, edit.startDate)
  const patch = taskChanges(task, { ...edit, startDate:'2026-12-30' })
  assert.equal(patch.title, 'Series · Sam · Review')
  assert.equal(readTaskDates({ ...early, ...patch }).start_date, '2026-12-30')
  const cleared = taskChanges(task, { ...edit, startDate:'' })
  assert.equal(readTaskDates({ ...early, ...cleared }).start_date, null)
  assert.equal(cleared.description, edit.description)
})

test('edits preserve independent fields and use the RPC clear flags for empty dates', () => {
  const task = { ...early, title:'Review', description:'Notes', start_date:edit.startDate }
  const form = { ...edit, title:task.title, description:task.description }
  assert.deepEqual(adminTaskChanges(task, { ...form, dueDate:'' }), { clearDue:true })
  assert.deepEqual(adminTaskChanges(task, { ...form, title:'Updated' }), { title:'Updated' })
  const updated = adminTaskChanges(task, { ...form, description:'New notes' })
  assert.equal(readTaskDates(updated).start_date, task.start_date)
  assert.deepEqual(adminTaskChanges(task, { ...form, description:'', startDate:'' }), { clearDescription:true })
})
