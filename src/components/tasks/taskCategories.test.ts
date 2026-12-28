import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextColor, taskColors, type CategoryState, readCategories, resolveRequests, updateCategory } from './taskCategories.ts'

const original: CategoryState = {
  active: 'prep',
  lists: [
    { id: 'prep', name: 'Studio prep', color: 'Blue', tasks: ['public:a', 'request:42'] },
    { id: 'mix', name: 'Mixes', color: 'Violet', tasks: ['private:b', 'request:42'] },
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

test('legacy categories receive stable colors without losing tasks or the active filter', () => {
  const legacy = original.lists.map(({ id, name, tasks }) => ({ id, name, tasks }))
  const state = readCategories(JSON.stringify({ active: 'prep', lists: legacy }))
  assert.deepEqual(state, original)
  assert.equal(nextColor(state.lists), 'Teal')
  assert.equal(nextColor(state.lists.slice(1)), 'Blue')
  assert.equal(readCategories(JSON.stringify(state)).lists[1]?.color, 'Violet')
})

test('the active category overrides the first matching color for a task in several lists', () => {
  const colors = taskColors(original.lists)
  assert.equal(colors.get('request:42'), 'Blue')
  assert.equal(colors.get('private:b'), 'Violet')
  assert.equal(colors.get('private:a'), undefined)
  assert.equal(taskColors(original.lists, original.lists[1]).get('request:42'), 'Violet')
})
