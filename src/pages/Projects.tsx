import { lazy, Suspense } from 'react'
import { flushSync } from 'react-dom'
import { useAppearance } from '../contexts/AppearanceContext'
import PrivateTasks from '../components/tasks/PrivateTasks'
import { useSavedTab } from '../hooks/useSavedTab'
import { TaskOrder } from '../components/projects/TaskOrder'
import { useWorkspaceContextMenu, copyText } from '../components/WorkspaceContextMenu'
import { webLink } from '../domain/projectTools/links'
import { TaskPad } from '../components/projects/TaskPad'
import { TaskImage, taskImage, TASK_PHOTO, readDraggedPhoto } from '../components/projects/TaskImage'
import { projectSurfaceName, projectTone } from '../components/projects/projectPresentation'
import { navigateWithTransition } from '../components/projects/navigateWithTransition'
import { useDesktopWorkspace } from '../hooks/useDesktopWorkspace'
import ProjectGalleryTools from '../components/workbench/ProjectGalleryTools'
import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent, type ReactNode, useId } from 'react'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUpRight,
  Archive,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock3,
  FileText,
  Ellipsis,
  FolderKanban,
  ImagePlus,
  Pencil,
  ListPlus,
  Plus,
  Share2,
  Trash2,
  Target,
  Users,
  X,
  LayoutGrid,
  Rows3,
} from 'lucide-react'
import { Button, EmptyState, Input, PageHeader, Textarea } from '../components/ui'
import { useToast } from '../components/Toast'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import {
  addProjectProgressNote,
  addProjectObjective,
  addProjectObjectiveTask,
  archiveProject,
  completeProjectObjective,
  completeProject,
  completeProjectTask,
  createProject,
  deleteProjectObjective,
  deleteProjectTask,
  fetchProjectCardMeta,
  fetchProjectDetail,
  fetchProjects,
  projectKeys,
  reorderProjectObjectives,
  setProjectMember,
  updateProjectDetails,
  updateProjectObjective,
  updateProjectTask,
  type Project,
  type ProjectObjective,
  type ProjectTask,
} from '../lib/queries/projects'
import './ProjectsChecklist.css'
import { useProjectToolBoard } from '../components/projects/useProjectToolBoard'
import ProjectToolsBoard from '../components/projects/ProjectToolsBoard'
import ProjectExplorer from '../components/projects/ProjectExplorer'
import ProjectInlineWorkspace from '../components/projects/ProjectInlineWorkspace'
import { fetchProjectInspo, projectMediaKeys, setProjectCover } from '../lib/queries/projectMedia'
import { ProjectArtPicker, type ArtPick } from '../components/projects/ProjectArtPicker'
import { setStoredProjectArt } from '../lib/projectArtStore'
import { useStoredProjectArt } from '../components/projects/useStoredProjectArt'
import { NewProjectTile, ProjectCard, ProjectGridSkeleton, ProjectHero, type ProjectCardModel } from '../components/projects/ProjectCard'
import { PROJECT_LIST_FILTERS, matchesProjectFilter, type ProjectListFilter } from '../components/projects/projectListFilter'
import { legacyProjectSearchRedirect, projectDetailPath, projectsListPath } from '../app/projectPaths'
import TaskDetailModal from '../components/tasks/TaskDetailModal'
import FloatingDetailModal from '../components/FloatingDetailModal'
import { fetchMemberAssignedTasks } from '../lib/queries/assignments'
import { dueReason } from '../lib/today'
import { taskToday } from '../lib/taskDates'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { memberActivityKeys } from '../lib/activity/queries'
import { emitFlywheelEvent, flywheelKeys } from '../lib/queries/flywheelEvents'

const projectTaskCachePrefixes = ['assigned-tasks', 'admin-assigned-tasks', 'team-assigned-tasks', 'studio-assigned-tasks', 'assign-page-member-tasks']
function refreshTaskSurfaces(client: QueryClient) {
  void client.invalidateQueries({queryKey: projectKeys.cardMeta([])})
  for (const prefix of projectTaskCachePrefixes) void client.invalidateQueries({ queryKey: [prefix] })
}


