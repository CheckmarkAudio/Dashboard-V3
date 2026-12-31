import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { AssignedTask } from '../../types/assignments'
import { placeQuickTask, sortOpenTasks } from './taskOrder.ts'

const today = '2026-06-02'
const task = (id: string, props: Partial<AssignedTask> = {}) =>
  ({ id, is_completed: false, is_required: false, ...props }) as AssignedTask

const tasks = [
  task('new'), task('a'), task('b'), task('later', { start_date: '2026-07-01' }),
  task('due', { due_date: today }), task('priority', { is_required: true }),
  task('done', { is_completed: true }),
]
const saved = ['b', 'later', 'done', 'a']
const display = (order: string[]) =>
  sortOpenTasks(tasks.filter(t => !t.is_completed), order, today).map(t => t.id)

test('top keeps unsaved priority and due rows above manual rows and preserves hidden IDs', () => {
  const order = placeQuickTask(tasks, saved, today, 'new', 'top')
  assert.deepEqual(order, ['new', 'priority', 'due', ...saved])
  assert.deepEqual(display(order), ['new', 'priority', 'due', 'b', 'a', 'later'])
})

test('bottom stays above scheduled dates and leaves automatic rows unsaved', () => {
  const order = placeQuickTask(tasks, saved, today, 'new', 'bottom')
  assert.deepEqual(order, [...saved, 'new'])
  assert.deepEqual(display(order), ['priority', 'due', 'b', 'a', 'new', 'later'])
})

test('repeat placement never duplicates a task, including on an empty list', () => {
  const first = [task('new')]
  const order = placeQuickTask(first, [], today, 'new', 'top')
  assert.deepEqual(order, ['new'])
  assert.deepEqual(placeQuickTask(first, order, today, 'new', 'bottom'), order)
})
