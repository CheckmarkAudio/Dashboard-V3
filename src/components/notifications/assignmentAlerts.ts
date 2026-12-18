import type { AssignmentNotification } from '../../types/assignments'

type Notice = Pick<AssignmentNotification, 'notification_type' | 'batch' | 'is_read'>

export function isNewAssignment(n: Notice) {
  return ['task_assigned', 'template_assigned', 'partial_template_assigned'].includes(n.notification_type)
}

export function showAssignmentAlert(n: Notice, memberId?: string) {
  if (n.is_read || !memberId) return false
  if (!isNewAssignment(n)) return true
  return !!n.batch?.assigned_by && n.batch.assigned_by !== memberId
}
