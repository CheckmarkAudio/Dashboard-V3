import { useTaskToday } from '../hooks/useTaskToday'
import { isScheduled } from '../lib/taskDates'
import { useSavedTab } from '../hooks/useSavedTab'
import { useQuery } from '@tanstack/react-query'
import { fetchMemberAssignedTasks } from '../lib/queries/assignments'
import { useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import ShoppingLists from '../components/tasks/ShoppingLists'
import WatchList from '../components/tasks/WatchList'
import QuickTask from '../components/tasks/QuickTask'
import {
  ChevronDown, ChevronLeft,
  ChevronRight,
  ZoomIn, ShoppingCart, CirclePlay,
  FolderKanban,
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
import PrivateTasks, { usePrivateTasks } from '../components/tasks/PrivateTasks'
import {
  StudioAssignedTasksCard,
  TeamAssignedTasksCard,
} from '../components/tasks/AssignedTaskBoards'
import WorkspacePanel from '../components/dashboard/WorkspacePanel'
import { TASKS_WIDGET_DEFINITIONS } from '../components/dashboard/widgetRegistry'
import { useDesktopWorkspace, useMediaQuery } from '../hooks/useDesktopWorkspace'
import { useAppearance } from '../contexts/AppearanceContext'
import './DailyChecklist.css'

/**
 * Tasks page — `/daily`
 *
 * Worker-obviousness pass — starts on My Tasks, then lets the user
 * switch into secondary contexts from a sidebar. The old WorkspacePanel
 * rendered every task widget as equal-weight columns; that layout remains
 * available from Appearance.
 *
 * File name stays `DailyChecklist` for backward compat with route
 * mapping; the page title stays 'Tasks'.
 */
type TaskPaneId = 'projects' | 'my_tasks' | 'team_tasks' | 'studio_tasks' | 'shopping' | 'watch'

const TASK_PANES = [
  { key: 'my_tasks', title: 'My Tasks', label: 'My Tasks', section: 'Personal', icon: ListChecks },
  { key: 'projects', title: 'Projects', label: 'Projects', section: 'Shared', icon: FolderKanban },
  { key: 'team_tasks', title: 'Team', label: 'Team', section: 'Shared', icon: Users },
  { key: 'studio_tasks', title: 'Studio', label: 'Studio', section: 'Shared', icon: MonitorCog },
  { key: 'shopping', title: 'Shopping list', label: 'Shopping list', section: 'Lists', icon: ShoppingCart },
  { key: 'watch', title: 'Watch list', label: 'Watch list', section: 'Lists', icon: CirclePlay },
] as const
const TASK_SIZES = ['Compact', 'Standard', 'Focus in'] as const
const DEFAULT_TASK_PANE = TASK_PANES[0]!

function renderTaskPane(paneId: TaskPaneId, showSchedule: boolean): ReactNode {
  switch (paneId) {
    case 'shopping': return <ShoppingLists />
    case 'watch': return <WatchList />
    case 'projects': return <ProjectTasksPane />
    case 'team_tasks':
      return <TeamAssignedTasksCard key={String(showSchedule)} showSchedule={showSchedule} />
    case 'studio_tasks':
      return <StudioAssignedTasksCard />
    case 'my_tasks':
    default:
      return (
        <div className="my-task-columns">
          <section aria-label="Public">
            <h3><Users size={16}/> Public</h3>
            <MyTasksCard embedded startWithAllSources />
          </section>
          <section aria-label="Private">
            <h3><LockKeyhole size={16}/> Private</h3>
            <PrivateTasks />
          </section>
        </div>
      )
  }
}

function TaskProgress({ id }: { id: string }) {
  const { data } = useQuery({
    queryKey: ['assigned-tasks', id],
    queryFn: () => fetchMemberAssignedTasks(id, { includeCompleted:true }),
    refetchInterval: 60000,
  })
  const { data: personal } = usePrivateTasks(id)
  const today = useTaskToday()
  if (!data || !personal) return null
  const total = data.filter(task => !isScheduled(task, today)).length + personal.length
  const done = [...data, ...personal].filter(task => task.is_completed).length
  return <div className="desk-counts">
    <span>Completed <strong>{done}/{total}</strong></span>
    <progress aria-label="My tasks complete" max={total || 1} value={done}/>
    <span>Open <strong>{total - done}</strong></span>
  </div>
}

export default function DailyChecklist() {
  useDocumentTitle('Tasks - Checkmark Workspace')
  const { profile, appRole } = useAuth()
  const location = useLocation()
  const showSchedule = new URLSearchParams(location.search).get('view') === 'scheduled'
  const initialPane = showSchedule ? 'team_tasks' : 'my_tasks'
  const [activePaneId, setActivePaneId] = useState<TaskPaneId>(initialPane)
  const navigate = useNavigate()
  useEffect(() => {
    setActivePaneId(initialPane)
  }, [location.key, initialPane])
  const activePane = TASK_PANES.find(pane => pane.key === activePaneId) ?? DEFAULT_TASK_PANE
  const [size, setSize] = useSavedTab<typeof TASK_SIZES[number]>('task-size', 'Standard', TASK_SIZES)
  const { style } = useAppearance()
  const desktop = useDesktopWorkspace()
  const phone = !desktop && style !== 'classic'
  const wide = useMediaQuery('(min-width: 1100px)')
  const [collapsed, setCollapsed] = useState(false)

  if (new URLSearchParams(location.search).get('view') === 'widgets') return (
    <div className="portal-task-page space-y-5">
      <div>
        <PageHeader icon={ListChecks} title="Tasks" actions={
          <Button variant="secondary" onClick={() => navigate('/daily', {replace:true})} iconLeft={<ListChecks size={16} />}>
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
      {phone ? <div className="phone-task-controls">
        <div className="phone-title-row">
          <div className="phone-choice">
            <h1>{activePane.title}</h1><ChevronDown size={21} aria-hidden="true"/>
            <select aria-label="Task list" value={activePaneId} onChange={event => setActivePaneId(event.target.value as TaskPaneId)}>
              {TASK_PANES.map(pane => <option key={pane.key} value={pane.key}>{pane.label}</option>)}
            </select>
          </div>
          <label className="phone-choice phone-type-size">Aa<ChevronDown size={15} aria-hidden="true"/>
            <select aria-label="Task text size" value={size} onChange={event => setSize(event.target.value as typeof size)}>
              {TASK_SIZES.map(option => <option key={option}>{option}</option>)}
            </select>
          </label>
        </div>
        {activePane.key === 'my_tasks' && profile?.id && <TaskProgress id={profile.id}/>}
      </div> : <aside className={wide && collapsed ? 'workbench-project-rail' : 'workbench-project-tools'} aria-label="Task sections">
        <header>
          <h1>Tasks</h1>
          {wide && <button type="button" aria-label={collapsed ? 'Expand task tools' : 'Collapse task tools'}
            onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <ChevronRight size={18}/> : <ChevronLeft size={18}/>}
          </button>}
        </header>
        {profile?.id && <TaskProgress id={profile.id} />}
        <nav aria-label="Task lists">
          {['Personal', 'Shared', 'Lists'].map(section => (
            <div key={section} className="task-nav-group" role="group" aria-label={section}>
              {section !== 'Personal' && <span aria-hidden="true">{section}</span>}
              {TASK_PANES.filter(p => p.section === section).map(({key,label,icon:Icon}) => (
                <button key={key} type="button" aria-label={label} title={label}
                  aria-current={activePane.key === key ? 'page' : undefined} onClick={() => setActivePaneId(key)}>
                  <Icon size={16}/><span>{label}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
      </aside>}
      <section className="task-sheet bg-surface" aria-label={activePane.title}>
        {!phone && <header>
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
        </header>}
        {['projects', 'team_tasks', 'studio_tasks'].includes(activePane.key) && (
          <div className="px-4 pt-3">
            <QuickTask/>
            <p className="mt-1 text-xs text-text-muted">Adds to My Tasks and Team Tasks</p>
          </div>
        )}
        <div className="task-list-body">{renderTaskPane(activePane.key, showSchedule)}</div>
      </section>
    </div>
  )
}
