import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CirclePlay } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { assignCustomTaskToMembers, completeAssignedTask, fetchTeamAssignedTasks } from '../../lib/queries/assignments'
import { fetchTeamMembers, teamMemberKeys } from '../../lib/queries/teamMembers'
import { submitTaskRequest, taskRequestKeys } from '../../lib/queries/taskRequests'
import { adminTaskKeys } from '../../lib/queries/adminTasks'
import { webLink } from '../../domain/projectTools/links'
import { useLinkDetails } from '../projects/ShoppingLink'
import { Button } from '../ui'
import { useToast } from '../Toast'

export default function WatchList() {
  const {profile, isAdmin} = useAuth()
  const {toast} = useToast()
  const client = useQueryClient()
  const me = profile?.id ?? ''
  const [viewer, setViewer] = useState('')
  const [url, setUrl] = useState('')
  const [title, setTitle] = useState('')
  const [filter, setFilter] = useState('Mine')
  const {details} = useLinkDetails(url)
  const roster = useQuery({queryKey:teamMemberKeys.list(),queryFn:fetchTeamMembers,enabled:isAdmin})
  const tasks = useQuery({queryKey:['team-assigned-tasks',me,'all'],
    queryFn:()=>fetchTeamAssignedTasks(me,{includeCompleted:true}), enabled:!!me, refetchInterval:30000})
  const videos = (tasks.data ?? []).filter(t=>t.category==='Watch list')
  const groups = {
    Mine: videos.filter(t=>!t.is_completed && t.assigned_to===me),
    Team: videos.filter(t=>!t.is_completed),
    Watched: videos.filter(t=>t.is_completed),
  }
  function refresh() {
    for (const queryKey of [['team-assigned-tasks'],['assigned-tasks'],['projects'],adminTaskKeys.all,taskRequestKeys.all]) {
      void client.invalidateQueries({queryKey})
    }
  }
  const add = useMutation({
    mutationFn: async () => {
      const link = webLink(url.trim())
      if (!link) throw new Error('Enter a valid video link.')
      const recipient = viewer || me
      if (groups.Team.some(t=>t.assigned_to===recipient && t.description===link)) throw new Error('Already on this watch list.')
      const name = title.trim() || (details?.name === 'watch' ? '' : details?.name) || new URL(link).hostname
      const payload = {title:'Watch: ' + name, description:link, category:'Watch list'}
      if (isAdmin) await assignCustomTaskToMembers([recipient],payload)
      else await submitTaskRequest(payload)
      return recipient
    },
    onSuccess: recipient=>{
      setTitle(''); setUrl(''); setFilter(recipient===me?'Mine':'Team')
      refresh()
      toast(isAdmin ? 'Watch task added' : 'Watch task sent for approval','success')
    },
  })
  const toggle = useMutation({
    mutationFn: ({id,done}:{id:string;done:boolean})=>completeAssignedTask(id,done),
    onSuccess:refresh,
  })
  return <div className="task-collection">
    <form className="collection-bar" onSubmit={event=>{event.preventDefault(); if(!add.isPending) add.mutate()}}>
      <input aria-label="Video link" placeholder="Paste a YouTube or video link" value={url} maxLength={4096} disabled={add.isPending} onChange={e=>setUrl(e.target.value)}/>
      <input aria-label="Video title" placeholder={details?.name || 'Title (optional)'} value={title} maxLength={150} disabled={add.isPending} onChange={e=>setTitle(e.target.value)}/>
      {isAdmin && <select aria-label="Assign video to" value={viewer} disabled={add.isPending} onChange={e=>setViewer(e.target.value)}>
        <option value="">Me</option>
        {roster.data?.filter(p=>p.id!==me && p.status==='active').map(p=><option key={p.id} value={p.id}>{p.display_name}</option>)}
      </select>}
      <Button type="submit" disabled={!url.trim() || add.isPending || !me}>{isAdmin?'Add video':'Request task'}</Button>
    </form>
    {isAdmin && roster.isError && <button onClick={()=>roster.refetch()}>Retry loading team</button>}
    {(add.error || toggle.error) && <p role="alert">{(add.error ?? toggle.error)?.message}</p>}
    <div className="collection-bar">
      {Object.entries(groups).map(([label,items])=><button key={label} aria-pressed={label===filter} onClick={()=>setFilter(label)}>{label} · {items.length}</button>)}
    </div>
    {tasks.isPending ? <p>Loading videos…</p> : tasks.isError ? <button onClick={()=>tasks.refetch()}>Retry loading videos</button> :
      groups[filter as keyof typeof groups].length===0 ? <p>No videos here yet.</p> :
      groups[filter as keyof typeof groups].map(task=>{
        const href=webLink(task.description)
        return <div key={task.id} className="watch-row">
          <input type="checkbox" aria-label={task.title} checked={task.is_completed} disabled={!task.can_complete || toggle.isPending} onChange={e=>toggle.mutate({id:task.id,done:e.target.checked})}/>
          <div>{href ? <a href={href} target="_blank" rel="noreferrer"><CirclePlay size={19}/>{task.title}</a> : task.title}
            <small>{task.assigned_to_name || 'Unassigned'}</small>
          </div>
        </div>
      })}
  </div>
}
