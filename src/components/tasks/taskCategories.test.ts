import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readCategories, resolveRequests, updateCategory } from './taskCategories.ts'

const original = {
  active: 'prep',
  lists: [
    { id: 'prep', name: 'Studio prep', tasks: ['public:a', 'request:42'] },
    { id: 'mix', name: 'Mixes', tasks: ['private:b', 'request:42'] },
  ],
}

test('category selection and memberships survive reload', () => {
  assert.deepEqual(readCategories(JSON.stringify(original)), original)
  assert.deepEqual(readCategories('invalid'), { active: null, lists: [] })
  assert.equal(readCategories('{"active":"lost","lists":[]}').active, null)
})

test('categorizing new tasks is idempotent and preserves a later filter choice', () => {
  const changed = updateCategory(original, 'mix', 'private:a')
  assert.equal(changed.active, 'prep')
  assert.deepEqual(changed.lists[0], original.lists[0])
  assert.deepEqual(changed.lists[1]?.tasks, ['private:b', 'request:42', 'private:a'])
  assert.deepEqual(updateCategory(changed, 'mix', 'private:a'), changed)
  assert.deepEqual(updateCategory(changed, 'deleted', 'private:a'), changed)
})

test('approval replaces the request in each list and keeps private IDs distinct', () => {
  const approvals = new Map([['request:42', 'public:a']])
  const resolved = resolveRequests(original, approvals)
  assert.deepEqual(resolved.lists.map(list => list.tasks), [['public:a'], ['private:b', 'public:a']])
  assert.equal(resolveRequests(resolved, approvals), resolved)
})
