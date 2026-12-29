import { useSavedTab } from '../../hooks/useSavedTab'
import { useState, type ReactNode, type ChangeEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { DndContext, DragOverlay, closestCenter, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowUp, ArrowDown, GripVertical, Plus, Upload } from 'lucide-react'
import { Button, Input } from '../ui'
import { useToast } from '../Toast'
import { PROJECT_SECTIONS, sectionOrder, moveSection, type ProjectSectionId } from '../../domain/projectTools/sections'
import type { ProjectTool, ToolType } from '../../domain/projectTools/model'
import { useProjectToolBoard } from './useProjectToolBoard'
import ProjectToolContent from './ProjectToolContent'
import { fetchProjectInspo, uploadProjectInspo, deleteProjectInspo, projectMediaKeys, PROJECT_MEDIA_UNAVAILABLE } from '../../lib/queries/projectMedia'
import './ProjectToolsBoard.css'
import './ProjectInlineWorkspace.css'

function Section({id,title,disabled,first,last,move,children}: {id:ProjectSectionId;title:string;disabled:boolean;first:boolean;last:boolean;move:(direction:number)=>void;children:ReactNode}) {
 const {attributes,listeners,setNodeRef,setActivatorNodeRef,transform,transition,isDragging}=useSortable({id,disabled})
 return <section ref={setNodeRef} className="project-inline-section" data-section={id} style={{transform:CSS.Transform.toString(transform),transition,opacity:isDragging?.3:1}} aria-labelledby={`inline-${id}`}>
  <header><h2 id={`inline-${id}`}>{title}</h2>{!disabled&&<div className="project-section-movers"><button type="button" disabled={first} aria-label={`Move ${title} up`} onClick={()=>move(-1)}><ArrowUp size={16}/></button><button type="button" disabled={last} aria-label={`Move ${title} down`} onClick={()=>move(1)}><ArrowDown size={16}/></button><button ref={setActivatorNodeRef} type="button" className="project-section-grip" {...attributes} {...listeners} aria-label={`Drag ${title} section`}><GripVertical size={19}/></button></div>}</header>
  {children}
 </section>
}
export default function ProjectInlineWorkspace({projectId,teamId,userId,summary,canEdit,objectives,taskCount,completedTasks,renderTasks,state,onEditProject}: {
 projectId:string;teamId:string;userId?:string|null;summary?:string|null;canEdit:boolean;objectives:{id:string;title:string}[];taskCount:number;completedTasks:number;
 renderTasks:(filter:'all'|'open'|'done')=>ReactNode;state:ReturnType<typeof useProjectToolBoard>;onEditProject:()=>void
}) {
 const {board,query,disabled,dirty,saving,saved,error,stale}=state
 const [filter,setFilter]=useSavedTab<'all'|'open'|'done'>('tasks:'+projectId,'open',['all','open','done'],new URLSearchParams(window.location.search).has('task')?'all':undefined)
 const [editingLayout,setEditingLayout]=useState(false)
 const [dragging,setDragging]=useState<ProjectSectionId|null>(null)
 const client=useQueryClient(),{toast}=useToast()
 const inspo=useQuery({queryKey:projectMediaKeys.inspo(projectId),queryFn:()=>fetchProjectInspo(projectId)})
 const upload=useMutation({mutationFn:(file:File)=>{if(!userId)throw new Error('Sign in to upload inspiration.');return uploadProjectInspo({projectId,teamId,userId,file})},onSuccess:()=>{void client.invalidateQueries({queryKey:projectMediaKeys.inspo(projectId)});toast('Inspiration image saved.','success')},onError:(e:Error)=>toast(e.message,'error')})
 const removeImage=useMutation({mutationFn:deleteProjectInspo,onSuccess:()=>{void client.invalidateQueries({queryKey:projectMediaKeys.inspo(projectId)});toast('Inspiration image removed.','success')},onError:(e:Error)=>toast(e.message,'error')})
 function uploadImage(e:ChangeEvent<HTMLInputElement>){const file=e.target.files?.[0];e.target.value='';if(file)upload.mutate(file)}
 const stored=sectionOrder(board?.sectionOrder)
 const order:ProjectSectionId[]=editingLayout ? stored : ['tasks',...stored.filter(id=>id!=='tasks' && id!=='summary')]
 function reorder(id:ProjectSectionId,target:ProjectSectionId){if(board&&!disabled)state.change({...board,sectionOrder:moveSection(board.sectionOrder,id,target)})}
 function drop(e:DragEndEvent){setDragging(null);if(e.over)reorder(e.active.id as ProjectSectionId,e.over.id as ProjectSectionId)}
 const typeFor:Partial<Record<ProjectSectionId,ToolType>>={notes:'note',shopping:'shopping',measurements:'measurements',blueprints:'sketch'}
 function toolContent(tool:ProjectTool){return <fieldset key={tool.id} disabled={disabled} className="project-inline-tool pt-tool-body"><Input aria-label={`${tool.type} title`} value={tool.title} maxLength={160} onChange={e=>state.changeTool({...tool,title:e.target.value})}/><ProjectToolContent inline tool={tool} tools={board?.tools??[]} change={state.changeTool} disabled={disabled} objectives={objectives} renderTasks={()=>renderTasks('all')}/></fieldset>}
 return <div className="project-inline-workspace project-tools" data-project-id={projectId}>
  {canEdit && <div className="project-inline-toolbar">
    <button className="focus-ring text-sm underline" type="button" aria-pressed={editingLayout} onClick={()=>setEditingLayout(!editingLayout)}>
      {editingLayout?'Finish editing layout':'Edit layout'}
    </button>
    <div><span role="status">{saving?'Saving…':dirty?'Unsaved layout or notes':saved?'Layout and notes saved':'Tasks save automatically'}</span>
    {dirty&&<Button disabled={saving} loading={saving} onClick={()=>void state.save()}>Save layout &amp; notes</Button>}</div>
  </div>}
  {(error||query.error)&&<div role="alert" className="pt-error"><p>{error||query.error?.message}</p><Button variant="secondary" onClick={()=>void state.reload()}>Load latest</Button>{dirty&&<><Button onClick={()=>void state.save()} disabled={saving}>Retry save</Button><Button variant="ghost" onClick={state.downloadDraft}>Download draft</Button></>}</div>}
  {query.isPending&&<p role="status">Loading notes and layout…</p>}
  {stale&&<p role="status" className="pt-error">Someone else updated this workspace. Your unsaved changes are kept; saving will check for conflicts.</p>}
  <DndContext sensors={state.sensors} collisionDetection={closestCenter} onDragStart={e=>setDragging(e.active.id as ProjectSectionId)} onDragCancel={()=>setDragging(null)} onDragEnd={drop}>
   <SortableContext items={order} strategy={verticalListSortingStrategy}>
    {order.map((id,index)=>{const title=PROJECT_SECTIONS.find(s=>s.id===id)!.title,type=typeFor[id],tools=board?.tools.filter(t=>t.type===type)??[];return <Section key={id} id={id} title={title} disabled={disabled||!board||!editingLayout} first={index===0} last={index===order.length-1} move={direction=>reorder(id,order[index+direction]!)}>
     {id==='summary'&&<><p className="project-inline-summary">{summary?.trim()||'No project description yet.'}</p>{canEdit&&<Button size="sm" variant="ghost" onClick={onEditProject}>Edit description</Button>}</>}
     {id==='tasks'&&<><div className="project-inline-task-controls"><div role="group" aria-label="Filter project tasks">{(['all','open','done'] as const).map(f=><button key={f} type="button" aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f==='done'?'Completed':f==='all'?'All':'Open'}</button>)}</div><span>{completedTasks} of {taskCount} checked off</span></div><div className="project-inline-tasks">{renderTasks(filter)}</div></>}
     {type&&<>{tools.map(toolContent)}{canEdit&&<Button variant="ghost" size="sm" iconLeft={<Plus size={15}/>} disabled={disabled||!board||(board.tools.length>=40)} onClick={()=>state.add(type)}>Add {id==='notes'?'note':id==='blueprints'?'blueprint':id==='shopping'?'shopping list':'measurements'}</Button>}{!tools.length&&!canEdit&&<p className="project-inline-empty">Nothing here yet.</p>}</>}
     {id==='inspo'&&<>{inspo.isError&&<p role="alert">{inspo.error.message}</p>}<div className="project-inline-inspo">{inspo.data?.images.map(image=><figure key={image.id}><img src={image.public_url} alt={image.title}/><figcaption>{image.title}</figcaption>{canEdit&&<Button variant="ghost" size="sm" disabled={removeImage.isPending} onClick={()=>{if(window.confirm(`Remove “${image.title}”?`))removeImage.mutate(image)}}>Remove image</Button>}</figure>)}</div>{canEdit&&inspo.data?.available&&<label className="project-inline-upload"><Upload size={16}/>{upload.isPending?'Uploading…':'Upload inspiration'}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={upload.isPending} onChange={uploadImage}/></label>}{inspo.isSuccess&&!inspo.data.available&&<p className="project-inline-empty">{PROJECT_MEDIA_UNAVAILABLE}</p>}</>}
    </Section>})}
   </SortableContext>
   <DragOverlay>{dragging&&<div className="project-section-drag-preview"><GripVertical size={20}/>{PROJECT_SECTIONS.find(s=>s.id===dragging)?.title}</div>}</DragOverlay>
  </DndContext>
 </div>
}