function timeLabel(value: string): string {
  return new Date(value).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function CreateProjectForm({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [objectives, setObjectives] = useState([''])
  const [targetDate, setTargetDate] = useState('')
  const [artPick, setArtPick] = useState<ArtPick>('auto')

  const mutation = useMutation({
    mutationFn: createProject,
    onSuccess: (project) => {
      if (artPick !== 'auto') setStoredProjectArt(project.id, artPick)
      void queryClient.invalidateQueries({ queryKey: projectKeys.all })
      navigate(projectDetailPath(project.id, searchParams))
      toast('Project created — add the first next task.', 'success')
      onClose()
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    mutation.mutate({
      title: title.trim(),
      description: description.trim(),
      targetDate,
      objectives: objectives.map((item) => item.trim()).filter(Boolean),
    })
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-gold/35 bg-gold/5 p-4 sm:p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold text-text">Create a project</h2>
          <p className="mt-1 text-xs text-text-muted">Add context, then turn the major outcomes into a checklist.</p>
        </div>
        <button type="button" onClick={onClose} className="p-2 rounded-lg text-text-muted hover:bg-surface-hover focus-ring" aria-label="Close project form">
          <X size={16} />
        </button>
      </div>
      <Input
        label="Project name"
        required
        autoFocus
        placeholder="Example: Rebuild the client portal"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <Textarea
        label="Description"
        hint="Line breaks and dashes will be preserved exactly as written."
        rows={4}
        placeholder="Website revamp and migration."
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />
      <ProjectArtPicker value={artPick} title={title} description={description} onChange={setArtPick} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-text-muted">Objective checklist</legend>
        <p className="text-xs text-text-light">Each objective becomes a checkable umbrella for its own subtasks.</p>
        {objectives.map((item, index) => (
          <div key={index} className="flex items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-xs font-bold text-gold">
              {index + 1}
            </span>
            <Input
              wrapperClassName="flex-1"
              aria-label={`Objective ${index + 1}`}
              placeholder={index === 0 ? 'Example: Improve SEO' : 'Add another objective'}
              value={item}
              onChange={(event) => setObjectives((current) => current.map((value, itemIndex) => (
                itemIndex === index ? event.target.value : value
              )))}
            />
            {objectives.length > 1 && (
              <button
                type="button"
                onClick={() => setObjectives((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                className="p-2 rounded-lg text-text-light hover:bg-red-500/10 hover:text-red-400 focus-ring"
                aria-label={`Remove objective ${index + 1}`}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        ))}
        <Button
          variant="secondary"
          size="sm"
          iconLeft={<Plus size={14} />}
          onClick={() => setObjectives((current) => [...current, ''])}
        >
          Add objective
        </Button>
      </fieldset>
      <Input
        label="Target date (optional)"
        type="date"
        value={targetDate}
        onChange={(event) => setTargetDate(event.target.value)}
      />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={mutation.isPending} disabled={!title.trim()} iconLeft={<Plus size={16} />}>
          Create project
        </Button>
      </div>
    </form>
  )
}


function ChecklistActions({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button ref={trigger} type="button" className="checklist-more focus-ring"
        aria-label={label} title="More actions" aria-expanded={open} aria-controls={open ? id : undefined}
        onClick={() => setOpen(value => !value)}>
        <Ellipsis size={18} aria-hidden="true" />
      </button>
      {open && (
        <div id={id} className="checklist-actions-row" role="group" aria-label={label}
          onKeyDown={event => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus() } }}
          onClick={event => {
            const button = (event.target as HTMLElement).closest('button')
            if (button && !button.disabled) { setOpen(false); trigger.current?.focus() }
          }}>
          {children}
        </div>
      )}
    </>
  )
}

function AddSubtaskForm({ projectId, objectiveId }: { projectId: string; objectiveId: string }) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const mutation = useMutation({
    mutationFn: addProjectObjectiveTask,
    onSuccess: () => {
      setTitle('')
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
      refreshTaskSurfaces(queryClient)
      void queryClient.invalidateQueries({ queryKey: projectKeys.list() })
      toast('Subtask added.', 'success')
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })

  if (!open) {
    return (
      <div className="checklist-add-subtask">
        <Button
          variant="secondary"
          size="sm"
          className="checklist-add-button"
          iconLeft={<ListPlus size={14} />}
          onClick={() => setOpen(true)}
        >
          Add subtask
        </Button>
      </div>
    )
  }

  return (
    <form
      className="flex flex-col gap-2 px-3 pb-3 sm:flex-row"
      onSubmit={(event) => {
        event.preventDefault()
        if (title.trim()) mutation.mutate({ projectId, objectiveId, title: title.trim() })
      }}
    >
      <Input
        wrapperClassName="flex-1"
        aria-label="New objective subtask"
        placeholder="Subtask title"
        autoFocus
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <div className="flex gap-2">
        <Button variant="ghost" onClick={() => { setOpen(false); setTitle('') }}>Cancel</Button>
        <Button
          type="submit"
          loading={mutation.isPending}
          disabled={!title.trim()}
          iconLeft={<ListPlus size={15} />}
        >
          Save subtask
        </Button>
      </div>
    </form>
  )
}

function AddObjectiveForm({
  projectId,
  onClose,
}: {
  projectId: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [title, setTitle] = useState('')
  const mutation = useMutation({
    mutationFn: addProjectObjective,
    onSuccess: () => {
      setTitle('')
      onClose()
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
      refreshTaskSurfaces(queryClient)
      toast('Objective added.', 'success')
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })

  return (
    <form
      className="flex flex-col gap-2 border-b border-gold/30 bg-gold/8 p-4 sm:flex-row"
      onSubmit={(event) => {
        event.preventDefault()
        if (title.trim()) mutation.mutate({ projectId, title: title.trim() })
      }}
    >
      <Input
        wrapperClassName="flex-1"
        aria-label="New project objective"
        autoFocus
        placeholder="Name the major objective…"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <div className="flex gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={mutation.isPending} disabled={!title.trim()} iconLeft={<Target size={15} />}>
          Save objective
        </Button>
      </div>
    </form>
  )
}

function ProjectTaskDetails({task,close}:{task:ProjectTask;close:()=>void}){
  const {profile}=useAuth()
  const mine=useQuery({
    queryKey:['assigned-tasks',profile?.id],enabled:!!profile,
    queryFn:()=>fetchMemberAssignedTasks(profile!.id,{includeCompleted:true}),
    select:tasks=>tasks.find(row=>row.id===task.id),staleTime:30000,
  })
  if (mine.data) return <TaskDetailModal task={mine.data} onClose={close}/>
  return <FloatingDetailModal title={task.title} onClose={close}>
    <p>{task.is_completed?'Completed':dueReason(task.due_date,taskToday())}</p>
    {task.hasImage && <TaskImage id={task.id}/>}
    {task.progressNotes?.map(note=><p className="mt-3" key={note.id}>{note.note}</p>)}
  </FloatingDetailModal>
}

function ProjectTaskRow({
  projectId,
  task,
  canCompleteWork,
  embedded = false,
}: {
  projectId: string
  task: ProjectTask
  canCompleteWork: boolean
  embedded?: boolean
}) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [details,setDetails]=useState(false)
  const [showNotes, setShowNotes] = useState(false)
  const notes = task.progressNotes ?? []
  const [writing, setWriting] = useState(false)
  const [editing, setEditing] = useState(false)
  const openMenu = useWorkspaceContextMenu()
  const link = webLink(task.title.split('\n').pop())
  const displayTitle = link && task.title.includes('\n') ? task.title.slice(0,task.title.lastIndexOf('\n')) : task.title
  const [editTitle, setEditTitle] = useState(task.title)
  const [note, setNote] = useState('')

  const completeMutation = useMutation({
    mutationFn: (next: boolean) => completeProjectTask(task.id, next),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
      refreshTaskSurfaces(queryClient)
      void queryClient.invalidateQueries({ queryKey: memberActivityKeys.all })
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })
  const noteMutation = useMutation({
    mutationFn: addProjectProgressNote,
    onSuccess: () => {
      setNote('')
      setShowNotes(true)
      setWriting(false)
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
      refreshTaskSurfaces(queryClient)
      void queryClient.invalidateQueries({ queryKey: projectKeys.list() })
      void queryClient.invalidateQueries({ queryKey: memberActivityKeys.all })
      toast('Progress saved.', 'success')
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })
  const editMutation = useMutation({
    mutationFn: updateProjectTask,
    onSuccess: () => {
      setEditing(false)
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
      refreshTaskSurfaces(queryClient)
      toast('Subtask updated.', 'success')
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })
  const deleteMutation = useMutation({
    mutationFn: deleteProjectTask,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
      refreshTaskSurfaces(queryClient)
      void queryClient.invalidateQueries({ queryKey: projectKeys.list() })
      toast('Subtask deleted.', 'success')
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })

  function removeTask() {
    if (window.confirm(`Delete subtask “${task.title}”? Its progress notes will remain in the project timeline.`)) deleteMutation.mutate(task.id)
  }
  return (
    <div data-project-task={task.id} id={embedded ? undefined : `task-${task.id}`} className="border-b border-border last:border-b-0 scroll-mt-28">
      {details && <ProjectTaskDetails task={task} close={()=>setDetails(false)}/>}
      {completeMutation.isPending&&<p role="status">Saving change…</p>}
      {completeMutation.isError&&<button className="underline" onClick={()=>completeMutation.mutate(!task.is_completed)}>Could not save. Retry</button>}
      {editing ? (
        <form
          className="flex flex-col gap-2 bg-surface-alt/50 p-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault()
            if (editTitle.trim()) editMutation.mutate({ taskId: task.id, title: editTitle.trim(), dueDate: task.due_date ?? undefined })
          }}
        >
          <Textarea
            rows={2}
            autoFocus
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }}
            wrapperClassName="flex-1"
            aria-label={`Edit ${task.title}`}
            value={editTitle}
            onChange={(event) => setEditTitle(event.target.value)}
          />
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => { setEditing(false); setEditTitle(task.title) }}>Cancel</Button>
            <Button type="submit" size="sm" loading={editMutation.isPending} disabled={!editTitle.trim()}>Save</Button>
          </div>
        </form>
      ) : (
      <div className="checklist-task-head" onContextMenu={event => openMenu(event, [
        {label:'Copy task', run:() => copyText(task.title)},
        {label:'Add note', run:() => setWriting(true)},
        ...(canCompleteWork ? [
          {label:task.is_completed ? 'Undo completion' : 'Complete task', disabled:completeMutation.isPending, run:() => completeMutation.mutate(!task.is_completed)},
          {label:'Edit task', run:() => { setEditTitle(task.title); setEditing(true) }},
          {label:'Delete task…', disabled:deleteMutation.isPending, danger:true, run:removeTask},
        ] : []),
      ])}>
        <button type="button" role="checkbox" aria-checked={task.is_completed}
          onClick={() => completeMutation.mutate(!task.is_completed)}
          disabled={!canCompleteWork || completeMutation.isPending}
          className="checklist-complete focus-ring"
          aria-label={`${task.is_completed ? 'Mark incomplete' : 'Complete'} subtask: ${task.title}`}
          title={!canCompleteWork ? 'Only project members can complete this task' : undefined}>
          {task.is_completed ? <CheckCircle2 size={17} aria-hidden="true" /> : <Circle size={17} aria-hidden="true" />}
        </button>
        <div className="checklist-task-content">
          <button type="button" className="checklist-task-title focus-ring text-left" data-completed={task.is_completed || undefined}
            onClick={event=>{event.currentTarget.focus({preventScroll:true});setDetails(true)}}>{displayTitle}</button>
          {link && <a href={link} rel="noreferrer" target="_blank" className="block text-sm underline break-all">{new URL(link).hostname} ↗</a>}
          <button type="button" className="checklist-note focus-ring" onClick={() => setWriting(value => !value)} aria-expanded={writing}>
            Add note
          </button>
          {task.hasImage && <TaskImage id={task.id} />}
          {notes.length > 0 && <div className="task-progress-notes">
            <button type="button" className="focus-ring" aria-expanded={showNotes} onClick={() => setShowNotes(!showNotes)}>
              <ChevronDown size={14} className={showNotes ? 'rotate-180' : ''}/>
              {notes.length} {notes.length === 1 ? 'note' : 'notes'} · {timeLabel(notes[0]!.created_at)}
            </button>
            {showNotes ? notes.map((item, index) => <div key={item.id}>
              {index > 0 && <time dateTime={item.created_at}>{timeLabel(item.created_at)}</time>}
              <p>{item.note}</p>
            </div>) : <button type="button" className="focus-ring note-preview" onClick={() => setShowNotes(true)}>{notes[0]!.note}</button>}
          </div>}
        </div>
        <ChecklistActions label={`Actions for subtask: ${task.title}`}>
          <button type="button" onClick={() => setEditing(true)}><Pencil size={14} aria-hidden="true" />Edit subtask</button>
          <button type="button" className="checklist-delete" disabled={deleteMutation.isPending} onClick={removeTask}><Trash2 size={14} aria-hidden="true" />Delete subtask</button>
        </ChecklistActions>
      </div>
      )}
      {writing && (
        <form
          className="border-t border-border bg-gold/5 p-3 sm:pl-12"
          onSubmit={(event) => {
            event.preventDefault()
            if (note.trim()) noteMutation.mutate({ projectId, taskId: task.id, note: note.trim() })
          }}
        >
          <Textarea
            autoFocus
            label={`Progress on “${task.title}”`}
            rows={3}
            placeholder="Progress note" disabled={noteMutation.isPending}
            onKeyDown={event => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return
              event.preventDefault()
              const field = event.currentTarget
              const start = field.selectionStart
              const before = field.value.slice(0,start)
              const after = field.value.slice(field.selectionEnd)
              const line = before.slice(before.lastIndexOf('\n') + 1)
              const prefix = line.trim() === '•' && !after.split('\n')[0]?.trim()
                ? before.slice(0,before.length-line.length)
                : before + (line.trim() ? '\n• ' : '• ')
              setNote(prefix + after)
              requestAnimationFrame(() => field.setSelectionRange(prefix.length,prefix.length))
            }}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setWriting(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={noteMutation.isPending} disabled={!note.trim()} iconLeft={<Check size={14} />}>
              Record progress
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

function ProjectObjectiveSection({
  projectId,
  objective,
  tasks,
  position,
  objectiveCount,
  onMove,
  onDragStart,
  onDragOver,
  onDrop,
  canCompleteWork,
}: {
  projectId: string
  objective: ProjectObjective
  tasks: ProjectTask[]
  position: number
  objectiveCount: number
  onMove: (from: number, to: number) => void
  onDragStart: () => void
  onDragOver: (event: DragEvent<HTMLElement>) => void
  onDrop: () => void
  canCompleteWork: boolean
}) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [editing, setEditing] = useState(false)
  const [editTitle, setEditTitle] = useState(objective.title)
  const completedTasks = tasks.filter((task) => task.is_completed).length
  // 2026-07-31 — director: "we do need to remove [the subtask
  // requirement] especially since not all objectives will have
  // subtasks." Was `tasks.length > 0 && completedTasks === tasks.length`
  // (blocked completion entirely until a subtask existed); `.every()`
  // is vacuously true for an empty list, so an objective with no
  // subtasks is completable immediately, while one WITH subtasks still
  // requires them all done first.
  const canComplete = tasks.every((task) => task.is_completed)
  const mutation = useMutation({
    mutationFn: (next: boolean) => completeProjectObjective(objective.id, next),
    onSuccess: (_updated, next) => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
      refreshTaskSurfaces(queryClient)
      if (next) {
        void emitFlywheelEvent({
          stage: 'production',
          source_type: 'project_objective',
          source_id: objective.id,
          metadata: { title: objective.title, project_id: projectId },
        }).then(() => {
          void queryClient.invalidateQueries({ queryKey: memberActivityKeys.all })
          void queryClient.invalidateQueries({ queryKey: flywheelKeys.all })
        })
      }
      toast(objective.is_completed ? 'Objective reopened.' : 'Objective completed.', 'success')
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })
  const editMutation = useMutation({
    mutationFn: updateProjectObjective,
    onSuccess: () => {
      setEditing(false)
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
      refreshTaskSurfaces(queryClient)
      toast('Objective updated.', 'success')
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })
  const deleteMutation = useMutation({
    mutationFn: deleteProjectObjective,
    onSuccess: (deletedTasks) => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
      refreshTaskSurfaces(queryClient)
      void queryClient.invalidateQueries({ queryKey: projectKeys.list() })
      toast(`Objective deleted${deletedTasks ? ` with ${deletedTasks} subtask${deletedTasks === 1 ? '' : 's'}` : ''}.`, 'success')
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })

  return (
    <article
      className="checklist-objective"
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      {editing ? (
        <form
          className="flex flex-col gap-2 border-b border-gold/30 bg-gold/8 p-3 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault()
            if (editTitle.trim()) editMutation.mutate({ objectiveId: objective.id, title: editTitle.trim() })
          }}
        >
          <Input
            autoFocus
            wrapperClassName="flex-1"
            aria-label={`Edit objective ${objective.title}`}
            value={editTitle}
            onChange={(event) => setEditTitle(event.target.value)}
          />
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => { setEditing(false); setEditTitle(objective.title) }}>Cancel</Button>
            <Button type="submit" size="sm" loading={editMutation.isPending} disabled={!editTitle.trim()}>Save objective</Button>
          </div>
        </form>
      ) : null}
      <header className="checklist-objective-head">
        <button
          type="button" role="checkbox" aria-checked={objective.is_completed}
          aria-label={`${objective.is_completed ? 'Reopen' : 'Complete'} objective: ${objective.title}`}
          disabled={!canCompleteWork || mutation.isPending || (!objective.is_completed && !canComplete)}
          onClick={() => mutation.mutate(!objective.is_completed)}
          className="checklist-complete focus-ring"
          title={!canCompleteWork ? 'Only project members can complete this objective' : !objective.is_completed && !canComplete ? 'Complete every subtask first' : undefined}
        >
          {objective.is_completed ? <CheckCircle2 size={20} aria-hidden="true" /> : <Circle size={20} aria-hidden="true" />}
        </button>
        <div className="checklist-objective-content" draggable onDragStart={onDragStart} title="Drag to reorder objective">
          <h3 className="checklist-objective-title" data-completed={objective.is_completed || undefined}>{objective.title}</h3>
          {tasks.length > 0 && <span className="checklist-progress">{completedTasks}/{tasks.length} subtasks</span>}
        </div>
        <ChecklistActions label={`Actions for objective: ${objective.title}`}>
          <button type="button" onClick={() => setEditing(true)}><Pencil size={14} aria-hidden="true" />Edit objective</button>
          <button type="button" onClick={() => onMove(position, position - 1)} disabled={position === 0}>
            <ChevronUp size={14} aria-hidden="true" />Move up
          </button>
          <button type="button" onClick={() => onMove(position, position + 1)} disabled={position === objectiveCount - 1}>
            <ChevronDown size={14} aria-hidden="true" />Move down
          </button>
          <button type="button" className="checklist-delete" disabled={deleteMutation.isPending} onClick={() => {
            const nestedWarning = tasks.length ? ` This will also delete its ${tasks.length} nested subtask${tasks.length === 1 ? '' : 's'}.` : ''
            if (window.confirm(`Delete objective “${objective.title}”?${nestedWarning} Progress notes will remain in the project timeline.`)) {
              deleteMutation.mutate(objective.id)
            }
          }}><Trash2 size={14} aria-hidden="true" />Delete objective</button>
        </ChecklistActions>
      </header>
      {tasks.length > 0 && (
        <div className="checklist-objective-children">
          {tasks.map((task) => (
            <ProjectTaskRow key={task.id} projectId={projectId} task={task} canCompleteWork={canCompleteWork} />
          ))}
        </div>
      )}
      {!objective.is_completed && (
        <div className="checklist-objective-children">
          <AddSubtaskForm projectId={projectId} objectiveId={objective.id} />
        </div>
      )}
    </article>
  )
}


function ProjectCoverEditor({
  project,
  teamId,
  userId,
}: {
  project: Project
  teamId: string
  userId: string
}) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const inspoQuery = useQuery({
    queryKey: projectMediaKeys.inspo(project.id),
    queryFn: () => fetchProjectInspo(project.id),
  })
  // Uploads are only offered when the media tables exist AND the projects.cover_url column came back from select('*').
  const available = inspoQuery.data?.available === true && 'cover_url' in project
  const mutation = useMutation({
    mutationFn: (file: File | null) => setProjectCover({
      projectId: project.id,
      teamId,
      userId,
      file,
      currentUrl: project.cover_url,
    }),
    onSuccess: (_project, file) => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.all })
      toast(file ? 'Cover image saved.' : 'Cover reset to default art.', 'success')
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })
  const inputRef = useRef<HTMLInputElement>(null)
  if (inspoQuery.isLoading) return null
  if (!available) return null
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-text-muted">Cover image</p>
      <p className="text-xs text-text-light">JPEG, PNG, WEBP, or GIF, up to 5 MB. Leave empty to use the default clip art.</p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="sr-only"
          disabled={mutation.isPending}
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) mutation.mutate(file)
          }}
        />
        <Button variant="secondary" size="sm" iconLeft={<ImagePlus size={14} />} loading={mutation.isPending} onClick={() => inputRef.current?.click()}>
          {project.cover_url ? 'Replace cover' : 'Upload cover'}
        </Button>
        {project.cover_url && (
          <Button variant="ghost" size="sm" disabled={mutation.isPending} onClick={() => mutation.mutate(null)}>
            Use default art
          </Button>
        )}
      </div>
    </div>
  )
}

