import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  collapseInactiveDockWindows,
  closeThreadInDock,
  isDockWindowVisible,
  openThreadInDock,
  shouldMarkDmRead,
  toggleMinimizeInDock,
  type DmDockState,
} from './dmDockState.ts'

const empty: DmDockState = { open: [], minimized: {} }

test('desktop: opening a second thread leaves the first expanded', () => {
  const one = openThreadInDock(empty, 'a')
  const two = openThreadInDock(one, 'b')
  assert.deepEqual(two.open, ['a', 'b'])
  assert.equal(two.minimized.a, false)
  assert.equal(two.minimized.b, false)
  assert.equal(isDockWindowVisible('a', two, false), true)
  assert.equal(isDockWindowVisible('b', two, false), true)
})

test('phone: opening a second thread minimizes the first so it cannot be marked read', () => {
  const one = openThreadInDock(empty, 'a', true)
  const two = openThreadInDock(one, 'b', true)
  assert.deepEqual(two.open, ['a', 'b'])
  assert.equal(two.minimized.a, true)
  assert.equal(two.minimized.b, false)
  assert.equal(isDockWindowVisible('a', two, true), false)
  assert.equal(isDockWindowVisible('b', two, true), true)
  assert.equal(shouldMarkDmRead({ minimized: two.minimized.a, loading: false, visible: isDockWindowVisible('a', two, true) }), false)
  assert.equal(shouldMarkDmRead({ minimized: two.minimized.b, loading: false, visible: isDockWindowVisible('b', two, true) }), true)
})

test('phone: expanding a minimized head minimizes the other open window', () => {
  const state = toggleMinimizeInDock(
    { open: ['a', 'b'], minimized: { a: true, b: false } },
    'a',
    true,
  )
  assert.deepEqual(state.open, ['b', 'a'])
  assert.equal(state.minimized.a, false)
  assert.equal(state.minimized.b, true)
  assert.equal(isDockWindowVisible('a', state, true), true)
  assert.equal(isDockWindowVisible('b', state, true), false)
})

test('collapseInactiveDockWindows keeps only the most recently opened expanded thread', () => {
  const prev: DmDockState = { open: ['a', 'b', 'c'], minimized: { a: false, b: false, c: false } }
  const next = collapseInactiveDockWindows(prev)
  assert.equal(next.minimized.a, true)
  assert.equal(next.minimized.b, true)
  assert.equal(next.minimized.c, false)
  assert.equal(collapseInactiveDockWindows(next), next)
})

test('evicts the oldest thread once the dock is full', () => {
  let state = empty
  for (const id of ['a', 'b', 'c', 'd']) state = openThreadInDock(state, id)
  assert.deepEqual(state.open, ['b', 'c', 'd'])
  assert.equal('a' in state.minimized, false)
})

test('closing a thread drops it from open and minimized', () => {
  const closed = closeThreadInDock({ open: ['a', 'b'], minimized: { a: true, b: false } }, 'a')
  assert.deepEqual(closed, { open: ['b'], minimized: { b: false } })
})

test('shouldMarkDmRead is false while loading, minimized, or not visible', () => {
  assert.equal(shouldMarkDmRead({ minimized: false, loading: false, visible: true }), true)
  assert.equal(shouldMarkDmRead({ minimized: true, loading: false, visible: false }), false)
  assert.equal(shouldMarkDmRead({ minimized: false, loading: true, visible: true }), false)
  assert.equal(shouldMarkDmRead({ minimized: false, loading: false, visible: false }), false)
})
