import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, ChevronDown, Folder, Star, X } from 'lucide-react'
import { useEffect, useId, useState, type ReactNode } from 'react'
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

// Only a newly created row auto-closes. Explicitly opened controls stay put.
export function TaskActions({ task, children }: {
  task: TaskOptions & { title: string; created_at: string; project_id?: string | null }
  children: ReactNode
}) {
  const id = useId()
  const deadline = Date.parse(task.created_at) + 6000
  const [mode, setMode] = useState<'auto' | 'open' | 'closed'>(() => {
    const remaining = deadline - Date.now()
    return remaining > 0 && remaining <= 6000 ? 'auto' : 'closed'
  })
  const [hover, setHover] = useState(false)
  useEffect(() => {
    if (mode !== 'auto' || hover) return
    const timer = window.setTimeout(() => setMode('closed'), Math.max(500, deadline - Date.now()))
    return () => window.clearTimeout(timer)
  }, [deadline, mode, hover])
  const expanded = mode !== 'closed'
  return <div className="min-w-0" onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
    <button type="button" aria-expanded={expanded} aria-controls={id}
      aria-label={'Quick actions: ' + task.title} title="Priority, due date and project"
      className="inline-flex items-center gap-1 rounded-lg px-1 min-h-7 pointer-coarse:min-h-10 text-xs text-text-muted hover:bg-surface-hover focus-ring"
      onClick={() => setMode(expanded ? 'closed' : 'open')}>
      <ChevronDown size={16} className={'motion-safe:transition-transform ' + (expanded ? 'rotate-180' : '')}/>
      {task.is_required && <Star size={13} fill="currentColor" aria-label="Priority"/>}
      {task.due_date && <span>{formatDueShort(task.due_date)}</span>}
      {task.project_id && <Folder size={14} aria-label="In project"/>}
    </button>
    <div id={id} inert={!expanded}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      onFocusCapture={() => setMode('open')} onPointerDownCapture={() => setMode('open')}
      className={'grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-200 ' +
        (expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
      <div className="overflow-hidden min-h-0">
        <div className="flex flex-wrap items-center gap-1 p-1">{children}</div>
      </div>
    </div>
  </div>
}
export function TaskShortcuts({ task, save }: {
  task: TaskOptions & { title: string }
  save: (patch: Partial<TaskOptions>) => Promise<unknown>
}) {
  const { toast } = useToast()
  const change = useMutation({ mutationFn: save, onError: error => toast(error.message, 'error') })
  const pill = 'inline-flex items-center gap-1 min-h-7 pointer-coarse:min-h-10 rounded-full px-2 border font-semibold text-xs focus-ring hover:border-gold'
  return <div className="flex flex-wrap items-center gap-1" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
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