function ProjectCoverButton({
  project,
  teamId,
  userId,
  menuItem = false,
}: {
  project: Project
  teamId: string
  userId: string
  menuItem?: boolean
}) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const inspoQuery = useQuery({
    queryKey: projectMediaKeys.inspo(project.id),
    queryFn: () => fetchProjectInspo(project.id),
  })
  // Uploads are only offered when the media tables exist AND the projects.cover_url column came back from select('*').
  const available = inspoQuery.data?.available === true && 'cover_url' in project
  const mutation = useMutation({
    mutationFn: (file: File) => setProjectCover({
      projectId: project.id,
      teamId,
      userId,
      file,
      currentUrl: project.cover_url,
    }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.all })
      toast('Cover image saved.', 'success')
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })
  const inputRef = useRef<HTMLInputElement>(null)
  if (!available) return null
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        disabled={mutation.isPending}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) mutation.mutate(file)
        }}
      />
      {menuItem ? (
        <button type="button" role="menuitem" disabled={mutation.isPending} onClick={() => inputRef.current?.click()}>
          <ImagePlus size={16} aria-hidden="true" />Change cover
        </button>
      ) : (
        <Button variant="secondary" size="sm" iconLeft={<ImagePlus size={14} />} loading={mutation.isPending} onClick={() => inputRef.current?.click()}>
          Change cover
        </Button>
      )}
    </>
  )
}

