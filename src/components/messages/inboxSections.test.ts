import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inboxSections } from './inboxSections.ts'

test('personal pins keep their order, unread rows stay newest first and never duplicate pins', () => {
  const threads = [1,2,3,4,5].map(n=>({channel_id:String(n), unread_count:n%2}))
  const sections = inboxSections(threads,['4','missing','1','4'])
  assert.deepEqual(sections.pinned,[threads[3],threads[0]])
  assert.deepEqual(sections.unread,[threads[2],threads[4]])
  assert.deepEqual(sections.read,[threads[1]])
})
test('new activity raises a thread and reading or replying returns it below projects unless pinned', () => {
  const thread = {channel_id:'dm',unread_count:0}
  assert.deepEqual(inboxSections([thread],[]).read,[thread])
  thread.unread_count++
  assert.deepEqual(inboxSections([thread],[]).unread,[thread])
  thread.unread_count=0
  assert.deepEqual(inboxSections([thread],[]).read,[thread])
  assert.deepEqual(inboxSections([thread],['dm']).pinned,[thread])
})
