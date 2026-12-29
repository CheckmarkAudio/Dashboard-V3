import './TaskActions.css'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, ChevronDown, Folder, Flame, Trash2, X } from 'lucide-react'
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useToast } from '../Toast'
import { completeAssignedTask } from '../../lib/queries/assignments'
import { adminTaskKeys } from '../../lib/queries/adminTasks'
import { taskToday } from '../../lib/taskDates'
import { dueReason } from '../../lib/today'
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

export type TaskOptions = { is_required: boolean; due_date: string | null; start_date?: string | null }

// Only a newly created row auto-closes. Explicitly opened controls stay put.
export function TaskActions({ task, children, onDelete, title = 'Priority, dates and project' }: {
  title?: string
  onDelete?: () => void
  task: TaskOptions & { title: string; created_at: string; project_id?: string | null }
  children: ReactNode
}) {
  const id = useId()
  const deadline = Date.parse(task.created_at) + 6000
  const [mode, setMode] = useState<'auto' | 'hover' | 'open' | 'closed'>(() => {
    const remaining = deadline - Date.now()
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches && remaining > 0 && remaining <= 6000 ? 'auto' : 'closed'
  })
  const root = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState(false)
  const expanded = mode !== 'closed'
  useEffect(() => {
    if (mode === 'open') return
    if (hover && mode !== 'closed') return
    if (!hover && mode === 'closed') return
    const delay = hover ? 400 : mode === 'auto' ? Math.max(800, deadline - Date.now()) : 800
    const timer = window.setTimeout(() => setMode(hover ? 'hover' : 'closed'), delay)
    return () => window.clearTimeout(timer)
  }, [deadline, mode, hover])

  useLayoutEffect(() => {
    const anchor = root.current
    const box = menu.current
    if (!expanded || !anchor || !box) return
    if (typeof box.showPopover === 'function') box.showPopover()
    else box.style.display = 'block'
    function place() {
      if (!anchor || !box) return
      const rect = anchor.getBoundingClientRect()
      const h = box.offsetHeight
      const above = rect.bottom + h + 12 > window.innerHeight && rect.top > h + 12
      box.style.left = Math.max(8, Math.min(rect.right - box.offsetWidth, window.innerWidth - box.offsetWidth - 8)) + 'px'
      box.style.top = Math.max(8, above ? rect.top - h - 4 : Math.min(rect.bottom + 4, window.innerHeight - h - 8)) + 'px'
    }
    function dismiss(event: Event) {
      if (!anchor?.contains(event.target as Node)) { setHover(false); setMode('closed') }
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && box && getComputedStyle(box).visibility !== 'hidden') {
        setHover(false)
        setMode('closed')
        anchor?.querySelector('button')?.focus()
      }
    }
    place()
    const resize = new ResizeObserver(place)
    resize.observe(box)
    window.addEventListener('resize', place)
    document.addEventListener('scroll', place, true)
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('keydown', escape, true)
    return () => {
      resize.disconnect()
      window.removeEventListener('resize', place)
      document.removeEventListener('scroll', place, true)
      document.removeEventListener('pointerdown', dismiss, true)
      document.removeEventListener('keydown', escape, true)
      if (typeof box.hidePopover === 'function') box.hidePopover()
      else box.style.display = 'none'
    }
  }, [expanded])
  return <div ref={root} className="min-w-0" onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}
    onPointerEnter={e => { if (e.pointerType === 'mouse') setHover(true) }}
    onPointerLeave={() => setHover(false)}>
    <button type="button" aria-expanded={expanded} aria-controls={id}
      aria-label={'Quick actions: ' + task.title} title={title}
      className="inline-flex items-center gap-1 rounded-lg px-1 min-h-7 pointer-coarse:min-h-10 text-xs text-text-muted hover:bg-surface-hover focus-ring"
      onClick={() => { setHover(false); setMode(expanded ? 'closed' : 'open') }}>
      <ChevronDown size={16} className={'motion-safe:transition-transform ' + (expanded ? 'rotate-180' : '')}/>
      {task.is_required && <Flame size={13} fill="currentColor" aria-label="Priority"/>}
      {task.due_date && <span className={task.due_date<taskToday()?'task-overdue':''}>{task.due_date<taskToday()?dueReason(task.due_date,taskToday()):formatDueShort(task.due_date)}</span>}
      {task.project_id && <Folder size={14} aria-label="In project"/>}
    </button>
    <div id={id} ref={menu} popover="manual" data-expanded={expanded} className="task-action-popover"
      onFocusCapture={() => setMode('open')} onPointerDownCapture={() => setMode('open')}>
      <div className="flex flex-wrap items-center gap-1">
        {children}
        {onDelete && (
          <button type="button" className="task-delete-action flex items-center justify-center gap-2 w-full min-h-11 rounded-lg bg-rose-50 text-rose-800 text-sm font-semibold focus-ring"
            onClick={() => { setHover(false); setMode('closed'); onDelete() }}>
            <Trash2 size={16} aria-hidden="true"/> Delete task
          </button>
        )}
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
      <Flame size={15} fill={task.is_required ? 'currentColor' : 'none'} /> Priority
    </button>
    {(['start_date', 'due_date'] as const).map(field => {
      if (!(field in task)) return null
      const start = field === 'start_date'
      const name = start ? 'Flamet' : 'Due'
      return <Fragment key={field}>
        <label className={pill + ' relative border-border text-text focus-within:ring-2 focus-within:ring-gold'}>
          <CalendarDays size={15}/> {name} {formatDueShort(task[field])}
          <input type="date" aria-label={name + ' date: ' + task.title} value={task[field] ?? ''}
            min={start ? undefined : task.start_date ?? undefined} max={start ? task.due_date ?? undefined : undefined}
            disabled={change.isPending} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            onClick={e => { try { e.currentTarget.showPicker?.() } catch { /* Native input remains focusable. */ } }}
            onChange={e => change.mutate({ [field]: e.target.value || null })} />
        </label>
        {task[field] && <button type="button" className="p-2 rounded-full hover:bg-surface-alt focus-ring"
          aria-label={'Clear ' + name.toLowerCase() + ' date: ' + task.title} disabled={change.isPending}
          onClick={() => change.mutate({ [field]: null })}><X size={16}/></button>}
      </Fragment>
    })}
  </div>
}
