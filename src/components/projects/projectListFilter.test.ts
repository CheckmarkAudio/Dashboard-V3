import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matchesProjectFilter, PROJECT_LIST_FILTERS } from './projectListFilter.ts'

test('active filter keeps in-progress statuses and hides completed work', () => {
  assert.equal(matchesProjectFilter('active', 'active'), true)
  assert.equal(matchesProjectFilter('planned', 'active'), true)
  assert.equal(matchesProjectFilter('paused', 'active'), false)
  assert.equal(matchesProjectFilter('completed', 'active'), false)
  assert.equal(matchesProjectFilter('completed', 'completed'), true)
  assert.equal(matchesProjectFilter('paused', 'closed'), true)
  assert.equal(matchesProjectFilter('paused', 'completed'), false)
  assert.equal(matchesProjectFilter('active', 'closed'), false)
  assert.equal(matchesProjectFilter('paused', 'all'), true)
})

test('new work resurfaces after progress, completion takes precedence and reopening restores the active state', () => {
  const work = {assigned: 5, progress: 3, tasks: 2, openTasks: 1, objectiveCount: 1, completedCount: 0}
  assert.ok(matchesProjectFilter('active', 'new', work))
  work.progress = 6
  assert.ok(matchesProjectFilter('active', 'progress', work))
  work.openTasks = 0
  assert.ok(matchesProjectFilter('active', 'caught-up', work))
  assert.ok(!matchesProjectFilter('completed', 'caught-up', work))
  assert.ok(matchesProjectFilter('completed', 'completed', work))
  work.assigned = 7
  assert.ok(matchesProjectFilter('active', 'new', work))
  assert.ok(!matchesProjectFilter('active', 'caught-up', work))
  assert.ok(!matchesProjectFilter('active', 'caught-up', {...work, tasks:0, objectiveCount:0}))
})

test('the gallery filters include untouched and newly assigned projects in progress', () => {
  assert.deepEqual(PROJECT_LIST_FILTERS.map(f => f.label), ['Active','In progress','Caught up','Completed','Paused','All'])
  const work = {assigned:0, progress:0, tasks:0, openTasks:0, objectiveCount:0, completedCount:0}
  assert.ok(matchesProjectFilter('active','progress',work))
  assert.ok(matchesProjectFilter('active','progress',{...work, assigned:2, openTasks:1, tasks:1}))
  assert.ok(!matchesProjectFilter('completed','progress',work))
  assert.ok(!matchesProjectFilter('active','progress',{...work, tasks:1}))
})
