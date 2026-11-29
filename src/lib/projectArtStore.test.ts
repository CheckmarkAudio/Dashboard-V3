import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

const data = new Map<string, string>()
;(globalThis as unknown as { window: unknown }).window = {
  localStorage: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value) },
    removeItem: (key: string) => { data.delete(key) },
  },
}

const { getStoredProjectArt, setStoredProjectArt, subscribeProjectArt } = await import('./projectArtStore.ts')

beforeEach(() => data.clear())

test('stores a pick per project and "auto" clears it', () => {
  assert.equal(getStoredProjectArt('p1'), null)
  setStoredProjectArt('p1', 'rocket')
  setStoredProjectArt('p2', 'van')
  assert.equal(getStoredProjectArt('p1'), 'rocket')
  assert.equal(getStoredProjectArt('p2'), 'van')
  setStoredProjectArt('p1', 'auto')
  assert.equal(getStoredProjectArt('p1'), null)
  assert.equal(getStoredProjectArt('p2'), 'van')
})

test('notifies subscribers and survives corrupt storage', () => {
  let calls = 0
  const off = subscribeProjectArt(() => { calls += 1 })
  setStoredProjectArt('p1', 'camera')
  assert.equal(calls, 1)
  off()
  setStoredProjectArt('p1', 'notes')
  assert.equal(calls, 1)
  data.set('checkmark-project-art-v1', '{not json')
  assert.equal(getStoredProjectArt('p1'), null)
})
