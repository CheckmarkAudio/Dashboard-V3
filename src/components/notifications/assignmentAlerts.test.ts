import test from 'node:test'
import assert from 'node:assert/strict'
import { showAssignmentAlert } from './assignmentAlerts.ts'

test('the bell shows other members’ assignments, including watch links, only while unread', () => {
  for (const notification_type of ['task_assigned', 'template_assigned', 'partial_template_assigned']) {
    const notice = { notification_type, batch: { assigned_by: 'sender' }, is_read: false }
    assert.equal(showAssignmentAlert(notice, 'recipient'), true)
    assert.equal(showAssignmentAlert(notice, 'sender'), false)
    assert.equal(showAssignmentAlert({...notice, is_read:true}, 'recipient'), false)
    assert.equal(showAssignmentAlert({...notice, batch:null}, 'recipient'), false)
  }
})
test('booking and approval alerts still appear without a task batch', () => {
  for (const notification_type of ['session_assigned','task_request_approved']) {
    assert.equal(showAssignmentAlert({ notification_type, batch:null, is_read:false }, 'recipient'), true)
  }
})
