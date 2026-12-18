import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { projectDetailPath } from '../../app/projectPaths'
import { createTool, validateBoard, type ToolBoard, type ProjectTool } from '../../domain/projectTools/model'
import { fetchProjects, fetchProjectDetail, projectKeys } from '../../lib/queries/projects'
import { fetchProjectTools, projectToolKeys, saveProjectTools } from '../../lib/queries/projectTools'
import { isSampleMode } from '../../preview/sampleMode'
import { useProjectToolBoard } from '../projects/useProjectToolBoard'
import { Shopping } from '../projects/ProjectToolContent'
import { Button } from '../ui'
import { useSavedTab } from '../../hooks/useSavedTab'

const ignoreDirty = () => {}
type List = Extract<ProjectTool, {type:'shopping'}>

export default function ShoppingLists() {
  const projects = useQuery({queryKey: projectKeys.list(), queryFn: fetchProjects})
  if (projects.isPending) return <p>Loading projects…</p>
  if (projects.isError) return <button onClick={() => projects.refetch()}>Retry loading projects</button>
  return <ProjectPicker projects={projects.data}/>
}

type Projects = Awaited<ReturnType<typeof fetchProjects>>
function ProjectPicker({ projects }: {projects: Projects}) {
  const {user} = useAuth()
  const [selected, select] = useSavedTab('shopping-project', projects[0]?.id ?? '', ['', ...projects.map(p=>p.id)])
  const [linked,setLinked] = useState('')
  const project = projects.find(p => p.id === selected)
  return <div className="task-collection">
    <div className="collection-bar">
      <select aria-label="Shopping project" value={project?.id ?? ''} onChange={e => {setLinked(''); select(e.target.value)}}>
        <option value="">Draft lists · this device</option>
        {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
      </select>
      {project && <Link to={projectDetailPath(project.id)}>Open project ↗</Link>}
    </div>
    {project ? <ProjectShopping key={project.id} id={project.id} linked={linked} /> :
      <DraftLists key={user?.id} projects={projects} onLinked={(id,list)=>{setLinked(list); select(id)}}/>}
  </div>
}

function DraftLists({projects,onLinked}:{projects:Projects;onLinked:(id:string,list:string)=>void}) {
  const {user} = useAuth()
  const client = useQueryClient()
  const key = 'checkmark:shopping-drafts:' + user?.id
  const [storageError, warn] = useState(false)
  const [board,setBoard] = useState<ToolBoard>(() => {
    if (user && !isSampleMode()) {
      try {
        const data = JSON.parse(localStorage.getItem(key) || 'null')
        if (data) { validateBoard(data); return data }
      } catch { /* No readable draft. */ }
    }
    return {version:1,tools:[]}
  })
  function change(next:ToolBoard) {
    setBoard(next)
    if (!user || isSampleMode()) return
    try {localStorage.setItem(key,JSON.stringify(next)); warn(false)} catch {warn(true)}
  }
  const [target,setTarget] = useState('')
  const link = useMutation({
    mutationFn: async (list:List) => {
      if (client.getQueryData(['project-tools-draft',user?.id,target])) throw new Error('Save the project draft first.')
      const current = await fetchProjectTools(target)
      if (current.content.tools.some(t=>t.id===list.id)) throw new Error('This list is already linked.')
      if (current.content.tools.length>=40) throw new Error('This project is full.')
      return saveProjectTools(target,current.revision,{...current.content,tools:[...current.content.tools,list]})
    },
    onSuccess: (record,list) => {
      client.setQueryData(projectToolKeys.board(record.project_id),record)
      void client.invalidateQueries({queryKey:['projects','card-meta']})
      change({...board,tools:board.tools.filter(t=>t.id!==list.id)})
      onLinked(record.project_id,list.id)
    }
  })
  return <>
    {storageError && <p role="alert">Device storage unavailable. Keep this tab open.</p>}
    <fieldset disabled={link.isPending} className="min-w-0">
      <ListEditor board={board} editable change={change} scope="drafts" linkAction={list=>
        <div className="collection-bar">
          <select aria-label="Link to project" value={target} onChange={e=>setTarget(e.target.value)}>
            <option value="">Choose project</option>
            {projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          <Button disabled={!target || link.isPending} onClick={()=>link.mutate(list)}>Add to project</Button>
        </div>}/>
    </fieldset>
    {link.error && <p role="alert">{link.error.message}</p>}
  </>
}

function ProjectShopping({ id, linked }: {id: string; linked:string}) {
  const {isAdmin, profile} = useAuth()
  const detail = useQuery({queryKey:projectKeys.detail(id),queryFn:()=>fetchProjectDetail(id)})
  const member = detail.data?.currentMemberId ?? profile?.id
  const editable = !!detail.data && detail.data.project.status !== 'archived' &&
    (isAdmin || detail.data.project.owner_id === member || detail.data.members.some(m => m.member_id === member))
  const state = useProjectToolBoard(id, editable, ignoreDirty, 0)
  const {board,query,change,dirty,saved,saving,stale,error} = state
  if (query.isError || detail.isError) return <button onClick={()=>{void query.refetch(); void detail.refetch()}}>Retry loading shopping lists</button>
  if (!board || !detail.data) return <p>Loading lists…</p>
  return <div className="project-tools" data-project-id={id}>
    <div role="status" className="collection-bar">
      {error || (stale ? 'Project changed. Review your draft.' : saving ? 'Saving…' : dirty ? 'Unsaved' : saved ? 'Saved' : '')}
      {dirty && !stale && <button disabled={saving} onClick={state.save}>Save now</button>}
      {(stale || error) && <><button onClick={state.downloadDraft}>Download draft</button><button onClick={state.reload}>Reload project</button></>}
    </div>
    <ListEditor board={board} editable={editable} change={change} scope={id} linked={linked}/>
  </div>
}

function ListEditor({board,editable,change,scope,linkAction,linked}:{
  board:ToolBoard; editable:boolean; change:(next:ToolBoard)=>void; scope:string; linked?:string
  linkAction?:(list:List)=>React.ReactNode
}) {
  const [name,setName] = useState('')
  const [creating,setCreating] = useState(false)
  const [active,choose] = useSavedTab('shopping-list:'+scope,'',board.tools.map(t=>t.id), linked || undefined)
  function changeTool(tool:ProjectTool) {
    change({...board,tools:board.tools.map(t=>t.id===tool.id?tool:t)})
  }
  const lists = board.tools.filter((tool): tool is List => tool.type === 'shopping')
  const list = lists.find(t=>t.id===active) ?? lists[0]
  return <div className="project-tools">
    <div className="collection-bar">
      {lists.map(t=><button key={t.id} aria-pressed={list?.id===t.id} onClick={()=>choose(t.id)}>
        {t.title} · {t.items.filter(i=>i.done).length}/{t.items.length}
      </button>)}
      {editable && list && <button aria-expanded={creating} onClick={()=>setCreating(!creating)}>+ New list</button>}
    </div>
    {editable && (creating || !list) && <form className="collection-bar" onSubmit={event=>{
      event.preventDefault()
      if (!name.trim() || board.tools.length >= 40) return
      const tool = {...createTool('shopping'),title:name.trim()}
      change({...board,tools:[...board.tools,tool]})
      choose(tool.id); setCreating(false); setName('')
    }}>
      <input aria-label="Shopping list name" placeholder="List name" maxLength={160} value={name} onChange={e=>setName(e.target.value)}/>
      <Button type="submit" disabled={!name.trim() || board.tools.length>=40}>{linkAction ? 'Save draft' : 'Add to project'}</Button>
    </form>}
    {!editable && !list && <p>No shopping lists in this project.</p>}
    {list && linkAction?.(list)}
    {list && <fieldset key={list.id} disabled={!editable} className="project-inline-tool pt-tool-body">
      <Shopping compact tool={list} change={changeTool} measurements={board.tools.flatMap(t=>t.type==='measurements'? t.entries:[])}/>
    </fieldset>}
  </div>
}
