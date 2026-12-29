import type { ProjectStatus } from '../../lib/queries/projects'

export type ProjectListFilter = 'all' | 'active' | 'new' | 'progress' | 'caught-up' | 'completed' | 'closed'

export const PROJECT_LIST_FILTERS: { id: ProjectListFilter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'progress', label: 'In progress' },
  { id: 'caught-up', label: 'Caught up' },
  { id: 'completed', label: 'Completed' },
  { id: 'closed', label: 'Paused' },
  { id: 'all', label: 'All' },
]

export interface WorkActivity {
  assigned: number
  progress: number
  tasks: number
  openTasks: number
  objectiveCount: number
  completedCount: number
}

export function matchesProjectFilter(status: ProjectStatus, filter: ProjectListFilter, work?: WorkActivity): boolean {
  if (filter === 'all') return true
  if (filter === 'closed') return status === 'paused'
  if (status === 'paused') return false
  if (filter === 'completed') return status === 'completed'
  if (status === 'completed' || status === 'archived') return false
  if (filter === 'active') return true // existing saved links
  if (!work) return false
  const caughtUp = status === 'active' && (work.tasks > 0
    ? work.openTasks === 0 && work.assigned <= work.progress
    : work.objectiveCount > 0 && work.completedCount === work.objectiveCount)
  if (caughtUp) return filter === 'caught-up'
  if (filter === 'new') return work.assigned > work.progress // legacy deep links
  return filter === 'progress'
}
