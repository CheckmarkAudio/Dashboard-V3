import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sectionOrder,moveSection} from './sections.ts'
import {validateBoard,createTool,moveTool} from './model.ts'
test('old boards gain all sections; partial saved order retains each section exactly once',()=>{
 assert.equal(sectionOrder().length,7)
 assert.deepEqual(sectionOrder(['notes']).slice(0,3),['notes','summary','tasks'])
 assert.equal(new Set(sectionOrder(['notes'])).size,7)
})
test('moving sections preserves tool contents and survives serialized saves and visual tool moves',()=>{
 const note=createTool('note');if(note.type==='note')note.text='Keep this note'
 const board={version:1 as const,tools:[note,createTool('shopping')],sectionOrder:moveSection(undefined,'notes','summary')}
 const saved=JSON.parse(JSON.stringify(board));validateBoard(saved)
 assert.equal(saved.sectionOrder?.[0],'notes');assert.deepEqual(saved.tools,board.tools)
 assert.deepEqual(moveTool(saved,note.id,1).sectionOrder,board.sectionOrder)
 assert.equal(moveSection(board.sectionOrder,'summary','summary')[0],'notes')
})
test('invalid or duplicate section metadata is rejected without rejecting legacy boards',()=>{
 validateBoard({version:1,tools:[]})
 for(const sectionOrder of [['notes','notes'],['unknown'],null,'tasks'])assert.throws(()=>validateBoard({version:1,tools:[],sectionOrder}))
})
