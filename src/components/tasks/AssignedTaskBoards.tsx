import { compareStarts } from '../../lib/taskDates'
import { TaskScheduleTabs, useTaskSchedule } from './TaskSchedule'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Check, Inbox, Loader2, Plus } from 'lucide-react'
import TaskRequestModal from './requests/TaskRequestModal'
import { Link } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import {
  fetchStudioAssignedTasks,
  fetchTeamAssignedTasks,
} from '../../lib/queries/assignments'
import { useTaskCompletion } from './TaskShortcuts'
import { fetchTeamMembers, teamMemberKeys } from '../../lib/queries/teamMembers'
import { supabase } from '../../lib/supabase'
import type { AssignedTask } from '../../types/assignments'
import type { TeamMember } from '../../types'
import {
  CompletedToggle,
  PriorityToggle,
  formatDueShort,
  formatShortName,
  rolePositionFor,
} from './shared'

// These boards are ONLY rendered inside a `DashboardWidgetFrame`
// (studio_tasks / team_board widget slots on the /daily Tasks page).
// The frame already provides the widget-card chrome + title +
// description, so we render body-only here — no inner Card wrapper,
// no duplicate heading. Previously both rendered their own chrome
// which created a visible "double box" (outer widget card + inner
// widget-style card with a bolder heading inside it).

export function TeamAssignedTasksCard({ showSchedule = false }: { showSchedule?: boolean } = {}) {
  return (
    <AssignmentBoardBody
      showSchedule={showSchedule}
      emptyTitle="No team tasks"
      emptyBody="Shared tasks will appear here."
      queryKeyPrefix="team-assigned-tasks"
      queryFn={fetchTeamAssignedTasks}
    />
  )
}

export function StudioAssignedTasksCard() {
  return (
    <AssignmentBoardBody
      emptyTitle="No studio tasks yet"
      emptyBody="Your team’s room assignments will appear here. General requests go to an admin for review."
      queryKeyPrefix="studio-assigned-tasks"
      queryFn={fetchStudioAssignedTasks}
      sectionedByStudioSpace
    />
  )
}

// PR #102 follow-up — Studio variant on /daily groups visible rows
// under per-room section headers (Control Room · Studio A · Studio B
// + an optional "(no space set)" bucket for legacy untagged rows),
// matching the admin Studio pane. Team Board passes nothing here and
// renders the flat list as before.
const STUDIO_SECTION_KEYS = ['Control Room', 'Studio A', 'Studio B'] as const
const NO_SPACE_KEY = '__no_space__'