function EditProjectForm({
  project,
  userId,
  onClose,
  onArchived,
}: {
  project: Project
  userId?: string | null
  onClose: () => void
  onArchived: () => void
}) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [title, setTitle] = useState(project.title)
  const [description, setDescription] = useState(project.objective ?? '')
  const [targetDate, setTargetDate] = useState(project.target_date ?? '')
  const { storedId, setArtId } = useStoredProjectArt(project.id)
  const [artPick, setArtPick] = useState<ArtPick>(storedId ?? 'auto')
  const editMutation = useMutation({
    mutationFn: updateProjectDetails,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.all })
      toast('Project updated.', 'success')
      onClose()
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })
  const archiveMutation = useMutation({
    mutationFn: archiveProject,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.all })
      toast('Project archived.', 'success')
      onArchived()
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })

  return (
    <form
      className="rounded-xl border border-gold/35 bg-gold/5 p-4 sm:p-5 space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (title.trim()) {
          setArtId(artPick)
          editMutation.mutate({
            projectId: project.id,
            title: title.trim(),
            description: description.trim(),
            targetDate,
          })
        }
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold text-text">Edit project</h2>
          <p className="mt-1 text-xs text-text-muted">Update the project context or archive it from the active workspace.</p>
        </div>
        <button type="button" onClick={onClose} className="p-2 rounded-lg text-text-muted hover:bg-surface-hover focus-ring" aria-label="Close project editor">
          <X size={16} />
        </button>
      </div>
      <Input label="Project name" required value={title} onChange={(event) => setTitle(event.target.value)} />
      <Textarea
        label="Description"
        rows={5}
        hint="Line breaks and dashes are preserved."
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      />
      <Input label="Target date (optional)" type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} />
      <ProjectArtPicker value={artPick} title={title} description={description} onChange={setArtPick} />
      {userId && (
        <ProjectCoverEditor project={project} teamId={project.team_id} userId={userId} />
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Button
          variant="danger"
          iconLeft={<Archive size={15} />}
          loading={archiveMutation.isPending}
          onClick={() => {
            if (window.confirm(`Archive “${project.title}”? It will leave the active Projects list, but its data and history will be preserved.`)) {
              archiveMutation.mutate(project.id)
            }
          }}
        >
          Archive project
        </Button>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={editMutation.isPending} disabled={!title.trim()}>Save project</Button>
        </div>
      </div>
    </form>
  )
}

function ProjectTeam({
  projectId,
  members,
  teamMembers,
  canManage,
}: {
  projectId: string
  members: { member_id: string; display_name: string }[]
  teamMembers: { id: string; display_name: string }[]
  canManage: boolean
}) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [managing, setManaging] = useState(false)
  const memberIds = new Set(members.map((member) => member.member_id))
  const mutation = useMutation({
    mutationFn: setProjectMember,
    onSuccess: (_data, input) => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
      refreshTaskSurfaces(queryClient)
      toast(input.isMember ? 'Member added to the project.' : 'Member removed from the project.', 'success')
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface">
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-text"><Users size={16} className="text-gold" /> Project team</h2>
          <p className="mt-1 text-xs text-text-muted">Only these members can check off project work.</p>
        </div>
        {canManage && <Button variant="secondary" size="sm" onClick={() => setManaging((value) => !value)}>{managing ? 'Done' : 'Manage members'}</Button>}
      </header>
      <div className="flex flex-wrap gap-2 p-4">
        {members.map((member) => (
          <span key={member.member_id} className="rounded-full border border-border bg-surface-alt px-3 py-1.5 text-xs font-semibold text-text">
            {member.display_name}
          </span>
        ))}
      </div>
      {managing && (
        <div className="grid gap-2 border-t border-border bg-surface-alt/40 p-4 sm:grid-cols-2">
          {teamMembers.map((member) => (
            <label key={member.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-text">
              <input
                type="checkbox"
                checked={memberIds.has(member.id)}
                disabled={mutation.isPending}
                onChange={(event) => mutation.mutate({ projectId, memberId: member.id, isMember: event.target.checked })}
                className="h-4 w-4 accent-gold"
              />
              {member.display_name}
            </label>
          ))}
        </div>
      )}
    </section>
  )
}

function AddWorkspaceTask({ projectId, onCreated }: { projectId: string; onCreated?: () => void }) {
  const [title, setTitle] = useState('')
  const [image, setImage] = useState('')
  const [dropping, setDropping] = useState(false)
  const [reading, setReading] = useState(false)
  const client = useQueryClient()
  const { toast } = useToast()
  const mutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc(image ? 'add_project_task_with_image' : 'add_project_task', { p_project_id: projectId, p_title: title.trim(), ...(image ? {p_image:image} : {}) })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => { setTitle(''); setImage(''); onCreated?.(); void client.invalidateQueries({ queryKey: projectKeys.all }); refreshTaskSurfaces(client) },
    onError: (error: Error) => toast(error.message, 'error'),
  })
  const busy = reading || mutation.isPending
  async function attach(files: FileList) {
    if (busy || !files.length) return
    if (files.length > 1 || image) { toast('Attach one image per task.', 'error'); return }
    setReading(true)
    try { setImage(await taskImage(files[0]!)) }
    catch (error) { toast(error instanceof Error ? error.message : 'Could not read image.', 'error') }
    finally { setReading(false) }
  }
  return <form className={`space-y-2 py-2 ${dropping ? 'rounded-lg outline-2 outline-offset-4 outline-current bg-surface-hover' : ''}`}
    onDragOver={e => { if (e.dataTransfer.types.some(type => type === 'Files' || type === TASK_PHOTO)) { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect='copy'; setDropping(true) } }}
    onDragLeave={e => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setDropping(false) }}
    onDrop={e => {
      setDropping(false)
      const photo = readDraggedPhoto(e.dataTransfer)
      if (!photo && !e.dataTransfer.files.length) return
      e.preventDefault()
      e.stopPropagation()
      if (busy) return
      if (photo) {
        if (image) toast('Attach one image per task.', 'error')
        else setImage(photo)
      } else void attach(e.dataTransfer.files)
    }}
    onPaste={e => { if (e.clipboardData.files.length) { e.preventDefault(); void attach(e.clipboardData.files) } }}
    onSubmit={e => { e.preventDefault(); if (title.trim() && !busy) mutation.mutate() }}>
    <Textarea data-paste-image="" data-context-focus="Add task" label={dropping ? 'Drop image here' : 'New task'} rows={onCreated ? 1 : 3} value={title} disabled={mutation.isPending} placeholder="Type a task or drop a screenshot…"
      onKeyDown={event => {
        if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return
        event.preventDefault()
        if (!busy && !event.repeat && title.trim()) event.currentTarget.form?.requestSubmit()
      }}
      onChange={e => setTitle(e.target.value)} />
    <div className="flex items-center gap-3">
      {image ? <><img className="h-16 w-24 object-contain" src={image} alt="Attached screenshot"/><button type="button" disabled={busy} onClick={() => setImage('')}>Remove image</button></> :
      <label className="cursor-pointer text-sm focus-within:underline">{reading ? 'Reading…' : '+ Image'}<input className="sr-only" type="file" disabled={busy} accept="image/png,image/jpeg,image/webp" onChange={e => { if (e.target.files) void attach(e.target.files); e.target.value = '' }} /></label>}
      <Button className="ml-auto" type="submit" disabled={!title.trim() || busy} loading={mutation.isPending}>Add</Button>
    </div>
  </form>
}

