import { TaskCategoryLabel, useTaskCategories } from './PhoneTaskCategories'
import { TaskProjectLink, PrivacyLock, type Linkable } from './TaskProjectLink'
import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LockKeyhole, Pencil, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { supabase } from '../../lib/supabase'
import { useToast } from '../Toast'
import { TaskActions, TaskShortcuts, type TaskOptions } from './TaskShortcuts'

type Personal = Linkable & TaskOptions & { created_at: string; id: string; title: string; is_completed: boolean }

export default function PrivateTasks({ projectId, compact = false }: { projectId?: string; compact?: boolean }) {
  const { profile } = useAuth()
  return profile && <PersonalList key={profile.id} owner={profile.id} projectId={projectId} compact={compact} />
}

export function usePrivateTasks(owner: string) {
  const queryKey = ['private-tasks', owner]
  return useQuery({
    queryKey, enabled:!!owner, gcTime: 0, refetchInterval:60000,
    queryFn: async () => {
      const { data, error } = await supabase.from('private_tasks')
        .select('id,created_at,project_id,project_objective_id,title,is_required,due_date,is_completed').eq('owner_id', owner)
        .order('is_completed').order('is_required', { ascending: false }).order('created_at', { ascending: false })
      if (error) throw error
      return data as Personal[]
    },
  })
}

function PersonalList({ owner, projectId, compact }: { owner: string; projectId?: string; compact: boolean }) {
  const client = useQueryClient()
  const categories = useTaskCategories()
  const { toast } = useToast()
  const [title, setTitle] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const queryKey = ['private-tasks', owner]
  const tasks = usePrivateTasks(owner)
  const refresh = () => client.invalidateQueries({ queryKey })
  const save = async (id: string, patch: Partial<Omit<Personal, 'id'>> | null) => {
    const table = supabase.from('private_tasks')
    const { error } = await (patch ? table.update(patch) : table.delete())
      .eq('owner_id', owner).eq('id', id).select('id').single()
    if (error) throw new Error('Could not save this private task.')
    await refresh()
  }
  const change = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<Personal> | null }) => save(id, patch),
    onError: error => toast(error.message, 'error'),
  })
  const add = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.from('private_tasks').insert({ title: title.trim(), owner_id: owner }).select('id').single()
      if (error) throw error
      if (data) categories?.tagNew('private:' + data.id)
    },
    onSuccess: () => { setTitle(''); input.current?.focus(); return refresh() },
    onError: () => toast('Could not save. Your draft is still here.', 'error'),
  })
  const visible = (tasks.data ?? []).filter(task => projectId ? task.project_id === projectId : !categories || categories.matches('private:' + task.id))
  if (projectId && !visible.length) return null
  const list = <div className="flex flex-col h-full gap-3">
    <p className="flex items-center gap-2 text-sm text-text-muted"><LockKeyhole size={16}/> Only you</p>
    {!projectId && <form className="flex rounded-2xl p-1.5 bg-gold/10 ring-1 ring-gold/40 focus-within:ring-gold"
      onSubmit={e => {
        e.preventDefault()
        if (!title.trim()) return input.current?.focus()
        if (!add.isPending) add.mutate()
      }}>
      <input ref={input} value={title} onChange={e => setTitle(e.target.value)} readOnly={add.isPending}
        className="flex-1 min-w-0 bg-transparent px-2 outline-none text-text" placeholder="A task or note to yourself" aria-label="Private task or note"/>
      <button disabled={add.isPending} className="inline-flex items-center gap-1 px-4 min-h-11 rounded-xl bg-gold text-black font-bold hover:brightness-110 motion-safe:active:scale-95 focus-ring">
        <Plus size={18}/> Add task
      </button>
    </form>}
    <div className="overflow-y-auto divide-y divide-theme">
      {tasks.isLoading && 'Loading…'}
      {tasks.error && <button onClick={() => tasks.refetch()}>Could not load tasks. Retry</button>}
      {visible.map(task => {
        const shortcuts = !task.is_completed && <>
          <TaskShortcuts task={task} save={patch => save(task.id, patch)}/>
          <TaskProjectLink task={task} personal/>
        </>
        const editActions = <>
          <button type="button" className="p-2 focus-ring" aria-label="Edit private task" onClick={() => {
            const next = window.prompt('Edit private task', task.title)?.trim()
            if (next) change.mutate({ id: task.id, patch: { title: next } })
          }}><Pencil size={16}/>{compact && 'Edit'}</button>
          <button type="button" className="p-2 focus-ring" aria-label="Delete private task" onClick={() => {
            if (window.confirm('Delete this private task?')) change.mutate({ id: task.id, patch: null })
          }}><Trash2 size={16}/>{compact && 'Delete'}</button>
        </>
        return <div className="private-task-row py-3 flex gap-2 items-start" key={task.id}>
          <input type="checkbox" aria-label={task.title} checked={task.is_completed}
            data-task-color={categories?.colors.get('private:' + task.id)}
            className="phone-check w-6 h-6 shrink-0 cursor-pointer accent-gold"
            disabled={change.isPending} onChange={e => change.mutate({ id: task.id, patch: { is_completed: e.target.checked } })}/>
          <div className="private-task-title min-w-0 flex-1">
            <p className={'daily-title break-words ' + (task.is_completed ? 'line-through text-text-muted' : 'font-semibold')}>{task.title}</p>
            <TaskCategoryLabel taskKey={'private:' + task.id}/>
          </div>
          {compact ? (
            <TaskActions task={task} title="Private task options">
              {shortcuts}
              <div className="private-task-menu">
                <span><LockKeyhole size={14}/> Only you</span>
                {editActions}
              </div>
            </TaskActions>
          ) : <>
            <div className="private-task-tools flex items-center gap-1">
              <PrivacyLock/>
              {shortcuts && <TaskActions task={task}>{shortcuts}</TaskActions>}
            </div>
            {editActions}
          </>}
        </div>
      })}
    </div>
  </div>
  return projectId ? <details className="border border-border rounded-xl p-3" open>
    <summary className="cursor-pointer font-semibold mb-2">🔒 My private tasks ({visible.length})</summary>
    {list}
  </details> : list
}
