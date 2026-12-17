import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FolderPlus, LockKeyhole } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { supabase } from '../../lib/supabase'
import { projectKeys } from '../../lib/queries/projects'
import { useToast } from '../Toast'

export type Linkable = { id: string; project_id?: string | null; project_objective_id?: string | null }

export function PrivacyLock() {
  const [shown, setShown] = useState(false)
  return <button type="button" aria-label="Only visible to you" title="Only visible to you"
    className="inline-flex items-center gap-1 text-xs text-text-muted focus-ring"
    onClick={() => setShown(!shown)} onBlur={() => setShown(false)}>
    <LockKeyhole size={15}/>{shown && 'Only visible to you'}
  </button>
}

export function TaskProjectLink({ task, personal = false }: { task: Linkable; personal?: boolean }) {
  const { profile } = useAuth()
  const client = useQueryClient()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [project, setProject] = useState('')
  const [objective, setObjective] = useState('')
  const choices = useQuery({
    queryKey: [...projectKeys.all, 'task-links', profile?.id],
    enabled: !!profile && (open || !!task.project_id),
    staleTime: 30000,
    queryFn: async () => {
      const { data, error } = await supabase.from('projects')
        .select('id,title,status,project_members!inner(member_id),project_objectives(id,title,is_completed,sort_order)')
        .eq('project_members.member_id', profile!.id).order('title')
      if (error) throw error
      return data as unknown as Array<{id:string; title:string; status:string; project_objectives:Array<{id:string; title:string; is_completed:boolean; sort_order:number}>}>
    },
  })
  const projects = choices.data ?? []
  const linked = projects.find(p => p.id === task.project_id)
  const selected = projects.find(p => p.id === project)
  const targets = projects.filter(p => ['active','planned'].includes(p.status))
  const save = useMutation({
    mutationFn: async (remove: boolean) => {
      const { error } = await supabase.rpc('link_my_task', {
        p_task: task.id, p_private: personal, p_project: remove ? null : project, p_objective: remove ? null : objective || null,
      })
      if (error) throw error
    },
    onSuccess: async (_, remove) => {
      setOpen(false)
      const keys = personal ? [['private-tasks', profile?.id]] : [projectKeys.all, ['assigned-tasks'], ['team-assigned-tasks']]
      await Promise.all(keys.map(queryKey => client.invalidateQueries({ queryKey })))
      toast(remove ? 'Private link removed' : personal ? 'Linked privately' : 'Added to project', 'success')
    },
    onError: error => toast(error.message, 'error'),
  })
  const label = task.project_id ? linked?.title ?? 'Linked project' : 'Add to project'
  const objectiveName = linked?.project_objectives.find(o => o.id === task.project_objective_id)?.title
  return <div className="flex flex-wrap gap-2 items-center max-w-full" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
    {personal && <PrivacyLock/>}
    <button type="button" aria-expanded={open} className="focus-ring inline-flex items-center gap-2 text-left text-xs font-semibold rounded-full border border-border hover:border-gold px-3 min-h-9 max-w-full"
      onClick={() => { setProject(''); setObjective(''); setOpen(!open) }}>
      <FolderPlus size={15} className="shrink-0"/><span className="break-words min-w-0">{label}{objectiveName && ' / ' + objectiveName}</span>
    </button>
    {open && <div className="w-full p-3 rounded-xl border border-border bg-surface flex flex-wrap items-center gap-2 text-sm">
      {task.project_id && !personal ? <a className="underline" href={'/projects/' + task.project_id + '?task=' + task.id}>Open project ↗</a> :
        choices.isError ? <button onClick={() => choices.refetch()}>Retry loading projects</button> :
        choices.isLoading ? 'Loading…' : !targets.length ? 'No open projects you belong to.' : <>
          <p className="w-full text-text-muted">{personal ? 'Only visible to you. Does not affect project progress.' : 'Shared with the project. Stays in My Tasks.'}</p>
          <select className="max-w-full p-2 bg-surface border rounded-lg" aria-label="Project" value={project}
            onChange={e => { setProject(e.target.value); setObjective('') }}>
            <option value="">Choose project</option>
            {targets.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          {selected && <select className="max-w-full p-2 bg-surface border rounded-lg" aria-label="Objective" value={objective} onChange={e => setObjective(e.target.value)}>
            <option value="">General project task</option>
            {selected.project_objectives.filter(o => !o.is_completed).sort((a,b) => a.sort_order-b.sort_order).map(o => <option key={o.id} value={o.id}>{o.title}</option>)}
          </select>}
          <button type="button" disabled={!selected || save.isPending} className="px-3 py-2 bg-gold text-black rounded-lg font-semibold disabled:opacity-50" onClick={() => save.mutate(false)}>{personal ? 'Link privately' : 'Add to project'}</button>
        </>}
      {personal && task.project_id && <button type="button" disabled={save.isPending} onClick={() => save.mutate(true)}>Unlink</button>}
      <button type="button" onClick={() => setOpen(false)}>Close</button>
    </div>}
  </div>
}