export function ProjectTasksPane({ sizePicker }: { sizePicker: ReactNode }) {
  const [adding, setAdding] = useState(false)
  const rows = useRef<HTMLDivElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  function closeEditor() {
    setAdding(false)
    addButton.current?.focus({ preventScroll: true })
  }
  function toggleEditor() {
    if (adding) return closeEditor()
    // Focus in the original tap so the phone keyboard opens, even with the editor at the bottom.
    flushSync(() => setAdding(true))
    const input = rows.current?.querySelector<HTMLTextAreaElement>('textarea[data-context-focus]')
    input?.focus({ preventScroll: true })
    input?.scrollIntoView({ block: 'nearest' })
  }

  const { user } = useAuth()
  const [selected, select] = useState('')
  const projects = useQuery({ queryKey: projectKeys.list(), queryFn: fetchProjects })
  const list = (projects.data ?? []).filter(p => p.status !== 'paused')
  const project = list.find(p => p.id === selected) ?? list.find(p => p.status === 'active') ?? list[0]
  const id = project?.id
  const detail = useQuery({
    queryKey: projectKeys.detail(id ?? ''),
    queryFn: () => fetchProjectDetail(id!),
    enabled: Boolean(id),
  })
  if (projects.isLoading) return <p>Loading projects…</p>
  if (projects.isError) return <button onClick={() => void projects.refetch()}>Retry loading projects</button>
  if (!id) return <Link to="/projects">Open Projects ↗</Link>
  const data = detail.data
  const member = data?.members.some(m => m.member_id === (user?.id ?? data.currentMemberId))
  const title = project.title
  return <>
    <header className="project-task-tools">
      <label className="task-project-picker" title={title}>
        <span>{title}</span><ChevronDown size={17} aria-hidden="true" />
        <select aria-label="Filter tasks by project" value={id} onChange={event => {
          setAdding(false)
          select(event.target.value)
        }}>
          {list.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
      </label>
      <Link className="task-project-open focus-ring" to={projectDetailPath(id)}
        title={`Open ${title}`} aria-label={`Open project: ${title}`}>
        <ArrowUpRight size={18} aria-hidden="true" />
      </Link>
      {sizePicker}
      {member && <button type="button" className="task-project-add focus-ring" ref={addButton}
        aria-label={adding ? 'Close project task editor' : 'Add project task'}
        data-context-add={adding ? undefined : 'Add task'} aria-expanded={adding}
        aria-controls={panelId} onClick={toggleEditor}>
        {adding ? <X size={16}/> : <Plus size={16}/>}
        {adding ? 'Close' : <>Add<span> task</span></>}
      </button>}
    </header>
    <div className="task-list-body project-task-list overflow-y-auto" ref={rows} key={id}
      id={panelId} data-adding={adding}
      onKeyDown={event => {
        if (adding && event.key === 'Escape' && (event.target as HTMLElement).closest('.task-order-editor')) {
          event.stopPropagation()
          closeEditor()
        }
      }}>
      {detail.isError ? <button onClick={() => void detail.refetch()}>Retry loading tasks</button> : !data ? <p>Loading tasks…</p> :
        <>
          <PrivateTasks projectId={id}/>
          <TaskOrder defaultTop composer={member && <AddWorkspaceTask projectId={id} onCreated={closeEditor} />}>
            {!data.tasks.length && <p className="py-2">No tasks yet.</p>}
            {data.tasks.map(task => <ProjectTaskRow key={task.id} projectId={id} task={task} canCompleteWork={Boolean(member)} embedded />)}
          </TaskOrder>
        </>}
    </div>
  </>
}

const ProjectChat = lazy(() => import('./Content'))

function ProjectDetail({ projectId, onBack }: { projectId: string; onBack: () => void }) {
  const { user } = useAuth()
  const [toolsDirty, setToolsDirty] = useState(false)
  const onToolsDirty = useCallback((dirty: boolean) => setToolsDirty(dirty), [])
  useEffect(() => {
    if (!toolsDirty) return
    const leave = (event: Event) => { if (!window.confirm('Leave without saving your workspace changes?')) event.preventDefault() }
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    const link = (event: MouseEvent) => {
      const anchor = (event.target as HTMLElement).closest('a[href]')
      if (anchor && !anchor.getAttribute('href')?.startsWith('#') && !window.confirm('Leave without saving your workspace changes?')) { event.preventDefault(); event.stopPropagation() }
    }
    window.addEventListener('project-tools-leave', leave)
    window.addEventListener('beforeunload', unload)
    document.addEventListener('click', link, true)
    return () => { window.removeEventListener('project-tools-leave', leave); window.removeEventListener('beforeunload', unload); document.removeEventListener('click', link, true) }
  }, [toolsDirty])
  const [addingObjective, setAddingObjective] = useState(false)
  const [editingProject, setEditingProject] = useState(false)
  const params = new URLSearchParams(window.location.search)
  const preview = import.meta.env.DEV ? params.get('previewTab') : null
  const [deckTab, setDeckTab] = useSavedTab<'list'|'cards'|'visual'|'stats'|'objectives'|'chat'>(
    'project:'+projectId,'list',['list','cards','visual','stats','objectives','chat'],
    params.has('task') ? 'list' : params.get('chat') === '1' ? 'chat' : preview === 'visual' || preview === 'stats' || preview === 'cards' ? preview : undefined,
  )
  const [moreOpen, setMoreOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!moreOpen) return
    const onDown = (event: MouseEvent) => { if (!menuRef.current?.contains(event.target as Node)) setMoreOpen(false) }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMoreOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [moreOpen])
  const [draggedObjectiveId, setDraggedObjectiveId] = useState<string | null>(null)
  const objectiveComposerRef = useRef<HTMLDivElement>(null)
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const query = useQuery({
    queryKey: projectKeys.detail(projectId),
    queryFn: () => fetchProjectDetail(projectId),
  })
  const actor = user?.id ?? query.data?.currentMemberId
  const editable = Boolean(actor && query.data && query.data.project.status !== 'archived' && (
    actor === query.data.project.owner_id || query.data.members.some(m => m.member_id === actor) ||
    query.data.teamMembers.some(m => m.id === actor && (m.role === 'admin' || m.role === 'owner'))
  ))
  const boardState = useProjectToolBoard(projectId, editable, onToolsDirty)
  const orderedObjectives = query.data?.objectives ?? []
  const reorderMutation = useMutation({
    mutationFn: reorderProjectObjectives,
    onMutate: async ({ objectiveIds }) => {
      await queryClient.cancelQueries({ queryKey: projectKeys.detail(projectId) })
      const previous = queryClient.getQueryData(projectKeys.detail(projectId))
      queryClient.setQueryData(projectKeys.detail(projectId), (current: typeof query.data) => {
        if (!current) return current
        const positions = new Map(objectiveIds.map((id, index) => [id, index]))
        return {
          ...current,
          objectives: [...current.objectives].sort(
            (a, b) => (positions.get(a.id) ?? 0) - (positions.get(b.id) ?? 0),
          ),
        }
      })
      return { previous }
    },
    onError: (error: Error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(projectKeys.detail(projectId), context.previous)
      toast(error.message, 'error')
    },
    onSettled: () => {
      setDraggedObjectiveId(null)
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
      refreshTaskSurfaces(queryClient)
    },
  })
  const closeProject = useMutation({
    mutationFn: async (closed: boolean) => {
      const { error } = await supabase.rpc('set_project_closed', { p_project: projectId, p_closed: closed })
      if (error) throw error
    },
    onSuccess: async (_, closed) => {
      await queryClient.invalidateQueries({ queryKey: projectKeys.all })
      toast(closed ? 'Project paused. Find it under Paused.' : 'Project resumed', 'success')
    },
    onError: error => toast(error.message, 'error'),
  })
  const projectCompletionMutation = useMutation({
    mutationFn: (next: boolean) => completeProject(projectId, next),
    onSuccess: (updated, next) => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.all })
      if (next) {
        void emitFlywheelEvent({
          stage: 'production',
          source_type: 'project_completed',
          source_id: updated.id,
          metadata: { title: updated.title, project_id: updated.id },
        }).then(() => {
          void queryClient.invalidateQueries({ queryKey: memberActivityKeys.all })
          void queryClient.invalidateQueries({ queryKey: flywheelKeys.all })
        })
      }
      toast(next ? 'Project completed and added to your activity tracker.' : 'Project reopened.', 'success')
    },
    onError: (error: Error) => toast(error.message, 'error'),
  })
  const moveObjective = (from: number, to: number) => {
    if (to < 0 || to >= orderedObjectives.length || from === to || reorderMutation.isPending) return
    const next = [...orderedObjectives]
    const [moved] = next.splice(from, 1)
    if (!moved) return
    next.splice(to, 0, moved)
    reorderMutation.mutate({ projectId, objectiveIds: next.map((objective) => objective.id) })
  }
  const dropObjective = (targetId: string) => {
    if (!draggedObjectiveId || draggedObjectiveId === targetId) return
    const from = orderedObjectives.findIndex((objective) => objective.id === draggedObjectiveId)
    const to = orderedObjectives.findIndex((objective) => objective.id === targetId)
    moveObjective(from, to)
  }

  useEffect(() => {
    if (!query.data) return
    const taskId = new URLSearchParams(window.location.search).get('task')
    if (!taskId) return
    const timer=window.setTimeout(()=>{
      const row=document.querySelector<HTMLElement>('[data-project-task="'+CSS.escape(taskId)+'"]')
      row?.scrollIntoView({block:'center'})
      row?.querySelector<HTMLElement>('.checklist-task-title')?.focus({preventScroll:true})
    },100)
    return ()=>window.clearTimeout(timer)
  }, [query.data])

  useEffect(() => {
    if (!addingObjective) return
    window.setTimeout(() => objectiveComposerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)
  }, [addingObjective])

  if (query.isLoading) {
    return <div className="min-h-[560px] animate-pulse rounded-xl border border-border bg-surface" />
  }
  if (query.error || !query.data) {
    return (
      <div className="rounded-xl border border-red-500/25 bg-red-500/5 p-6 text-sm text-red-300">
        {(query.error as Error | null)?.message ?? 'Project not found.'}
      </div>
    )
  }

  const { project, objectives, tasks, updates, members, teamMembers } = query.data
  const currentMemberId = user?.id ?? query.data.currentMemberId
  const canCompleteWork = Boolean(currentMemberId && members.some((member) => member.member_id === currentMemberId))
  const currentTeamMember = teamMembers.find((member) => member.id === currentMemberId)
  const canManageMembers = currentMemberId === project.owner_id || currentTeamMember?.role === 'admin' || currentTeamMember?.role === 'owner'
  const completedObjectives = objectives.filter((objective) => objective.is_completed).length
  const canCompleteProject = objectives.length > 0 && completedObjectives === objectives.length
  const progress = objectives.length ? Math.round((completedObjectives / objectives.length) * 100) : 0
  const ungroupedTasks = tasks.filter((task) => !task.project_objective_id)
  const taskTitle = new Map(tasks.map((task) => [task.id, task.title]))

  const objectiveSection = (
      <section className="overflow-hidden rounded-xl border border-border bg-surface">
        <header className="border-b border-border px-4 py-3.5">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-text">
              Objectives
            </h2>
          </div>
        </header>
        {objectives.length === 0 ? (
          <>
            <div className="p-6 text-center">
              <p className="text-sm text-text-muted">No objectives yet.</p>
            </div>
            {addingObjective && (
              <div ref={objectiveComposerRef}>
                <AddObjectiveForm projectId={project.id} onClose={() => setAddingObjective(false)} />
              </div>
            )}
          </>
        ) : (
          <div>
            {objectives.map((objective, index) => (
              <ProjectObjectiveSection
                key={objective.id}
                projectId={project.id}
                objective={objective}
                tasks={tasks.filter((task) => task.project_objective_id === objective.id)}
                position={index}
                objectiveCount={objectives.length}
                onMove={moveObjective}
                onDragStart={() => setDraggedObjectiveId(objective.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => dropObjective(objective.id)}
                canCompleteWork={canCompleteWork}
              />
            ))}
            {addingObjective && (
              <div ref={objectiveComposerRef}>
                <AddObjectiveForm projectId={project.id} onClose={() => setAddingObjective(false)} />
              </div>
            )}
            {ungroupedTasks.length > 0 && (
              <div className="border-t border-border">
                <div className="bg-amber-500/5 px-4 py-3 text-xs font-semibold text-amber-300">
                  Other tasks
                </div>
                <div className="pl-4 sm:pl-8">
                  {ungroupedTasks.map((task) => (
                    <ProjectTaskRow key={task.id} projectId={project.id} task={task} canCompleteWork={canCompleteWork} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {!addingObjective && (
          <div className="border-t border-border bg-gold/5 p-4">
            <Button iconLeft={<Target size={15} />} onClick={() => setAddingObjective(true)}>
              Add objective
            </Button>
          </div>
        )}
      </section>
  )
  const taskPad = (objectiveId: string | null) => <TaskPad
    tasks={objectiveId ? tasks.filter(task => task.project_objective_id === objectiveId) : tasks}
    renderRow={task => <ProjectTaskRow key={task.id} projectId={project.id} task={task} canCompleteWork={canCompleteWork} embedded />}
    composer={editable && (objectiveId ? <AddSubtaskForm projectId={project.id} objectiveId={objectiveId} /> : <AddWorkspaceTask projectId={project.id} />)}
  />

  return (
    <div className="project-detail-body space-y-4">
      {editingProject && (
        <EditProjectForm
          project={project}
          userId={currentMemberId}
          onClose={() => setEditingProject(false)}
          onArchived={onBack}
        />
      )}

      <ProjectHero
        project={project}
        progress={progress}
        onAddDetails={() => setEditingProject(true)}
        actions={
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              className="project-actions-trigger focus-ring"
              aria-label="Project actions"
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((open) => !open)}
            >
              <Ellipsis size={20} aria-hidden="true" />
            </button>
            {moreOpen && (
              <>
                <div className="app-phone-scrim" role="presentation" onClick={() => setMoreOpen(false)} />
                <div className="project-actions-menu app-phone-sheet" role="menu" aria-label="Project actions">
                  <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); setEditingProject(true) }}>
                    <Pencil size={16} aria-hidden="true" />Edit details
                  </button>
                  {canManageMembers && currentMemberId && (
                    <ProjectCoverButton project={project} teamId={project.team_id} userId={currentMemberId} menuItem />
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={async () => {
                      setMoreOpen(false)
                      try {
                        await navigator.clipboard.writeText(window.location.href)
                        toast('Project link copied.', 'success')
                      } catch {
                        toast('Could not copy the link.', 'error')
                      }
                    }}
                  >
                    <Share2 size={16} aria-hidden="true" />Copy link
                  </button>
                  {canManageMembers && (project.status === 'active'||project.status === 'paused') &&
                    <button type="button" role="menuitem" disabled={closeProject.isPending}
                      onClick={()=>{setMoreOpen(false);closeProject.mutate(project.status==='active')}}>
                      {project.status==='paused'?'Resume project':'Pause project'}
                    </button>}
                  {project.status === 'completed' ? (
                    <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); projectCompletionMutation.mutate(false) }}>
                      <CheckCircle2 size={16} aria-hidden="true" />Reopen project
                    </button>
                  ) : (
                    <button type="button" role="menuitem" disabled={!canCompleteWork || !canCompleteProject} onClick={() => { setMoreOpen(false); projectCompletionMutation.mutate(true) }}>
                      <CheckCircle2 size={16} aria-hidden="true" />Complete project
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="project-deck-tabs" role="tablist" aria-label="Project views">
        {([['list', 'List view'], ['chat', 'Chat'], ['cards', 'Cards'], ['visual', 'Visual view'], ['stats', 'Stats']] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" className="focus-ring" aria-selected={deckTab === id || (deckTab === 'objectives' && id === 'cards')} onClick={() => setDeckTab(id)}>{label}</button>
        ))}
      </div>

      {editable && deckTab==='visual' && <Button size="sm" iconLeft={<Plus size={16} />} data-context-add="Add a tool" aria-expanded={deckTab === 'visual' && boardState.bank}
        onClick={() => { boardState.setBank(deckTab !== 'visual' || !boardState.bank); setDeckTab('visual') }}>Add a tool</Button>}
      </div>
      <PrivateTasks projectId={project.id}/>
      {deckTab === 'chat' && <Suspense fallback={<p>Opening chat…</p>}>
        <ProjectChat embeddedProject={project}/>
      </Suspense>}
      {deckTab === 'visual' && (
        <ProjectToolsBoard
          key={project.id}
          canEdit={project.status !== 'archived' && (canCompleteWork || canManageMembers)}
          objectives={objectives}
          boardState={boardState}
          padKey={`task-pad:${currentMemberId}:${project.id}`}
          renderTasks={taskPad}
        />
      )}

      {deckTab === 'list' && <ProjectInlineWorkspace
        projectId={project.id} teamId={project.team_id} userId={currentMemberId} summary={project.objective}
        canEdit={project.status !== 'archived' && (canCompleteWork || canManageMembers)} objectives={objectives}
        taskCount={tasks.length} completedTasks={tasks.filter(task => task.is_completed).length}
        state={boardState} onEditProject={() => setEditingProject(true)}
        renderTasks={filter => <TaskOrder composer={project.status !== 'archived' && (canCompleteWork || canManageMembers) && <AddWorkspaceTask projectId={project.id} />}>
          {tasks.filter(task => filter === 'all' || (filter === 'done' ? task.is_completed : !task.is_completed)).map(task => <ProjectTaskRow key={task.id} projectId={project.id} task={task} canCompleteWork={canCompleteWork} embedded />)}
        </TaskOrder>}
      />}

      {(deckTab === 'stats' || deckTab === 'cards' || deckTab === 'objectives') && (
        <ProjectExplorer
          taskPad={taskPad(null)}
          projectId={project.id}
          teamId={project.team_id}
          userId={currentMemberId}
          summary={project.objective}
          canEdit={project.status !== 'archived' && (canCompleteWork || canManageMembers)}
          onEditProject={() => setEditingProject(true)}
          objectives={objectives}
          tasks={tasks}
          stats={{ objectivesDone: completedObjectives, objectivesTotal: objectives.length }}
          boardState={boardState}
          previewSelect={import.meta.env.DEV ? new URLSearchParams(window.location.search).get('previewSelect') : null}
          onShowCards={() => setDeckTab('cards')}
          onShowObjectives={() => setDeckTab('objectives')}
          objectivesActive={deckTab === 'objectives'}
          mode={deckTab === 'stats' ? 'stats' : 'cards'}
          renderTasks={(objectiveId, taskId?: string) => <TaskOrder composer={objectiveId ? <AddSubtaskForm projectId={project.id} objectiveId={objectiveId} /> : <AddWorkspaceTask projectId={project.id} />}>
            {tasks.filter(task => taskId ? task.id === taskId : !objectiveId || task.project_objective_id === objectiveId).map(task => <ProjectTaskRow key={task.id} projectId={project.id} task={task} canCompleteWork={canCompleteWork} embedded />)}
          </TaskOrder>}
        />
      )}

      {deckTab === 'objectives' && objectiveSection}
      <details id={`project-objectives-${project.id}`} open={new URLSearchParams(window.location.search).has('task')} className="rounded-xl border border-border p-4">
        <summary className="cursor-pointer text-section">{deckTab === 'objectives' ? 'Team & progress' : 'Objectives, team & progress'}</summary>
        <div className="mt-4 space-y-4">
      <ProjectTeam
        projectId={project.id}
        members={members}
        teamMembers={teamMembers}
        canManage={canManageMembers}
      />

      {deckTab !== 'objectives' && objectiveSection}

      <section className="overflow-hidden rounded-xl border border-border bg-surface">
        <header className="border-b border-border px-4 py-3.5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-text">
            <Clock3 size={16} className="text-gold" /> Progress timeline
          </h2>
          <p className="mt-1 text-xs text-text-muted">A readable record of what moved this project forward.</p>
        </header>
        {updates.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-text-muted">
            Progress notes added from a task will appear here.
          </div>
        ) : (
          <ol className="divide-y divide-border">
            {updates.map((update) => (
              <li key={update.id} className="relative flex gap-3 px-4 py-4 sm:px-5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold/10 text-gold">
                  <FileText size={14} />
                </span>
                <div className="min-w-0">
                  {update.task_id && (
                    <Link to={projectDetailPath(project.id, undefined, { task: update.task_id })} className="text-xs font-bold text-gold hover:underline">
                      {taskTitle.get(update.task_id) ?? 'Project task'}
                    </Link>
                  )}
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-text">{update.note}</p>
                  <p className="mt-1.5 text-[11px] text-text-light">{timeLabel(update.created_at)}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
        </div>
      </details>
    </div>
  )
}

export default function Projects() {
  const { projectId } = useParams()
  const [searchParams] = useSearchParams()
  const legacyPath = !projectId ? legacyProjectSearchRedirect(searchParams.toString()) : null
  if (legacyPath) return <Navigate to={legacyPath} replace />
  if (projectId) return <ProjectWorkspace projectId={projectId} />
  return <ProjectsGallery />
}

function ProjectCounts({ projects, onChoose, phoneFilter }: { phoneFilter?: ProjectListFilter; projects: Project[]; onChoose?: (id: ProjectListFilter) => void }) {
  const [params] = useSearchParams()
  const [lastFilter,choose] = useSavedTab<ProjectListFilter>('projects','active',PROJECT_LIST_FILTERS.map(f=>f.id))
  const [expanded, setExpanded] = useState(false)
  const ids = projects.map(p => p.id)
  const meta = useQuery({ queryKey: projectKeys.cardMeta(ids), queryFn: () => fetchProjectCardMeta(ids), enabled: !!ids.length })
  if (!projects.length) return null
  const totals = Object.values(meta.data ?? {})
  return <div>
    <div className="project-stats-strip" aria-label="Project overview stats">
      {phoneFilter ? <label className="phone-choice">
        {PROJECT_LIST_FILTERS.find(item => item.id === phoneFilter)?.label ?? 'Active'}
        <strong>{projects.filter(project => matchesProjectFilter(project.status, phoneFilter, meta.data?.[project.id])).length}</strong>
        <ChevronDown size={16} aria-hidden="true"/>
        <select aria-label="Filter projects" value={phoneFilter} onChange={event => onChoose?.(event.target.value as ProjectListFilter)}>
          {phoneFilter === 'active' && <option value="active">Active</option>}
          {PROJECT_LIST_FILTERS.map(({id, label}) => <option value={id} key={id}>
            {label} ({projects.filter(project => matchesProjectFilter(project.status, id, meta.data?.[project.id])).length})
          </option>)}
        </select>
      </label> : PROJECT_LIST_FILTERS.map(({id, label}) => {
        const next = new URLSearchParams(params)
        next.set('filter', id)
        return <Link key={id} className="project-stat-chip focus-ring" onClick={event => { if (!event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey) (onChoose ?? choose)(id) }} aria-current={(params.get('filter') === 'new' ? 'progress' : params.get('filter') ?? lastFilter) === id ? 'true' : undefined} to={projectsListPath(next)}>
          <strong>{!meta.data && id !== 'all' && id !== 'completed' && id !== 'closed' ? '—' : projects.filter(p => matchesProjectFilter(p.status, id, meta.data?.[p.id])).length}</strong>{label}
        </Link>
      })}
      <button type="button" className="project-stat-chip focus-ring" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <strong>{meta.data ? totals.reduce((n,m) => n + m.completedCount, 0) + '/' + totals.reduce((n,m) => n + m.objectiveCount, 0) : '—'}</strong> Objectives
      </button>
    </div>
    {expanded && <div className="divide-y divide-border mt-2">
      {meta.isError && <button onClick={() => void meta.refetch()}>Retry loading progress</button>}
      {projects.map(p => {
        const counts = meta.data?.[p.id]
        const total = counts?.objectiveCount ?? 0
        const done = counts?.completedCount ?? 0
        return <Link key={p.id} className="objective-progress-link focus-ring" to={projectDetailPath(p.id, params, {task:null})}>
          <span>{p.title}</span>
          <strong>{counts ? `${done}/${total}` : '—'}</strong>
          <div aria-hidden="true"><i style={{width: total ? `${100*done/total}%` : '0%'}} /></div>
        </Link>
      })}
    </div>}
  </div>
}

function ProjectWorkspace({ projectId }: { projectId: string }) {
  const desktop = useDesktopWorkspace()
  const { style } = useAppearance()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const {state}=useLocation()
  const fromTasks=Boolean(state?.fromTasks)
  const listPath = projectsListPath(searchParams)
  const projectsQuery = useQuery({ queryKey: projectKeys.list(), queryFn: fetchProjects })
  const title = projectsQuery.data?.find((project) => project.id === projectId)?.title
  useDocumentTitle(title ? `${title} - Checkmark Workspace` : 'Project - Checkmark Workspace')

  function goBack() {
    if (!window.dispatchEvent(new Event('project-tools-leave', { cancelable: true }))) return
    if(fromTasks) navigate(-1)
    else navigateWithTransition(navigate, listPath)
  }

  if (desktop) return <div className="workbench-project-workspace">
    <ProjectGalleryTools onBack={goBack}>
      <ProjectCounts projects={projectsQuery.data ?? []} />
      <nav className="workbench-project-switcher" aria-label="Switch projects">
        <p>Your projects</p>
        {projectsQuery.isPending && <span role="status">Loading projects…</span>}
        {projectsQuery.isError && <button type="button" onClick={() => void projectsQuery.refetch()}>Reload projects</button>}
        {(projectsQuery.data ?? []).map(project => <Link
          key={project.id}
          to={projectDetailPath(project.id, searchParams)}
          aria-current={project.id === projectId ? 'page' : undefined}
          className="focus-ring"
          onClick={event => {
            if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
            event.preventDefault()
            if (project.id !== projectId) navigateWithTransition(navigate, projectDetailPath(project.id, searchParams))
          }}
        ><span className="workbench-project-dot" data-workbench-tone={projectTone(project.id)} aria-hidden="true"/><span>{project.title}</span></Link>)}
      </nav>
    </ProjectGalleryTools>
    <div className="workbench-detail-canvas">
      <article className="workbench-expanded-project" aria-label={title ?? 'Project'} style={{ viewTransitionName: projectSurfaceName(projectId) }} data-workbench-tone={projectTone(projectId)}>
        <div className="workbench-expanded-toolbar"><span>Projects / {title ?? 'Project'}</span><button type="button" className="focus-ring" onClick={goBack} aria-label={fromTasks?"Back to tasks":"Back to projects"}><X size={18}/> {fromTasks?"Back to tasks":"Back to projects"}</button></div>
        <ProjectDetail key={projectId} projectId={projectId} onBack={goBack} />
      </article>
    </div>
  </div>

  return (
    <div className="project-grid-page mx-auto animate-fade-in space-y-5">
      <nav className="project-workspace-nav" aria-label="Project">
        <button type="button" onClick={goBack} className="project-back is-compact focus-ring">
          <ArrowLeft size={16} aria-hidden="true" />
          {fromTasks?"Back to tasks":"Back to Projects"}
        </button>
      </nav>
      {style === 'classic' && <ProjectCounts projects={projectsQuery.data ?? []} />}
      <ProjectDetail key={projectId} projectId={projectId} onBack={goBack} />
    </div>
  )
}

type ProjectViewSize = 's' | 'm' | 'l' | 'list'
function ProjectsGallery() {
  useDocumentTitle('Projects - Checkmark Workspace')
  const desktop = useDesktopWorkspace()
  const [searchParams] = useSearchParams()
  const [creating, setCreating] = useState(false)
  const [, setParams] = useSearchParams()
  const [lastFilter, rememberFilter] = useSavedTab<ProjectListFilter>('projects','active',PROJECT_LIST_FILTERS.map(f=>f.id))
  const requested = searchParams.get('filter')
  const filter = requested === 'new' ? 'progress' : requested === 'active' ? 'active' : PROJECT_LIST_FILTERS.find(item => item.id === requested)?.id ?? lastFilter
  function setFilter(value: ProjectListFilter) {
    rememberFilter(value)
    const next = new URLSearchParams(searchParams)
    next.set('filter', value)
    setParams(next, { replace: true })
  }
  const previewView = import.meta.env.DEV ? searchParams.get('previewView') : null
  const [savedView, setView] = useState<ProjectViewSize>(() => {
    if (previewView === 's' || previewView === 'm' || previewView === 'l' || previewView === 'list') return previewView
    try {
      const stored = sessionStorage.getItem('checkmark-projects-view')
      if (stored === 's' || stored === 'm' || stored === 'l' || stored === 'list') return stored
    } catch { /* Browser-only preference. */ }
    return 'l'
  })
  const { style } = useAppearance()
  const phone = !desktop && style !== 'classic'
  const view = phone || (desktop && savedView === 'list') ? 'l' : savedView
  function chooseView(next: ProjectViewSize) {
    setView(next)
    try { sessionStorage.setItem('checkmark-projects-view', next) } catch { /* Browser-only preference. */ }
  }
  const formRef = useRef<HTMLDivElement>(null)
  const projectsQuery = useQuery({ queryKey: projectKeys.list(), queryFn: fetchProjects })
  const projects = projectsQuery.data ?? []
  const ids = projects.map((project) => project.id)
  const metaQuery = useQuery({
    queryKey: projectKeys.cardMeta(ids),
    queryFn: () => fetchProjectCardMeta(ids),
    enabled: ids.length > 0,
  })
  const visible = projects.filter((project) => matchesProjectFilter(project.status, filter, metaQuery.data?.[project.id]))
  function openCreateForm() {
    setCreating(true)
    window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  const controls = phone ? <ProjectCounts projects={projects} phoneFilter={filter} onChoose={setFilter}/> : <>
          <ProjectCounts key={filter} projects={projects} onChoose={rememberFilter} />
          <div className="project-grid-toolbar">
            <div className="project-view-toggle" role="group" aria-label="Project layout">
              {([['s', 'S'], ['m', 'M'], ['l', 'L'], ['list', 'List']] as const).filter(([id]) => !desktop || id !== 'list').map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className="focus-ring"
                  aria-pressed={view === id}
                  aria-label={id === 'list' ? 'List view' : `${label} grid`}
                  onClick={() => chooseView(id)}
                >
                  {id === 'list' ? <Rows3 size={16} /> : id === 's' ? 'S' : id === 'm' ? 'M' : <LayoutGrid size={16} />}
                </button>
              ))}
            </div>
          </div>
  </>

  return (
    <div className={desktop ? "project-grid-page workbench-gallery" : "project-grid-page animate-fade-in space-y-6"}>
      {desktop && <ProjectGalleryTools onCreate={openCreateForm}>{controls}</ProjectGalleryTools>}
      <div className={desktop ? "workbench-project-canvas" : "space-y-6"}>
      {phone && <div className="phone-title-row">
        <h1>Projects</h1>
        <button type="button" className="phone-create focus-ring" data-context-add="New project" onClick={openCreateForm}>
          <Plus size={18} aria-hidden="true"/>New project
        </button>
      </div>}
      {!desktop && !phone && <PageHeader
        icon={FolderKanban}
        title="Projects"
        actions={
          <Button size="lg" iconLeft={<Plus size={16} />} data-context-add="New project" onClick={openCreateForm}>
            New project
          </Button>
        }
      />}

      <div ref={formRef}>{creating && <CreateProjectForm onClose={() => setCreating(false)} />}</div>

      {projectsQuery.isLoading ? (
        <ProjectGridSkeleton />
      ) : projectsQuery.isError ? (
        <div className="rounded-xl border border-red-500/25 bg-red-500/5 p-6 text-sm text-red-300" role="alert">
          {(projectsQuery.error as Error).message || 'Could not load projects.'}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Your shared projects will appear here. Check today’s work or ask a teammate."
          action={<Link className="underline" to="/daily?view=today">See Today</Link>}
        />
      ) : (
        <div className="space-y-4">
          {!desktop && controls}
          {!metaQuery.data && !['all','completed','active','closed'].includes(filter) ? (
            metaQuery.isError ? <button onClick={() => void metaQuery.refetch()}>Retry loading progress</button> : <p role="status">Loading progress…</p>
          ) : visible.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="No matching projects"
              description="Try another filter, or start a new project."
              action={<Button size="sm" onClick={() => setFilter('all')}>Show all projects</Button>}
            />
          ) : (
            <div className="project-grid" data-size={view}>
              {visible.map((project) => {
                const meta = metaQuery.data?.[project.id]
                const card: ProjectCardModel = {
                  ...project,
                  objectiveCount: meta?.objectiveCount ?? 0,
                  completedCount: meta?.completedCount ?? 0,
                  members: meta?.members ?? [],
                }
                return <ProjectCard key={project.id} project={card} href={projectDetailPath(project.id, searchParams)} layout={view === 'list' ? 'row' : 'tile'} previewHover={import.meta.env.DEV && searchParams.get('previewHover') === project.id} />
              })}
              {!desktop && !phone && <NewProjectTile data-context-add="New project" onClick={openCreateForm} />}
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  )
}
