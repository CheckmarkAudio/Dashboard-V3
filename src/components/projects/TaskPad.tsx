import { useState, type ReactNode } from 'react'
import type { ProjectTask } from '../../lib/queries/projects'
import './TaskPad.css'

export function TaskPad({ tasks, renderRow, composer }: {
  tasks: ProjectTask[]
  renderRow: (task: ProjectTask) => ReactNode
  composer: ReactNode
}) {
  const [filter, setFilter] = useState<'Open' | 'Completed' | 'All'>('Open')
  const open = tasks.filter(t => !t.is_completed).length
  const visible = tasks.filter(t => filter === 'All' || t.is_completed === (filter === 'Completed'))
  return <section className="task-pad" aria-label="Task notepad">
    <div className="task-pad-bar" role="group" aria-label="Show tasks">
      {(['Open','Completed','All'] as const).map(f =>
        <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
          {f} <span>{f === 'All' ? tasks.length : f === 'Open' ? open : tasks.length-open}</span>
        </button>)}
    </div>
    <div className="task-pad-paper">
      {visible.map(renderRow)}
      {!visible.length && <p className="task-pad-empty">{filter === 'Completed' ? 'No completed tasks' : open === 0 && tasks.length ? 'All caught up' : 'No tasks yet'}</p>}
    </div>
    {composer && <div className="task-pad-compose">{composer}</div>}
  </section>
}
