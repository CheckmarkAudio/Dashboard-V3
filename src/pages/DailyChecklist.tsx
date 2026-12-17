import { useSavedTab } from '../hooks/useSavedTab'
import { useQuery } from '@tanstack/react-query'
import { fetchMemberAssignedTasks } from '../lib/queries/assignments'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import QuickTask from '../components/tasks/QuickTask'
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  FolderKanban,
  LayoutGrid,
  ListChecks,
  LockKeyhole,
  MonitorCog,
  Users,
} from 'lucide-react'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useAuth } from '../contexts/AuthContext'
import { Button, PageHeader } from '../components/ui'
import { ProjectTasksPane } from './Projects'
import MyTasksCard from '../components/tasks/MyTasksCard'
import PrivateTasks from '../components/tasks/PrivateTasks'
import {
  StudioAssignedTasksCard,
  TeamAssignedTasksCard,
} from '../components/tasks/AssignedTaskBoards'
import WorkspacePanel from '../components/dashboard/WorkspacePanel'
import { TASKS_WIDGET_DEFINITIONS } from '../components/dashboard/widgetRegistry'
import { useMediaQuery } from '../hooks/useDesktopWorkspace'
import './DailyChecklist.css'

/**
 * Tasks page — `/daily`
 *
 * Worker-obviousness pass — starts on My Tasks, then lets the user
 * switch into secondary contexts from a sidebar. The old WorkspacePanel
 * rendered every task widget as equal-weight columns; that layout remains
 * available as a page-level Widget View toggle.
 *
 * File name stays `DailyChecklist` for backward compat with route
 * mapping; the page title stays 'Tasks'.
 */
type TaskPaneId = 'projects' | 'my_tasks' | 'team_tasks' | 'studio_tasks' | 'private'
type TaskViewMode = 'focused' | 'widgets'

const TASK_PANES = [
  { key: 'my_tasks', title: 'My Tasks', icon: ListChecks },
  { key: 'private', title: 'Private Tasks', icon: LockKeyhole },
  { key: 'projects', title: 'Project Tasks', icon: FolderKanban },
  { key: 'team_tasks', title: 'Team Tasks', icon: Users },
  { key: 'studio_tasks', title: 'Studio Tasks', icon: MonitorCog },
] as const
const TASK_SIZES = ['Compact', 'Standard', 'Focus in'] as const
const DEFAULT_TASK_PANE = TASK_PANES[0]!

function renderTaskPane(paneId: TaskPaneId): ReactNode {
  switch (paneId) {
    case 'private': return <PrivateTasks />
    case 'projects': return <ProjectTasksPane />
    case 'team_tasks':
      return <TeamAssignedTasksCard />
    case 'studio_tasks':
      return <StudioAssignedTasksCard />
    case 'my_tasks':
    default:
      return <MyTasksCard embedded />
  }
}

function TaskProgress({ id }: { id: string }) {
  const { data } = useQuery({
    queryKey: ['assigned-tasks', id],
    queryFn: () => fetchMemberAssignedTasks(id, { includeCompleted:true }),
    refetchInterval: 60000,
  })
  if (!data) return null
  const done = data.filter(task => task.is_completed).length
  return <div className="desk-counts">
    <span>My tasks <strong>{done}/{data.length}</strong></span>
    <progress aria-label="My tasks complete" max={data.length || 1} value={done}/>
    <span>Open <strong>{data.length - done}</strong></span>
  </div>
}

export default function DailyChecklist() {
  useDocumentTitle('Tasks - Checkmark Workspace')
  const { profile, appRole } = useAuth()
  const location = useLocation()
  const [activePaneId, setActivePaneId] = useSavedTab<TaskPaneId>('daily','my_tasks',TASK_PANES.map(p=>p.key), location.state?.myTasks ? 'my_tasks' : undefined)
  const [viewMode, setViewMode] = useState<TaskViewMode>('focused')
  useEffect(() => {
    if (location.state?.myTasks) {
      setActivePaneId('my_tasks')
      setViewMode('focused')
    }
  }, [location.key])
  const activePane = useMemo(
    () => TASK_PANES.find((pane) => pane.key === activePaneId) ?? DEFAULT_TASK_PANE,
    [activePaneId],
  )
  const [size, setSize] = useSavedTab<typeof TASK_SIZES[number]>('task-size', 'Standard', TASK_SIZES)
  const wide = useMediaQuery('(min-width: 1100px)')
  const [collapsed, setCollapsed] = useState(false)

  if (viewMode === 'widgets') return (
    <div className="portal-task-page space-y-5">
      <div>
        <PageHeader icon={ListChecks} title="Tasks" actions={
          <Button variant="secondary" onClick={() => setViewMode('focused')} iconLeft={<ListChecks size={16} />}>
            Main View
          </Button>
        } />
      </div>
      <WorkspacePanel role={appRole} userId={profile?.id ?? 'guest'} scope="member_tasks"
        definitions={TASKS_WIDGET_DEFINITIONS} controlsDescription="" showControls={false} />
    </div>
  )

  return (
    <div className="portal-task-page task-desk" data-size={size}>
      <aside className={wide && collapsed ? 'workbench-project-rail' : 'workbench-project-tools'} aria-label="Task sections">
        <header>
          <h1>Tasks</h1>
          {wide && <button type="button" aria-label={collapsed ? 'Expand task tools' : 'Collapse task tools'}
            onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <ChevronRight size={18}/> : <ChevronLeft size={18}/>}
          </button>}
        </header>
        {profile?.id && <TaskProgress id={profile.id} />}
        <nav aria-label="Task lists">
          {TASK_PANES.map(({ key, title, icon: Icon }) => (
            <button key={key} type="button" aria-label={title} title={title}
              aria-current={activePane.key === key ? 'page' : undefined} onClick={() => setActivePaneId(key)}>
              <Icon size={16}/><span>{title}</span>
            </button>
          ))}
          <button type="button" title="Widget View" aria-label="Widget View" onClick={() => setViewMode('widgets')}>
            <LayoutGrid size={16}/><span>Widget View</span>
          </button>
        </nav>
      </aside>
      <section className="task-sheet bg-surface" aria-label={activePane.title}>
        <header>
          <h2>{activePane.title}</h2>
          <div role="group" aria-label="Task size">
            {TASK_SIZES.map(option => (
              <button type="button" key={option} aria-pressed={option === size} aria-label={option}
                title={option} onClick={() => setSize(option)}>
                {option === 'Focus in' && <ZoomIn size={15}/>}
                <span>{option}</span>
              </button>
            ))}
          </div>
        </header>
        {activePane.key !== 'my_tasks' && activePane.key !== 'private' && (
          <div className="px-4 pt-3">
            <QuickTask/>
            <p className="mt-1 text-xs text-text-muted">Adds to My Tasks and Team Tasks</p>
          </div>
        )}
        <div className="task-list-body">{renderTaskPane(activePane.key)}</div>
      </section>
    </div>
  )
}
