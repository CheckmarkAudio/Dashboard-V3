import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createUpdateBlockers,hasMessageDrafts} from './autoUpdateBlockers.ts'
import {canAutoUpdate} from './appUpdate.ts'
test('a canceled recipient dialog leaves its retained draft blocking automatic reload until sent or cleared',()=>{
 const registry=createUpdateBlockers(),quickSend=Symbol('quick-send')
 const retained={gavin:'An unfinished link'}
 registry.set(quickSend,hasMessageDrafts(retained,'',false))
 // Closing the child modal does not unmount QuickSend or discard its drafts.
 assert.equal(registry.hasPending(),true)
 assert.equal(canAutoUpdate({visible:true,online:true,idleMs:90000,editing:false,mutating:false,drafts:registry.hasPending(),deferred:false}),false)
 registry.set(quickSend,hasMessageDrafts({gavin:''},'',false))
 assert.equal(registry.hasPending(),false)
})
test('independent retained drafts and manual sends cannot clear another owner’s blocker',()=>{
 const registry=createUpdateBlockers(),a=Symbol('quick-send'),b=Symbol('minimized-chat')
 registry.set(a,hasMessageDrafts({},'',true));registry.set(b,true)
 registry.remove(a);assert.equal(registry.hasPending(),true)
 registry.set(b,false);assert.equal(registry.hasPending(),false)
 assert.equal(hasMessageDrafts({},'Unsent shared link',false),true)
})
