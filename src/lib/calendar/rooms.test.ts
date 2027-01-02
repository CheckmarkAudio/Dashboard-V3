import test from 'node:test'
import assert from 'node:assert/strict'
import {googleBusy, slotOpen, validDate, dayOffset, type Busy, type RoomDay} from '../../../supabase/functions/_shared/roomTimes.ts'

const day = '2027-01-12'
const event = {id:'abc',summary:'Confidential',location:'Studio A',start:{dateTime:day+'T17:00:00Z'},end:{dateTime:day+'T18:00:00Z'}}
const block:Busy = {room:'Studio A',start:600,end:660,source:'google'}
test('Google busy includes only times, source and room in Albuquerque time',()=>{
  assert.deepEqual(googleBusy(day,[event],new Map()),[block])
  assert.deepEqual(googleBusy(day,[{...event,location:'',summary:'Studio B - private session'}],new Map()),[{...block,room:'Studio B'}])
  assert.deepEqual(googleBusy(day,[{...event,location:'Studio A & B'}],new Map()),[{...block,room:'Both'}])
  assert.deepEqual(googleBusy(day,[{...event,location:null}],new Map()),[{...block,room:'Unassigned'}])
})
test('Google free, declined and cancelled events never reserve a slot',()=>{
  assert.deepEqual(googleBusy(day,[{...event,status:'cancelled'},{...event,transparency:'transparent'},
    {...event,attendees:[{self:true,responseStatus:'declined'}]}],new Map()),[])
})
test('Only identical Workspace mirrors disappear, moved events still protect both times',()=>{
  const links=new Map([[day+event.id,block]])
  assert.deepEqual(googleBusy(day,[event],links),[])
  assert.equal(googleBusy(day,[{...event,location:'Studio B'}],links).length,1)
  assert.equal(googleBusy(day,[{...event,end:{dateTime:day+'T19:00:00Z'}}],links).length,1)
})
test('Mountain DST, all-day exclusive end and midnight clipping',()=>{
  const summer='2027-06-05'
  assert.deepEqual(googleBusy(summer,[{...event,start:{dateTime:summer+'T05:00:00Z'},end:{dateTime:summer+'T07:00:00Z'}}],new Map()),[{...block,start:0,end:60}])
  const full={...event,start:{date:day},end:{date:dayOffset(day,1)}}
  assert.deepEqual(googleBusy(day,[full],new Map()),[{...block,start:0,end:1440}])
  assert.deepEqual(googleBusy(full.end.date,[full],new Map()),[])
  assert.equal(validDate('2027-02-29'),false)
})
test('Independent rooms, exact boundaries, closed hours, unknown room, stale data',()=>{
  const plan:RoomDay={date:day,google:true,hours:{open:600,close:1200},busy:[block]}
  const now={date:day,minute:590}
  assert.equal(slotOpen(plan,'Studio A',600,60,now),false)
  assert.equal(slotOpen(plan,'Studio B',600,60,now),true)
  assert.equal(slotOpen(plan,'Studio A',660,60,now),true)
  assert.equal(slotOpen(plan,'Studio A',1170,60,now),false)
  assert.equal(slotOpen(plan,'Studio A',660,60,{date:day,minute:661}),false)
  assert.equal(slotOpen({...plan,google:false},'Studio B',600,60,now),false)
  assert.equal(slotOpen({...plan,hours:null},'Studio B',600,60,now),false)
  assert.equal(slotOpen({...plan,busy:[{...block,room:'Unassigned'}]},'Studio B',600,60,now),false)
})
