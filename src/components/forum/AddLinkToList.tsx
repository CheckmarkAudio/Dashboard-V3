import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchProjects, projectKeys } from '../../lib/queries/projects'
import { fetchProjectTools, projectToolKeys, saveProjectTools } from '../../lib/queries/projectTools'
import { appendShoppingLink, webLink } from '../../domain/projectTools/links'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { useToast } from '../Toast'
import { Button, Input, Modal } from '../ui'
import { ShoppingLink, useLinkDetails } from '../projects/ShoppingLink'

export default function AddLinkToList({ url }: { url: string }) {
  const [open, setOpen] = useState(false)
  if (!webLink(url)) return null
  return <>
    <button type="button" className="ml-2 rounded-md border border-current/30 px-2 py-1 text-xs font-semibold whitespace-nowrap hover:underline"
      onClick={e => { e.stopPropagation(); setOpen(true) }}>+ Add to list</button>
    {open && createPortal(<div className="relative z-[150]" onClick={e => e.stopPropagation()}><LinkPicker url={url} close={() => setOpen(false)} /></div>, document.body)}
  </>
}

function LinkPicker({ url, close }: { url: string; close: () => void }) {
  const { toast } = useToast()
  const client = useQueryClient()
  const { details, loading } = useLinkDetails(url)
  const [title, setTitle] = useState<string>()
  const [project, setProject] = useState('')
  const [destination, setDestination] = useState('')
  const projects = useQuery({ queryKey: projectKeys.list(), queryFn: fetchProjects })
  const { user, isAdmin } = useAuth()
  const myProjects = useQuery({
    queryKey: ['list-memberships', user?.id], enabled: !!user && !isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from('project_members').select('project_id').eq('member_id', user!.id)
      if (error) throw new Error(error.message)
      return data.map(m => m.project_id)
    },
  })
  const available = projects.data?.filter(p => p.status !== 'completed' && (isAdmin || p.owner_id === user?.id || myProjects.data?.includes(p.id)))
  const board = useQuery({ queryKey: projectToolKeys.board(project), queryFn: () => fetchProjectTools(project), enabled: !!project })
  const lists = board.data?.content.tools.filter(t => t.type === 'shopping') ?? []
  const name = title ?? details?.name ?? ''
  const save = useMutation({
    mutationFn: async () => {
      if (!details || !project || !name.trim() || !destination) throw new Error('Select a project and list.')
      if (destination === 'watch' || destination === 'task') {
        const { error } = await supabase.rpc('add_project_task', {
          p_project_id: project, p_title: (destination === 'watch' ? 'Watch ' : '') + name.trim() + '\n' + details.url,
        })
        if (error) throw new Error(error.message)
        for (const key of ['assigned-tasks','admin-assigned-tasks','team-assigned-tasks','studio-assigned-tasks','assign-page-member-tasks']) void client.invalidateQueries({queryKey:[key]})
      } else {
        if (!board.data) throw new Error('Reload the list.')
        if (client.getQueryData(['project-tools-draft',user?.id,project])) throw new Error('Save your open workspace changes first.')
        const next = appendShoppingLink(board.data.content, destination, {
          ...details, name: name.trim(), id: crypto.randomUUID(), done: false, measurementId: null,
        })
        const record = await saveProjectTools(project, board.data.revision, next)
        client.setQueryData(projectToolKeys.board(project), record)
      }
      void client.invalidateQueries({queryKey: projectKeys.all})
    },
    onSuccess: () => { toast('Added to ' + projects.data?.find(p => p.id === project)?.title, 'success'); close() },
    onError: () => { void board.refetch() },
  })
  const style = 'block w-full mt-1 rounded-lg border border-border bg-surface p-3 text-text'
  return <Modal open onClose={close} locked={save.isPending} title="Add to list" size="sm">
    <form onClick={e => e.stopPropagation()} onSubmit={e => { e.stopPropagation(); e.preventDefault(); if (!save.isPending && !loading) save.mutate() }}>
      <fieldset disabled={save.isPending} className="grid min-w-0 gap-4 text-sm">
        {details && <ShoppingLink item={details} />}
        <Input label="Title" maxLength={160} value={name} onChange={e => setTitle(e.target.value)} />
        <label>Project<select className={style} required value={project} onChange={e => { setProject(e.target.value); setDestination(''); save.reset() }}>
          <option value="">{available?.length === 0 && (isAdmin || !myProjects.isPending) ? 'No editable projects' : 'Choose project'}</option>
          {available?.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select></label>
        {project && <label>List<select className={style} required value={destination} onChange={e => { setDestination(e.target.value); save.reset() }}>
          <option value="">Choose list</option>
          <option value="task">Project tasks</option><option value="watch">Project tasks · Watch</option>
          {lists.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
          {board.data && <option value="new">+ New shopping list</option>}
        </select></label>}
        {(save.error || projects.error || myProjects.error || board.error) && <p role="alert">{save.error?.message || projects.error?.message || myProjects.error?.message || board.error?.message}</p>}
        <Button type="submit" disabled={loading || !destination || !name.trim()}>{loading ? 'Loading preview…' : 'Add'}</Button>
      </fieldset>
    </form>
  </Modal>
}
