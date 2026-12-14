import { test } from 'node:test'
import assert from 'node:assert/strict'
import { quoteDraft } from './quote.ts'

test('quoted replies preserve drafts and avoid repeating mentions and embeds', () => {
  assert.equal(quoteDraft('Alex','@Sam\nhttps://example.com/item','my draft'),'“Alex — ＠Sam [link]”\nmy draft')
  assert.equal(quoteDraft('Jamie','',''),'“Jamie — [attachment]”\n')
  assert.ok(quoteDraft('R', 'x'.repeat(140), '').endsWith('…”\n'))
})
