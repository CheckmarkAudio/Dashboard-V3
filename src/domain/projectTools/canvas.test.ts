import { test } from 'node:test'
import assert from 'node:assert/strict'
import { adjust, arrange, bringForward, panelsFor, PAD, GAP, MIN_HEIGHT, MIN_WIDTH } from './canvas.ts'
import { createTool, removeTool, validateBoard, type ToolBoard } from './model.ts'

test('a lone task pad moves freely, resizes, and survives a board save and a narrower window', () => {
  const panels = panelsFor([], 0)
  const [initial] = arrange(panels, undefined, 980)
  assert.equal(initial!.id, PAD)
  const moved = adjust(initial!, 'move', 173, 231, false)
  const larger = adjust(moved, 'resize', 121, 50, false)
  const saved = JSON.parse(JSON.stringify({ version: 1, tools: [], canvas: [larger] }))
  validateBoard(saved)
  assert.deepEqual(arrange(panels, saved.canvas, 300), [{ id: PAD, x:173, y:231, w:initial!.w+121, h:initial!.h+50 }])
})

test('snap is optional and resize never changes the origin or shrinks past useful minimums', () => {
  const box = {id:'a', x:45, y:68, w:320, h:224}
  assert.deepEqual(adjust(box, 'move', 8, -100, true), {...box, x:48, y:0})
  assert.deepEqual(adjust(box, 'move', 8, 0, false), {...box, x:53})
  assert.deepEqual(adjust(box, 'resize', -456, -555, false), {...box, w:MIN_WIDTH, h:MIN_HEIGHT})
  assert.deepEqual(adjust(box, 'resize', 17, 36, true), {...box, w:336, h:256})
})

test('adding a tool keeps intentional overlaps and stacking order, while tidy separates all 41 panels', () => {
  const tools = Array.from({ length:40 }, (_,i) => createTool(i % 3 === 0 ? 'sketch' : 'note'))
  const panels = panelsFor(tools, 1)
  const two = arrange(panels.slice(0,2), undefined, 960)
  const overlap = bringForward(two, {...two[0]!, x:two[1]!.x, y:two[1]!.y})
  assert.deepEqual(arrange(panels, overlap, 960).slice(0,2), overlap)
  for (const width of [264, 520, 684, 1024, 1598]) {
    const tidy = arrange(panels, undefined, width)
    assert.equal(tidy.length, 41)
    validateBoard({version:1, tools, canvas:tidy})
    for (const [i,a] of tidy.entries()) {
      assert.ok(a.x + a.w <= width)
      for (const b of tidy.slice(i+1)) {
        assert.ok(a.x+a.w+GAP <= b.x || b.x+b.w+GAP <= a.x || a.y+a.h+GAP <= b.y || b.y+b.h+GAP <= a.y)
      }
    }
  }
})

test('legacy pad order, task filters, and tool removal reconcile by stable ID', () => {
  const note = createTool('note'), tasks = createTool('tasks')
  assert.equal(tasks.type, 'tasks')
  if (tasks.type !== 'tasks') return
  const tools = [note, tasks]
  assert.deepEqual(panelsFor(tools, 1).map(p => p.id), [note.id, tasks.id])
  tasks.objectiveId = 'specific'
  const panels = panelsFor(tools, 1)
  assert.deepEqual(panels.map(p => p.id), [note.id, PAD, tasks.id])
  const board: ToolBoard = { version:1, tools, canvas:arrange(panels, undefined, 900) }
  const changed = removeTool(board, note.id)
  assert.deepEqual(changed.canvas, board.canvas!.slice(1))
  validateBoard(changed)
})

test('invalid geometry cannot create an enormous canvas or duplicate a layer', () => {
  const box = { id: PAD, x:0, y:0, w:320, h:224 }
  for (const canvas of [[box,box], [{...box,w:0}], [{...box,x:NaN}], [{...box,y:1e10}], [{...box,h:-1}], ['bad']]) {
    assert.throws(() => validateBoard({version:1, tools:[], canvas}))
  }
})
