import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Check, CheckSquare, FolderKanban, Menu, Plus } from 'lucide-react'
import logo from '../assets/checkmark-audio-logo.png'
import '../components/workbench/Workbench.css'
import './ProjectListDraft.css'

type Task = { id: number; title: string; done: boolean; context?: string }
const initialTasks: Task[] = [
 {id:1,title:'Make every section interactive and easy to navigate',done:false,context:'Website experience · Bridget'},
 {id:2,title:'Explain what is included in a free consultation',done:false,context:'Frequently asked questions'},
 {id:3,title:'Add information for first-time recording artists',done:false,context:'Frequently asked questions'},
 {id:4,title:'List the file formats clients receive after a session',done:false,context:'Frequently asked questions'},
 {id:5,title:'Explain how remote mixing works',done:false,context:'Services · Gavin'},
 {id:6,title:'Add a “what to bring to your session” checklist',done:false},
 {id:7,title:'Describe recording options for full bands',done:false},
 {id:8,title:'Render the clip art in the new visual style',done:false,context:'Visual design'},
 {id:9,title:'Create a consistent file naming template',done:true},
 {id:10,title:'Color correct the studio photos',done:true},
 {id:11,title:'Create the gallery photo folder',done:true},
 {id:12,title:'Refine the beveled edges',done:true},
 {id:13,title:'Update the background textures',done:true},
 {id:14,title:'Arrange the page layouts',done:true},
]

export default function ProjectListDraft() {
 const [params,setParams]=useSearchParams()
 const variant=params.get('view')==='plain'?'plain':'module'
 const [tasks,setTasks]=useState(initialTasks)
 const [filter,setFilter]=useState('All')
 const [newTask,setNewTask]=useState('')
 const [summary,setSummary]=useState('A fresh home for Checkmark Audio. Make the services clear, show the studio at its best, and help people book their first session.')
 const [notes,setNotes]=useState('Keep the wording friendly and straightforward.\nGavin: review the recording and mixing information.\nBridget: review the visuals and final page layout.')
 const [shopping,setShopping]=useState([{name:'USB-C cable for the studio camera',done:false},{name:'Replacement pop filter',done:true}])
 const [menu,setMenu]=useState(false)
 const done=tasks.filter(t=>t.done).length
 const visible=tasks.filter(t=>filter==='All'||(filter==='Completed'?t.done:!t.done))
 function addTask(event:FormEvent) {event.preventDefault();if(!newTask.trim())return;setTasks(t=>[...t,{id:Date.now(),title:newTask.trim(),done:false}]);setNewTask('');setFilter('All')}
 return <div className="workbench-shell project-list-draft">
  <div className="pld-draftbar"><strong>CLICKABLE DRAFT</strong><span>Sample tasks · changes stay in this preview</span><button onClick={()=>{setTasks(initialTasks);setFilter('All')}}>Reset tasks</button></div>
  <header className="pld-header"><button aria-label="Toggle projects sidebar" aria-expanded={menu} onClick={()=>setMenu(!menu)}><Menu size={22}/></button><img src={logo} alt="Checkmark Audio"/><span><strong>Checkmark Audio</strong><small>WORKSPACE</small></span><Link to="/projects"><FolderKanban size={18}/> Projects</Link></header>
  <div className="pld-comparison"><span>Choose a draft to try</span><div role="group" aria-label="Task list design"><button aria-pressed={variant==='module'} onClick={()=>setParams({view:'module'})}>A · Notepad module</button><button aria-pressed={variant==='plain'} onClick={()=>setParams({view:'plain'})}>B · List on the page</button></div></div>
  <div className="pld-body">
   <aside className={`workbench-project-tools pld-sidebar ${menu?'is-open':''}`}><header><h2>Projects</h2></header><Link className="workbench-new-project" to="/projects"><ArrowLeft size={16}/> All projects</Link><nav className="workbench-project-switcher" aria-label="Project context"><p>Your projects</p><span>EDITS TO WORKSPACE APP</span><span>STUDIO GLOW-UP</span><span>BRAINSTORMING</span><span className="pld-current">CheckmarkAudio.com RELAUNCH</span></nav><p className="pld-sidebar-note">Same wood. Same project.<br/>Everything ready to use.</p></aside>
   <main className="pld-canvas"><article className={`workbench-expanded-project pld-project pld-${variant}`}>
    <div className="pld-project-heading"><div><small>PROJECTS / WEBSITE</small><h1>CheckmarkAudio.com RELAUNCH</h1></div><span className="pld-status">Active</span></div>
    <textarea className="pld-summary" aria-label="Project description" value={summary} onChange={e=>setSummary(e.target.value)} rows={2}/>
    <section className="pld-task-section" aria-label={variant==='module'?'Project task notepad':'Project task list'}>
     <header className="pld-list-heading"><div><CheckSquare size={20}/><h2>{variant==='module'?'Project notepad':'Tasks'}</h2></div><span aria-live="polite">{done} of {tasks.length} checked off</span></header>
     <div className="pld-list-controls"><div role="group" aria-label="Filter tasks">{['All','Open','Completed'].map(f=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div><span>Click a name to edit</span></div>
     <ul className="pld-tasks">{visible.map(task=><li key={task.id} className={task.done?'is-done':''}><input type="checkbox" checked={task.done} aria-label={`Complete: ${task.title}`} onChange={()=>setTasks(current=>current.map(t=>t.id===task.id?{...t,done:!t.done}:t))}/><div><textarea rows={1} aria-label={`Task name: ${task.title}`} value={task.title} onChange={e=>setTasks(current=>current.map(t=>t.id===task.id?{...t,title:e.target.value}:t))}/>{task.context&&<small>{task.context}</small>}</div>{task.done&&<Check size={15} aria-hidden="true"/>}</li>)}</ul>
     {visible.length===0&&<p className="pld-empty">No {filter.toLowerCase()} tasks.</p>}
     <form className="pld-add" onSubmit={addTask}><Plus size={18}/><input aria-label="New task" placeholder="Add a task…" value={newTask} onChange={e=>setNewTask(e.target.value)}/><button disabled={!newTask.trim()}>Add task</button></form>
    </section>
    <div className="pld-supporting"><section><h2>Notes</h2><textarea aria-label="Project notes" value={notes} rows={5} onChange={e=>setNotes(e.target.value)}/></section><section><h2>Shopping list</h2>{shopping.map((item,i)=><label key={item.name}><input type="checkbox" checked={item.done} onChange={()=>setShopping(previous=>previous.map((s,j)=>i===j?{...s,done:!s.done}:s))}/><span style={{textDecoration:item.done?'line-through':undefined}}>{item.name}</span></label>)}</section></div>
    <p className="pld-footer">Try checking off, editing, and adding tasks. Switch A/B above to compare the same list.</p>
   </article></main>
  </div>
 </div>
}
