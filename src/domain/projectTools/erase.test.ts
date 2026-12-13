import assert from 'node:assert/strict'
import { test } from 'node:test'
import { eraseStrokes } from './erase.ts'
import type { Stroke } from './model'

test('eraser handles a fast crossing, a tap and a miss without mutating the undo snapshot',()=>{
  const line:Stroke={width:4,points:[[0,50],[100,50]]}
  const dot:Stroke={width:2,points:[[150,100]]}
  const original=[line,dot]
  assert.deepEqual(eraseStrokes(original,[50,0],[50,110],5),[dot])
  assert.deepEqual(eraseStrokes(original,[150,100],[150,100],5),[line])
  assert.equal(eraseStrokes(original,[0,80],[100,80],5),original)
  assert.equal(original.length,2)
})
