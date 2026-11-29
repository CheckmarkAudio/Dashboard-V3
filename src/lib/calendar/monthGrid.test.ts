import assert from 'node:assert/strict'
import { test } from 'node:test'
import { monthGridDays } from './monthGrid.ts'

test('month grid is Monday-first, whole weeks, and covers every day of the month', () => {
  const days = monthGridDays(new Date(2026, 10, 1, 12)) // November 2026 starts on a Sunday
  assert.equal(days.length % 7, 0)
  assert.equal(days[0]!.key, '2026-10-26') // Monday before Sun Nov 1
  const inMonth = days.filter((d) => d.inMonth)
  assert.equal(inMonth.length, 30)
  assert.equal(inMonth[0]!.key, '2026-11-01')
  assert.equal(inMonth.at(-1)!.key, '2026-11-30')
})

test('a month that starts on Monday needs no leading days', () => {
  const days = monthGridDays(new Date(2026, 5, 1, 12)) // June 2026 starts on a Monday
  assert.equal(days[0]!.key, '2026-06-01')
  assert.equal(days[0]!.inMonth, true)
  assert.equal(days.length, 35)
})

test('days are unique and consecutive', () => {
  const keys = monthGridDays(new Date(2027, 0, 1, 12)).map((d) => d.key)
  assert.equal(new Set(keys).size, keys.length)
  for (let i = 1; i < keys.length; i++) assert.ok(keys[i]! > keys[i - 1]!)
})
