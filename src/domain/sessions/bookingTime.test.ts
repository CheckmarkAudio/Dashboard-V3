import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clockDiff, shiftClock } from './bookingTime.ts'

test('studio duration presets retain the start minute and cross noon', () => {
  for (const duration of [30,60,90,120,180,240]) {
    assert.equal(clockDiff('11:15',shiftClock('11:15',duration)),duration)
  }
  assert.equal(shiftClock('10:00',90),'11:30')
})

test('late starts cannot roll over to another booking day', () => {
  assert.equal(shiftClock('23:00',120),'23:45')
  assert.ok(clockDiff('23:00','01:00') < 0)
  assert.equal(clockDiff('11:00','11:00'),0)
})
