import { compareStarts, isScheduled } from '../../lib/taskDates.ts'
import type { AssignedTask } from '../../types/assignments'

export type Placement = 'top' | 'bottom'

export function sortOpenTasks(open: AssignedTask[], savedOrder: string[], today: string) {
  // 2026-05-17 (Task tweaks PR) — sort honors the user's saved
  // drag order first; only tasks NOT in the saved order fall back
  // to the historic auto-sort (priority → due → newness). New
  // assignments (not yet in the user's saved order) bubble to the
  // TOP so the user notices them, then settle into their preferred
  // spot once the user drags them.
  const orderIndex = new Map<string, number>()
  savedOrder.forEach((id, idx) => orderIndex.set(id, idx))
  open.sort((a, b) => {
    const startOrder = compareStarts(a, b, today)
    if (startOrder) return startOrder
    const aIdx = orderIndex.get(a.id)
    const bIdx = orderIndex.get(b.id)
    // Both saved → respect saved order.
    if (aIdx !== undefined && bIdx !== undefined) return aIdx - bIdx
    // Only one saved → unsaved (new) wins to the top.
    if (aIdx === undefined && bIdx !== undefined) return -1
    if (bIdx === undefined && aIdx !== undefined) return 1
    // Neither saved → original fallback sort (priority → due → newness).
    if (a.is_required !== b.is_required) return a.is_required ? -1 : 1
    const aDue = a.due_date ?? '9999-12-31'
    const bDue = b.due_date ?? '9999-12-31'
    if (aDue !== bDue) return aDue.localeCompare(bDue)
    return (b.batch?.created_at ?? '').localeCompare(a.batch?.created_at ?? '')
  })

  return open
}

// Quick-add creates an active task. Work from the refreshed, unfiltered list,
// even if the user was looking at Scheduled or a single category.
export function placeQuickTask(tasks: AssignedTask[], saved: string[], today: string, id: string, placement: Placement) {
  const previous = saved.filter(key => key !== id)
  // Unsaved tasks already sort before saved ones. Leave their automatic
  // priority and due-date ordering intact when appending.
  if (placement === 'bottom') return [...previous, id]

  const known = new Set(previous)
  const unsaved = tasks.filter(task => task.id !== id && !known.has(task.id)
    && !task.is_completed && !isScheduled(task, today))
  return [id, ...sortOpenTasks(unsaved, [], today).map(task => task.id), ...previous]
}
