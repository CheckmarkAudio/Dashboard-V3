import { TaskCategoryProvider, TaskCategoryButton, useTaskCategories } from '../components/tasks/PhoneTaskCategories'
import { useMemberRequests } from '../hooks/useMemberRequests'
import { useTaskToday } from '../hooks/useTaskToday'
import { isScheduled } from '../lib/taskDates'
import { useSavedTab } from '../hooks/useSavedTab'
import { useQuery } from '@tanstack/react-query'
import { fetchMemberAssignedTasks } from '../lib/queries/assignments'
import { flushSync } from 'react-dom'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import ShoppingLists from '../components/tasks/ShoppingLists'
import WatchList from '../components/tasks/WatchList'
import QuickTask from '../components/tasks/QuickTask'
import {
  ArrowDown, ArrowUp, ChevronDown, ChevronLeft, Plus, SlidersHorizontal, X,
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
const TASK_VISIBILITY = ['All', 'Public', 'Private'] as const
type TaskVisibility = typeof TASK_VISIBILITY[number]
const DEFAULT_TASK_PANE = TASK_PANES[0]!

type GroupName = Exclude<TaskVisibility, 'All'>

function MyTaskGroups({ phone, visibility }: { phone: boolean; visibility: TaskVisibility }) {
  const [first, setFirst] = useSavedTab<GroupName>('phone-first-task-group', 'Public', ['Public', 'Private'])
  const groups = useRef<HTMLDivElement>(null)
  const order: GroupName[] = phone && first === 'Private' ? ['Private', 'Public'] : ['Public', 'Private']

  function swap() {
    flushSync(() => setFirst(first === 'Public' ? 'Private' : 'Public'))
    // A long first list can put the second heading several screens down.
    groups.current?.closest('main')?.scrollTo({ top: 0 })
  }

  return (
    <div ref={groups} className="my-task-columns">
      {order.map((name, index) => (
        <TaskGroup key={name} name={name} phone={phone} visibility={visibility}
          onSwap={phone && visibility === 'All' ? swap : undefined} first={index === 0}>
          {name === 'Public' ? <MyTasksCard embedded startWithAllSources /> : <PrivateTasks compact={phone} />}
        </TaskGroup>
      ))}
    </div>
  )
}

function TaskGroup({ name, visibility, phone, children, onSwap, first }: {
  name: GroupName
  onSwap?: () => void
  first: boolean
  visibility: TaskVisibility
  phone: boolean
  children: ReactNode
}) {
  const { profile, isAdmin } = useAuth()
  const [panel, setPanel] = useState<'add' | 'filters' | null>(null)
  const group = useRef<HTMLElement>(null)
  const Icon = name === 'Private' ? LockKeyhole : Users
  function toggleEntry() {
    if (panel === 'add') return setPanel(null)
    // Focus within the tap so iOS can open the keyboard. Keep both drafts mounted.
    flushSync(() => setPanel('add'))
    group.current?.querySelector<HTMLInputElement>('form input')?.focus({ preventScroll: true })
  }
  const label = <><Icon size={16} aria-hidden="true"/> {name}</>
  const moveLabel = 'Move ' + name + ' ' + (first ? 'below' : 'above') + ' ' + (name === 'Public' ? 'Private' : 'Public')
  const heading = <h3>{onSwap ? (
    <button className="phone-group-order focus-ring" type="button" onClick={onSwap} aria-label={moveLabel} title={moveLabel}>
      {label}
      {first ? <ArrowDown size={16} aria-hidden="true"/> : <ArrowUp size={16} aria-hidden="true"/>}
    </button>
  ) : label}</h3>
  return (
    <section ref={group} aria-label={name} hidden={visibility !== 'All' && visibility !== name}
      data-panel={phone ? panel ?? 'closed' : undefined}>
      {phone ? <div className="phone-task-group">
        {heading}
        {profile?.id && <TaskProgress id={profile.id} visibility={name}/>}
        {name === 'Public' && <button type="button" className="focus-ring" aria-label="Public task filters"
          aria-expanded={panel === 'filters'} onClick={() => setPanel(panel === 'filters' ? null : 'filters')}>
          <SlidersHorizontal size={18}/>
        </button>}
        <button type="button" className="focus-ring phone-task-add" aria-expanded={panel === 'add'}
          aria-label={panel === 'add' ? 'Close ' + name.toLowerCase() + ' task form' : name==='Private' ? 'Add private reminder' : isAdmin ? 'Add team task' : 'Request team task'}
          onClick={toggleEntry}>
          {panel === 'add' ? <><X size={16}/>Close</> : <><Plus size={16}/>{name==='Private' ? 'Reminder' : isAdmin ? 'Add' : 'Request'}</>}
        </button>
      </div> : heading}
      {children}
    </section>
  )
}

function renderTaskPane(paneId: Exclude<TaskPaneId, 'projects'>, showSchedule: boolean, visibility: TaskVisibility, phone: boolean): ReactNode {
  switch (paneId) {
    case 'shopping': return <ShoppingLists />
    case 'watch': return <WatchList />
    case 'team_tasks':
      return <TeamAssignedTasksCard key={String(showSchedule)} showSchedule={showSchedule} />
    case 'studio_tasks':
      return <StudioAssignedTasksCard />
    case 'my_tasks':
    default:
      return <MyTaskGroups phone={phone} visibility={visibility} />
  }
}

function useTaskLists(id: string, poll = false) {
  const { data } = useQuery({
    queryKey: ['assigned-tasks', id],
    queryFn: () => fetchMemberAssignedTasks(id, { includeCompleted:true }),
    // MyTasksCard already refreshes the phone list. Only the standalone sidebar needs its own timer.
    refetchInterval: poll ? 60000 : false,
  })
  const { data: personal } = usePrivateTasks(id)
  return { data, personal }
}

function PhoneCategoryMenu({ id, visibility }: { id: string; visibility: TaskVisibility }) {
  const { data, personal } = useTaskLists(id)
  const rows = [
    ...(visibility === 'Private' ? [] : data ?? []).map(task => ({ key: 'public:' + task.id, title: task.title, done: task.is_completed })),
    ...(visibility === 'Public' ? [] : personal ?? []).map(task => ({ key: 'private:' + task.id, title: task.title, done: task.is_completed })),
  ]
  return <TaskCategoryButton rows={rows} />
}

function PhoneListTitle({ title }: { title: string }) {
  const categories = useTaskCategories()
  return <h1>{categories?.selected?.name ?? title}</h1>
}

function TaskProgress({ id, visibility = 'All' }: { id: string; visibility?: TaskVisibility }) {
  const { data, personal } = useTaskLists(id, visibility === 'All')
  const categories = useTaskCategories()
  const {waiting,requests,moves}=useMemberRequests(id)
  const today = useTaskToday()
  const shared = visibility === 'Private' ? [] : data?.filter(task => (task.is_completed || task.can_complete && !waiting.has(task.id)) && !isScheduled(task, today) && (!categories || categories.matches('public:' + task.id)))
  const privateTasks = visibility === 'Public' ? [] : personal?.filter(task => !categories || categories.matches('private:' + task.id))
  if (!shared || !privateTasks || !moves.isSuccess || !requests.isSuccess) return null
  const tasks = [...shared, ...privateTasks]
  const total = tasks.length
  const done = tasks.filter(task => task.is_completed).length
  if (visibility !== 'All') return <span className="phone-open-count"
    title={done + ' of ' + total + ' completed'}>{total - done} open</span>
  return <div className="desk-counts">
    <span>Completed <strong>{done}/{total}</strong></span>
    <progress aria-label="My tasks complete" max={total || 1} value={done}/>
    <span>Open <strong>{total - done}</strong></span>
  </div>
}

export default function DailyChecklist() {
  useDocumentTitle('Tasks - Checkmark Workspace')
  const { profile, appRole, isAdmin } = useAuth()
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
  const [phoneVisibility, setPhoneVisibility] = useSavedTab<TaskVisibility>('phone-task-visibility', 'All', TASK_VISIBILITY,new URLSearchParams(location.search).get('view')==='all'?'All':undefined)
  const visibility=phone ? phoneVisibility : 'All'
  const wide = useMediaQuery('(min-width: 1100px)')
  const [collapsed, setCollapsed] = useState(false)

  const sizePicker = (
    <label className="phone-choice phone-type-size">Aa<ChevronDown size={15} aria-hidden="true"/>
      <select aria-label="Task text size" value={size} onChange={event => setSize(event.target.value as typeof size)}>
        {TASK_SIZES.map(option => <option key={option}>{option}</option>)}
      </select>
    </label>
  )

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
    <TaskCategoryProvider key={profile?.id+location.key} startAll={new URLSearchParams(location.search).get('view')==='all'} owner={profile?.id ?? 'guest'} enabled={!!profile && phone && activePane.key === 'my_tasks'}>
    <div className="portal-task-page task-desk" data-size={size}>
      {phone ? <div className="phone-task-controls">
        <Link to="/daily?view=today" className="today-return focus-ring">← Today</Link>
        <div className="phone-title-row">
          <div className="phone-choice">
            <PhoneListTitle title={activePane.title}/><ChevronDown size={21} aria-hidden="true"/>
            <select aria-label="Task list" value={activePaneId} onChange={event => setActivePaneId(event.target.value as TaskPaneId)}>
              {TASK_PANES.map(pane => <option key={pane.key} value={pane.key}>{pane.label}</option>)}
            </select>
          </div>
          {activePane.key === 'my_tasks' && profile?.id && <PhoneCategoryMenu id={profile.id} visibility={visibility}/>}
          {activePane.key === 'my_tasks' && <label className="phone-choice phone-task-visibility">
            {visibility==='All'?'Both':visibility}<ChevronDown size={15} aria-hidden="true"/>
            <select aria-label="Filter tasks by visibility" value={visibility}
              onChange={event => setPhoneVisibility(event.target.value as TaskVisibility)}>
              {TASK_VISIBILITY.map(option => <option key={option} value={option}>{option==='All'?'Both lists':option}</option>)}
            </select>
          </label>}
          {sizePicker}
        </div>
      </div> : <aside className={wide && collapsed ? 'workbench-project-rail' : 'workbench-project-tools'} aria-label="Task sections">
        <header>
          <h1><Link className="focus-ring" to="/daily?view=today">← Today</Link></h1>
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
        {activePane.key === 'projects' ? (
          <ProjectTasksPane sizePicker={phone ? null : sizePicker} />
        ) : <>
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
          {activePane.key==='team_tasks' && (
            <div className="px-4 pt-3">
              <QuickTask/>
              <p className="mt-1 text-xs text-text-muted">{isAdmin ? 'Adds to My Tasks and Team Tasks' : 'Team tasks need admin approval.'}</p>
            </div>
          )}
          <div className="task-list-body">{renderTaskPane(activePane.key, showSchedule, visibility, phone)}</div>
        </>}
      </section>
    </div>
    </TaskCategoryProvider>
  )
}
