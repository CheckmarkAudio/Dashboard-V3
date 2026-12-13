import type { ProjectStatus } from '../../lib/queries/projects'

export type ProjectListFilter = 'all' | 'active' | 'new' | 'progress' | 'caught-up' | 'completed'

export const PROJECT_LIST_FILTERS: { id: ProjectListFilter; label: string }[] = [
  { id: 'new', label: 'Newly Assigned' },
  { id: 'progress', label: 'In Progress' },
  { id: 'caught-up', label: 'All caught up' },
  { id: 'completed', label: 'Completed' },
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
  if (filter === 'completed') return status === 'completed'
  if (status === 'completed' || status === 'archived') return false
  if (filter === 'active') return true // existing saved links
  if (!work) return false
  const caughtUp = status === 'active' && (work.tasks > 0
    ? work.openTasks === 0 && work.assigned <= work.progress
    : work.objectiveCount > 0 && work.completedCount === work.objectiveCount)
  if (caughtUp) return filter === 'caught-up'
  if (work.assigned > work.progress) return filter === 'new'
  return filter === 'progress' && work.progress > 0
}
