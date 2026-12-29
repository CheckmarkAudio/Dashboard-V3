import { useMemo, useState } from 'react'
import { useTaskToday } from '../../hooks/useTaskToday'
import { isScheduled, validTaskDates } from '../../lib/taskDates'
import type { AssignedTask } from '../../types/assignments'

type View = 'active' | 'scheduled' | 'all'

export function useTaskSchedule(data?: AssignedTask[], initial: View = 'active') {
  const today = useTaskToday()
  const [selected, setView] = useState<View>(initial)
  const upcoming = useMemo(() => (data ?? []).filter(task => isScheduled(task, today)), [data, today])
  const count = upcoming.length
  const view = count ? selected : 'active'
  const tasks = useMemo(() => {
    if (view === 'scheduled') return upcoming
    if (view === 'all') return data ?? []
    return (data ?? []).filter(task => !isScheduled(task, today))
  }, [view, upcoming, data, today])
  const nextStart = upcoming.reduce<string | null>((next, task) =>
    !next || task.start_date! < next ? task.start_date! : next, null)
  return { count, view, tasks, today, setView, nextStart }
}

export function TaskScheduleTabs({ schedule }: { schedule: ReturnType<typeof useTaskSchedule> }) {
  if (!schedule.count) return null
  const choices = [['active', 'Active'], ['scheduled', 'Scheduled (' + schedule.count + ')'], ['all', 'All dates']] as const
  return (
    <div role="group" aria-label="Task dates" className="flex flex-wrap gap-1 px-2 mb-2 shrink-0">
      {choices.map(([value, label]) =>
        <button key={value} type="button" aria-pressed={schedule.view === value}
          onClick={() => schedule.setView(value)}
          className={'focus-ring rounded-lg px-2 py-1.5 text-xs font-semibold ' +
            (schedule.view === value ? 'bg-gold/15 text-gold ring-1 ring-gold/40' : 'text-text-muted hover:bg-surface-alt')}>
          {label}
        </button>,
      )}
    </div>
  )
}

type DateFields = {
  startDate: string
  dueDate: string
  onStart: (value: string) => void
  onDue: (value: string) => void
}

export function TaskDates({ startDate, dueDate, onStart, onDue }: DateFields) {
  const invalid = !validTaskDates(startDate, dueDate)
  const input = 'mt-1 block w-full min-w-0 rounded-lg border border-border bg-surface px-2 py-2 text-[13px] text-text focus-ring'
  return (
    <div className="col-span-full min-w-0">
      <div className="task-date-fields grid grid-cols-2 max-[379px]:grid-cols-1 gap-2 text-xs font-semibold text-text-muted">
        <label className="min-w-0">Start date (optional)
          <input type="date" className={input} value={startDate} max={dueDate || undefined}
            aria-invalid={invalid} onChange={event => onStart(event.target.value)} />
        </label>
        <label className="min-w-0">Due date (optional)
          <input type="date" className={input} value={dueDate} min={startDate || undefined}
            aria-invalid={invalid} onChange={event => onDue(event.target.value)} />
        </label>
      </div>
      {invalid
        ? <p className="mt-1 text-xs text-rose-400" role="alert">The start date must be on or before the due date.</p>
        : <p className="mt-1 text-xs text-text-muted">Starts immediately unless scheduled. Dates use Mountain time.</p>}
    </div>
  )
}
