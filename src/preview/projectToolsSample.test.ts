import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sampleProjectToolRpc} from './projectToolsSample.ts'
import {sampleTables} from './fixtures.ts'

test('project tools sample saves only synthetic projects and detects stale revisions',()=>{
  sampleTables.project_toolboards=[]
  const args={p_project_id:'sample-project-0',p_revision:0,p_content:{version:1,tools:[]}}
  assert.equal(sampleProjectToolRpc('save_project_toolboard',{...args,p_project_id:'real-project'})?.status,403)
  assert.equal(sampleProjectToolRpc('save_project_toolboard',args)?.status,200)
  assert.equal(sampleTables.project_toolboards.length,1)
  assert.equal(sampleProjectToolRpc('save_project_toolboard',args)?.status,409)
  assert.equal(sampleProjectToolRpc('save_project_toolboard',{...args,p_revision:1})?.status,200)
  assert.equal(sampleProjectToolRpc('save_project_toolboard',{...args,p_revision:2,p_content:{version:99,tools:[]}})?.status,400)
})

test('multiline Unicode project notes survive save and edit without truncation', () => {
  sampleTables.project_toolboards = []
  const text = '  Take 1 — 🎛️ café\n\n\t"Room" notes.\n'.repeat(4000) + 'End'
  const save = (revision: number, value: string) => sampleProjectToolRpc('save_project_toolboard', {
    p_project_id: 'sample-project-0', p_revision: revision,
    p_content: {version: 1, tools: [{id: 'n', type: 'note', title: 'Notes', wide: false, text: value}]},
  })
  assert.equal(save(0, text)?.status, 200)
  const edited = text + '\nLast change'
  assert.equal(save(1, edited)?.status, 200)
  assert.equal(save(2, edited.repeat(10))?.status, 400)
  const saved = sampleTables.project_toolboards[0]?.content as {tools: {text: string}[]}
  assert.equal(saved.tools[0]?.text, edited)
})
