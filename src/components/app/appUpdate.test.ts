import {test} from 'node:test'
import assert from 'node:assert/strict'
import {announcedUpdate} from './appUpdate.ts'
const release={id:'new',announce:true,title:'Workspace update',message:'New task lists'}
test('only an explicitly announced different release prompts; current, silent and dismissed releases do not',()=>{
 assert.equal(announcedUpdate('old',release)?.id,'new')
 assert.equal(announcedUpdate('new',release),null)
 assert.equal(announcedUpdate('old',{...release,announce:false}),null)
 assert.equal(announcedUpdate('old',release,'new'),null)
})
test('invalid announcements and oversized remote text are ignored',()=>{
 for(const value of [null,{},'<html>',{...release,title:'x'.repeat(101)},{...release,message:123},{...release,id:''}])assert.equal(announcedUpdate('old',value),null)
})

test('each new build updates automatically, even when the optional announcement is off',async()=>{
 const {availableUpdate}=await import('./appUpdate.ts')
 assert.equal(availableUpdate('build-1',{...release,announce:false,build:'build-2'})?.build,'build-2')
 assert.equal(availableUpdate('build-1',{...release,build:'build-1'}),null)
 assert.equal(availableUpdate('build-1',release),null)
})
test('automatic updates wait for idle, connectivity, drafts, focused edits and in-flight saves',async()=>{
 const {canAutoUpdate}=await import('./appUpdate.ts')
 const safe={visible:true,online:true,idleMs:30000,editing:false,mutating:false,drafts:false,deferred:false}
 assert.equal(canAutoUpdate(safe),true)
 for(const override of [{visible:false},{online:false},{idleMs:29999},{editing:true},{mutating:true},{drafts:true},{deferred:true}])assert.equal(canAutoUpdate({...safe,...override}),false)
})