function AssignmentBoardBody({
  emptyTitle,
  emptyBody,
  queryKeyPrefix,
  queryFn,
  showSchedule = false,
  sectionedByStudioSpace = false,
}: {
  emptyTitle: string
  emptyBody: string
  queryKeyPrefix: string
  queryFn: (userId: string, opts?: { includeCompleted?: boolean }) => Promise<AssignedTask[]>
  showSchedule?: boolean
  sectionedByStudioSpace?: boolean
}) {
  const { profile,isAdmin } = useAuth()
  const queryClient = useQueryClient()
  const [showCompleted, setShowCompleted] = useState(false)
  // 2026-05-17 (Task tweaks PR) — Priority filter, per-session.
  // When on, the visible list is narrowed to is_required=true rows.
  const [priorityOnly, setPriorityOnly] = useState(false)
  // 2026-05-13 — Studio Tasks widget gets the same "+ New Task"
  // affordance as MyTasksCard (member-side request flow). Only
  // mounted on the Studio variant so the Team Board doesn't sprout
  // a request CTA it doesn't yet support.
  const [requestModalOpen, setRequestModalOpen] = useState(false)
  const cacheKey = [queryKeyPrefix, profile?.id ?? 'none', showCompleted ? 'all' : 'open'] as const

  // PR #69 — team_members lookup so each row can show the assignee's
  // role tag. Same cache key the rest of the app uses; deduped.
  const membersQuery = useQuery({
    queryKey: teamMemberKeys.list(),
    queryFn: fetchTeamMembers,
    staleTime: 60_000,
  })
  const memberMap = useMemo(() => {
    const m = new Map<string, TeamMember>()
    for (const member of membersQuery.data ?? []) m.set(member.id, member)
    return m
  }, [membersQuery.data])

  const tasksQuery = useQuery({
    queryKey: cacheKey,
    queryFn: () => queryFn(profile!.id, { includeCompleted: true }),
    enabled: Boolean(profile?.id),
    refetchInterval: 60_000,
  })

  // 2026-05-02 — realtime sync. MyTasksCard already had a per-user
  // subscription; the team + studio boards relied on the 60s
  // refetchInterval, which let an admin's delete-from-AssignAdmin
  // sit stale for up to a minute on every other open client.
  // Listen to ALL DML on assigned_tasks (no filter — both boards
  // show team-wide rows, so any change can affect the visible
  // list) and invalidate the cache. Requires assigned_tasks to be
  // in supabase_realtime publication with REPLICA IDENTITY FULL —
  // shipped in migration 20260502180000_realtime_task_sync.sql.
  const realtimeTopicRef = useRef(`board-${queryKeyPrefix}-${crypto.randomUUID()}`)
  useEffect(() => {
    if (!profile?.id) return
    const sub = supabase
      .channel(realtimeTopicRef.current)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'assigned_tasks' },
        () => {
          void queryClient.invalidateQueries({ queryKey: [queryKeyPrefix, profile.id] })
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(sub)
    }
  }, [profile?.id, queryClient, queryKeyPrefix])

  const completion = useTaskCompletion()
  const row = (task: AssignedTask) => {
    const busy = completion.isPending && completion.variables.id === task.id
    const member = task.assigned_to ? memberMap.get(task.assigned_to) : undefined
    const label = [rolePositionFor(member?.position), formatShortName(task.assigned_to_name)].filter(Boolean).join(' · ')
    return <div key={task.id} className="daily-row flex items-start gap-3 px-3 py-3">
      <button type="button" role="checkbox" aria-checked={task.is_completed}
        aria-label={task.title} disabled={!task.can_complete || completion.isPending}
        onClick={() => completion.mutate(task)}
        className="focus-ring w-8 h-8 rounded-lg border border-gold flex items-center justify-center hover:bg-gold/20 disabled:opacity-60">
        {busy ? <Loader2 className="animate-spin" size={16}/> : task.is_completed && <Check size={18}/>}
      </button>
      <div className="min-w-0 flex-1">
        <p className={'daily-title break-words ' + (task.is_completed ? 'line-through text-text-muted' : 'font-semibold')}>{task.title}</p>
        {task.is_completed && task.completed_by_name && <p className="text-sm font-semibold text-gold">Completed by {task.completed_by_name}</p>}
        {task.start_date && <p className="text-xs text-gold">Starts {formatDueShort(task.start_date)}</p>}
        {label && <p className="text-xs text-text-muted">Assigned to {label}</p>}
        {!task.can_complete && !task.is_completed && <p className="text-xs text-text-muted">Project members only</p>}
      </div>
      <span className="text-xs text-text-light">{formatDueShort(task.due_date)}</span>
    </div>
  }

  // Pre-filter tasks (completed eye) — used both for the visible list
  // and for the Priority pill's count (so the count reflects what the
  // user could see, not the whole archive).
  const schedule = useTaskSchedule(tasksQuery.data, showSchedule ? 'scheduled' : 'active')
  const preFilteredTasks = useMemo(() => {
    const tasks = schedule.tasks
    return showCompleted ? tasks : tasks.filter((task) => !task.is_completed)
  }, [showCompleted, schedule.tasks])

  // Priority count drives the pill's tabular suffix.
  const priorityCount = useMemo(
    () => preFilteredTasks.filter((t) => t.is_required).length,
    [preFilteredTasks],
  )

  const visibleTasks = useMemo(() => {
    const filtered = priorityOnly ? preFilteredTasks.filter((t) => t.is_required) : preFilteredTasks
    return [...filtered].sort((a, b) => {
      const startOrder = compareStarts(a, b, schedule.today)
      if (startOrder) return startOrder
      const aDue = a.due_date ?? '9999-12-31'
      const bDue = b.due_date ?? '9999-12-31'
      if (aDue !== bDue) return aDue.localeCompare(bDue)
      return a.title.localeCompare(b.title)
    })
  }, [preFilteredTasks, priorityOnly, schedule.today])

  // For the Studio Tasks widget: group visible tasks by studio_space.
  // Sections render in a fixed order (Control Room · Studio A · Studio B)
  // followed by a backfill bucket for any rows still without a tag.
  // Empty sections are HIDDEN here (different from the admin pane —
  // the /daily widget is space-constrained and shouldn't waste rows
  // on "no tasks yet" labels per room).
  const sectionedVisibleTasks = useMemo(() => {
    if (!sectionedByStudioSpace) return null
    const buckets = new Map<string, AssignedTask[]>()
    for (const key of STUDIO_SECTION_KEYS) buckets.set(key, [])
    buckets.set(NO_SPACE_KEY, [])
    for (const t of visibleTasks) {
      const key = (t.studio_space ?? NO_SPACE_KEY) as string
      const bucket = buckets.get(key) ?? buckets.get(NO_SPACE_KEY)!
      bucket.push(t)
    }
    return buckets
  }, [sectionedByStudioSpace, visibleTasks])

  return (
    <div className="flex flex-col h-full min-h-0">
      <TaskScheduleTabs schedule={schedule} />
      {/* PR #69 — `Due` column header anchors the right-side date so
          users know it's the due date, not assignment date. Stage
          filter (PR #36) deferred to the flywheel-event-ledger PR.
          2026-05-13 — show-completed eye lives in the left slot
          here (was its own row in the toolbar above). One row
          recovered, no functional change. */}
      <div className="shrink-0 grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2.5 px-2 mb-1 items-center">
        <div className="flex items-center gap-1.5">
          <CompletedToggle show={showCompleted} onToggle={() => setShowCompleted((value) => !value)} />
          <PriorityToggle
            active={priorityOnly}
            count={priorityCount}
            onToggle={() => setPriorityOnly((v) => !v)}
          />
        </div>
        <span aria-hidden="true" />
        <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-gold/70 whitespace-nowrap">Due</span>
      </div>

      {/* Skin pass 2026-05-06 — booking-style nesting for parity with
          MyTasksCard. Wrap scrollable list in `.inset-panel` so row
          dividers clip cleanly at the panel border; inner scroller
          uses `divide-y divide-theme` for needle-thin row hairlines.
          Per-row card chrome (rounded-[14px] border bg-white/[…])
          dropped in TeamTaskRow below — flat rows + bg-tinted state
          via theme-aware tokens. Section headers in the studio
          variant render between divider groups so each room reads
          as its own grouping. */}
      <div className="flex-1 min-h-0 inset-panel">
        <div className="h-full overflow-y-auto divide-y divide-theme">
        {tasksQuery.isLoading ? (
          <div className="h-full flex items-center justify-center text-text-light py-6">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : tasksQuery.error ? (
          <div className="flex items-start gap-2 text-[13px] text-amber-300 px-2 py-4">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{(tasksQuery.error as Error).message}</span>
          </div>
        ) : visibleTasks.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-6">
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-surface-alt ring-1 ring-border mb-2">
              <Inbox size={18} className="text-text-light" aria-hidden="true" />
            </div>
            <p className="text-[14px] font-medium text-text">{priorityOnly ? 'No priority tasks' : schedule.count ? 'No active tasks' : emptyTitle}</p>
            <p className="text-[12px] text-text-light mt-0.5 max-w-[28ch]">{
              priorityOnly ? 'Turn off Priority to see other tasks.' :
              schedule.nextStart ? 'Next start is ' + formatDueShort(schedule.nextStart) + '. See Scheduled for upcoming work.' : emptyBody
            }</p>
          </div>
        ) : sectionedVisibleTasks ? [NO_SPACE_KEY, ...STUDIO_SECTION_KEYS].map(key => {
          const bucket = sectionedVisibleTasks.get(key)
          return bucket?.length ? <section key={key}>
            <h3 className="px-3 py-2 text-sm font-bold text-gold">{key === NO_SPACE_KEY ? 'No space set' : key}</h3>
            {bucket.map(row)}
          </section> : null
        }) : visibleTasks.map(row)}
        </div>
      </div>
      {sectionedByStudioSpace && isAdmin && <Link className="block p-3 underline focus-ring" to="/admin/templates#studio">Assign a studio task</Link>}
      {sectionedByStudioSpace && !isAdmin && (
        <div className="shrink-0 mt-2">
          <button
            type="button"
            onClick={() => setRequestModalOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 h-9 px-3 rounded-xl border-2 border-gold-muted bg-gold/12 text-gold text-[13px] font-bold tracking-tight hover:bg-gold/20 hover:border-gold transition-colors focus-ring"
            aria-label="Request a general team task"
          >
            <Plus size={14} strokeWidth={2.4} aria-hidden="true" />
            Request a general team task
          </button>
        </div>
      )}

      {/* Studio-only request modal (mounted last so it portals above
          the widget content). Only available in the Studio variant
          today; Team Board lacks the request-flow plumbing. */}
      {sectionedByStudioSpace && requestModalOpen && (
        <TaskRequestModal onClose={() => setRequestModalOpen(false)} />
      )}
    </div>
  )
}
