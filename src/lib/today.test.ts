import test from 'node:test'
import assert from 'node:assert/strict'
import { dailyWork, startPage, dueReason } from './today.ts'
const today = '2026-12-29'
function row(id:string,due_date:string|null=today,is_required=false) {
  return {id,title:id,due_date,is_required,is_completed:false,assigned_to:'me',can_complete:true}
}
test('order respects deadlines, saved ties, explicit choice, and undated reminders',()=>{
  const tasks=[row('one'),row('two'),row('late','2026-12-24'),row('priority',today,true),row('later','2027-01-03',true)]
  const list=dailyWork(tasks,[row('remember',null)],'me',today,new Set(),['two','one'],'')
  assert.deepEqual(list.now.map(t=>t.id),['priority','late','two','one'])
  assert.deepEqual(list.later.map(t=>t.id),['later','remember'])
  assert.equal(dailyWork(tasks,[row('one')],'me',today,new Set(),[],'private:one').now[0]?.personal,true)
})
test('cannot promote completed, locked, future, pending or someone else’s work',()=>{
  const tasks=[{...row('done'),is_completed:true},{...row('held'),can_complete:false},
    {...row('future'),start_date:'2027-01-02'},row('pending'),{...row('other'),assigned_to:'them'}]
  const list=dailyWork(tasks,[],'me',today,new Set(['pending']),[],'team:held')
  assert.equal(list.now.length+list.later.length,0)
})
test('suggest one undated job when nothing is due and leave future deadlines separate', () => {
  const tasks = [row('later','2027-01-03'), row('open',null), row('important',null,true)]
  const {now,later} = dailyWork(tasks,[],'me',today,new Set(),[],'')
  assert.deepEqual(now.map(t=>t.id),['important'])
  assert.equal(dueReason(now[0].due_date,today),'No deadline')
  assert.deepEqual(later.map(t=>t.id),['later','open'])
  assert.equal(dailyWork(tasks.slice(0,1),[],'me',today,new Set(),[],'').now.length,0)
})
test('labels and start choices use calendar days and retain preview flags',()=>{
  assert.equal(dueReason('2026-12-28',today),'Overdue by 1 day')
  assert.equal(dueReason('2026-12-20',today),'Overdue by 9 days')
  assert.equal(startPage('?source=app','today'),'/daily?view=today')
  assert.equal(startPage('?source=desktop&sample=1','projects'),'/projects?sample=1')
})
