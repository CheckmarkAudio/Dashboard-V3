import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Star, X } from 'lucide-react'
import { useToast } from '../Toast'
import { completeAssignedTask } from '../../lib/queries/assignments'
import { adminTaskKeys } from '../../lib/queries/adminTasks'
import { formatDueShort } from './shared'

export function useTaskCompletion() {
  const client = useQueryClient()
  const { toast } = useToast()
  return useMutation({
    mutationFn: (task: { id: string; is_completed: boolean }) =>
      completeAssignedTask(task.id, !task.is_completed),
    onSuccess: result => toast(result.is_completed ? 'Completed by you' : 'Task reopened', 'success'),
    onError: error => toast(error.message, 'error'),
    onSettled: async () => {
      await Promise.all([['projects'], ['assigned-tasks'], ['team-assigned-tasks'], ['studio-assigned-tasks'], adminTaskKeys.all]
        .map(queryKey => client.invalidateQueries({ queryKey })))
    },
  })
}

export type TaskOptions = { is_required: boolean; due_date: string | null }
export function TaskShortcuts({ task, save }: {
  task: TaskOptions & { title: string }
  save: (patch: Partial<TaskOptions>) => Promise<unknown>
}) {
  const { toast } = useToast()
  const change = useMutation({ mutationFn: save, onError: error => toast(error.message, 'error') })
  const pill = 'inline-flex items-center gap-1.5 min-h-9 rounded-full px-3 border font-semibold text-xs focus-ring hover:border-gold'
  return <div className="flex flex-wrap items-center gap-2 mt-2" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
    <button type="button" className={pill + (task.is_required ? ' bg-gold text-black border-gold' : ' border-border text-text')}
      aria-label={'Priority: ' + task.title} aria-pressed={task.is_required} disabled={change.isPending}
      onClick={() => change.mutate({ is_required: !task.is_required })}>
      <Star size={15} fill={task.is_required ? 'currentColor' : 'none'} /> Priority
    </button>
    <label className={pill + ' relative border-border text-text focus-within:ring-2 focus-within:ring-gold'}>
      <CalendarDays size={15}/> {formatDueShort(task.due_date) || 'Add date'}
      <input type="date" aria-label={'Due date: ' + task.title} value={task.due_date ?? ''}
        disabled={change.isPending} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        onClick={e => { try { e.currentTarget.showPicker?.() } catch { /* Native input remains focusable. */ } }}
        onChange={e => change.mutate({ due_date: e.target.value || null })} />
    </label>
    {task.due_date && <button type="button" className="p-2 rounded-full hover:bg-surface-alt focus-ring"
      aria-label={'Clear due date: ' + task.title} disabled={change.isPending}
      onClick={() => change.mutate({ due_date: null })}><X size={16}/></button>}
  </div>
}
