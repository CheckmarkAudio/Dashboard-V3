import { useEffect, useRef, useState, type FormEvent, type CSSProperties } from 'react'
import { CalendarDays, Check, CheckSquare, ChevronLeft, ChevronRight, FolderKanban, Link, Menu, MessageCircle, MessageSquare, Plus, Send, Settings, Users, X, ArrowUpRight, Music2, Search, SlidersHorizontal, Grid2X2, List } from 'lucide-react'
import { useFocusTrap } from '../hooks/useFocusTrap'
import logo from '../assets/checkmark-audio-logo.png'
import './DesktopWorkspaceDraft.css'
import './CmsaWorkspaceTheme.css'

type Tab = 'Projects' | 'My tasks' | 'Calendar' | 'Forum' | 'Messages'
const tabs = [{ name: 'Projects', icon: FolderKanban }, { name: 'My tasks', icon: CheckSquare }, { name: 'Calendar', icon: CalendarDays }, { name: 'Forum', icon: MessageSquare }, { name: 'Messages', icon: MessageCircle }] as const
const people = ['Bridget Reinhard', 'Tony Rivera'] as const
const projects = [
  { name: 'Studio glow-up', description: 'Make room for the next great session.', category: 'THE STUDIO', count: '2 of 5 tasks complete', percent: 40, tone: 'apricot', art: 'patchbay' },
  { name: 'Website relaunch', description: 'A fresh home for Checkmark Audio.', category: 'THE WEBSITE', count: '4 of 6 tasks complete', percent: 66, tone: 'sage', art: 'website' },
  { name: 'Ideas & inspiration', description: 'Good ideas start with a little sharing.', category: 'THE NEXT THING', count: '1 of 4 tasks complete', percent: 25, tone: 'plum', art: 'brainstorm' },
  { name: 'Workspace improvements', description: 'Small changes that make work easier.', category: 'THE WORKSPACE', count: '3 of 8 tasks complete', percent: 38, tone: 'wheat', art: 'app' },
  { name: 'Recording sessions', description: 'Plan, record, and make something great.', category: 'THE MUSIC', count: '2 of 7 tasks complete', percent: 29, tone: 'olive', art: 'mic' },
  { name: 'Finished releases', description: 'The work we’ve brought across the finish line.', category: 'THE ARCHIVE', count: '6 of 6 tasks complete', percent: 100, tone: 'ivory', art: 'cd' },
]
const startingTasks = [{ title: 'Share a video reference with Bridget', project: 'Ideas & inspiration', done: false }, { title: 'Review the new homepage', project: 'Website relaunch', done: false }, { title: 'Choose the studio lighting', project: 'Studio glow-up', done: false }]
type Message = { person: string; text: string; mine: boolean }

/** Local-only interaction draft. No network calls, real sends, or saved changes. */
export default function DesktopWorkspaceDraft() {
  const [tab, setTab] = useState<Tab>('Projects')
  const [tools, setTools] = useState(false)
  const [pageTools, setPageTools] = useState(false)
  const [wideWindow, setWideWindow] = useState(() => window.matchMedia('(min-width: 1100px)').matches)
  const [projectToolsCollapsed, setProjectToolsCollapsed] = useState(false)
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1100px)')
    const resize = () => {
      setWideWindow(media.matches)
      setPageTools(false)
      setProjectToolsCollapsed(false)
    }
    media.addEventListener('change', resize)
    return () => media.removeEventListener('change', resize)
  }, [])
  const dockProjectTools = tab === 'Projects' && wideWindow && !projectToolsCollapsed
  const [projectFilter, setProjectFilter] = useState('All')
  const [projectView, setProjectView] = useState('Grid')
  const [projectSize, setProjectSize] = useState('Medium')
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState('')
  const [picker, setPicker] = useState(false)
  const [filter, setFilter] = useState('')
  const [notice, setNotice] = useState('')
  const [person, setPerson] = useState<string>(people[0])
  const [reply, setReply] = useState('')
  const [messages, setMessages] = useState<Message[]>([{ person: people[0], text: 'Found a video you think I should see? Send it my way!', mine: false }, { person: people[1], text: 'Let’s compare ideas for the studio this week.', mine: false }])
  const [tasks, setTasks] = useState(startingTasks)
  const [newTask, setNewTask] = useState('')
  const [addingTask, setAddingTask] = useState(false)
  const [project, setProject] = useState<string | null>(null)
  const [week, setWeek] = useState(0)
  const [forumOpen, setForumOpen] = useState(false)
  const [forumReply, setForumReply] = useState('')
  const [forumReplies, setForumReplies] = useState<string[]>([])
  const input = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const drawer = useRef<HTMLElement>(null)
  useFocusTrap(dialog, picker || Boolean(project))
  useFocusTrap(drawer, tools || pageTools)
  const switchTab = (name: Tab) => { setTab(name); setNotice(''); setTools(false); setPageTools(false); setSearch('') }
  const sendPreview = (recipient: string) => {
    if (!draft.trim()) return
    setMessages(previous => [...previous, { person: recipient, text: draft.trim(), mine: true }])
    setPerson(recipient)
    setPicker(false)
    setDraft('')
    setFilter('')
    setNotice(`Preview sent to ${recipient.split(' ')[0]}. Nothing was sent to a real coworker.`)
  }
  function submitReply(event: FormEvent) {
    event.preventDefault()
    if (!reply.trim()) return
    setMessages(previous => [...previous, { person, text: reply.trim(), mine: true }])
    setReply('')
    setNotice('Preview message added. Nothing was sent to a real coworker.')
  }
  const visiblePeople = people.filter(name => name.toLowerCase().includes(filter.toLowerCase()))
  const visibleProjects = projects.filter(p => (projectFilter === 'All' || (projectFilter === 'Completed' ? p.percent === 100 : p.percent < 100)) && p.name.toLowerCase().includes(search.toLowerCase()))
  const renderProjectTools = (docked: boolean) => <><header><h2>Projects</h2><button aria-label={docked ? "Collapse project tools" : "Close project tools"} onClick={()=>docked ? setProjectToolsCollapsed(true) : setPageTools(false)}>{docked ? <ChevronLeft size={18}/> : <X size={21}/>}</button></header><button className="dd-primary dd-new-project" onClick={()=>{setPageTools(false);setProject('New project')}}><Plus size={18}/>New project</button><div className="dd-project-stats"><span><strong>6</strong> projects</span><span><strong>5</strong> active</span><span><strong>1</strong> completed</span><span><strong>18/36</strong> tasks done</span></div><h3>Show projects</h3><div className="dd-filter-options">{['All','Active','Completed'].map(f=><button key={f} aria-pressed={projectFilter===f} onClick={()=>setProjectFilter(f)}>{f}<span>{f==='All'?'6':f==='Active'?'5':'1'}</span>{projectFilter===f && <Check size={15}/>}</button>)}</div><h3>View</h3><div className="dd-view-options">{['Grid','List'].map(v=><button key={v} aria-pressed={projectView===v} onClick={()=>setProjectView(v)}>{v==='Grid'?<Grid2X2 size={16}/>:<List size={16}/>} {v}</button>)}</div><h3>Card size</h3><div className="dd-view-options">{['Small','Medium'].map(v=><button key={v} aria-pressed={projectSize===v} onClick={()=>setProjectSize(v)}>{v}</button>)}</div>{!docked && <button className="dd-secondary dd-show-projects" onClick={()=>setPageTools(false)}>Show projects <ChevronRight size={17}/></button>}</>
  return <div className={`desktop-draft dd-compact ${tab === 'Projects' ? 'dd-project-page' : ''}`}>
    <div className="dd-preview"><span><span className="dd-preview-dot" /> CLICKABLE DRAFT</span><span>Installed computer app · Sample content · Nothing sends</span></div>
    <header className="dd-header">
      <div className="dd-banner-row">
        <button className="dd-tools-button" onClick={() => setTools(true)} aria-expanded={tools} aria-label="Open workspace menu"><Menu size={21}/></button>
        <div className="dd-brand"><img src={logo} alt="Checkmark Audio"/><div><strong>Checkmark</strong><span>WORKSPACE</span></div></div>
        <form className="dd-header-search" role="search" onSubmit={e=>{e.preventDefault(); const found=tabs.find(t=>t.name.toLowerCase().includes(search.toLowerCase())); if(found && search.trim())switchTab(found.name)}}><Search size={15}/><input aria-label="Search projects or go to a page" placeholder="Search projects or go to a page…" value={search} onChange={e=>setSearch(e.target.value)}/>{search && <button type="button" aria-label="Clear search" onClick={()=>setSearch('')}><X size={14}/></button>}</form>
        <span className="dd-avatar dd-me" title="Previewing Gavin’s workspace">G</span>
      </div>
      <div className="dd-navigation-row">
        <nav aria-label="Main workspace navigation" className="dd-tabs">
          {tabs.map(({ name, icon: Icon }) => <button key={name} onClick={() => switchTab(name)} aria-current={tab === name ? 'page' : undefined} className={`${tab === name ? 'selected' : ''} ${name === 'Messages' ? 'dd-messages-tab' : ''}`}><Icon size={18}/><span>{name}</span>{name === 'Messages' && <span className="dd-count">2</span>}</button>)}
        </nav>
        <form onSubmit={event => { event.preventDefault(); if (draft.trim()) setPicker(true) }} className="dd-share-form dd-inline-share">
          <Link size={20}/><input ref={input} aria-label="Paste a link or write a message" placeholder="Paste a link to send…" value={draft} onChange={event => setDraft(event.target.value)} onPaste={event => { const pasted = event.clipboardData.getData('text'); if (pasted.trim()) { event.preventDefault(); const el = event.currentTarget; setDraft(draft.slice(0, el.selectionStart ?? draft.length) + pasted + draft.slice(el.selectionEnd ?? draft.length)); setPicker(true) } }} maxLength={10000}/>
          <button type="submit" disabled={!draft.trim()} aria-label="Choose who to send to">Send <ChevronRight size={18}/></button>
        </form>
      </div>
    </header>
    <div className={`dd-body ${dockProjectTools ? 'dd-tools-docked' : ''}`}>
      {dockProjectTools && <aside className="dd-project-drawer dd-project-dock" aria-label="Project tools">{renderProjectTools(true)}</aside>}
      {tab === 'Projects' && !dockProjectTools && <aside className="dd-page-rail" aria-label="Project controls"><button onClick={()=>wideWindow ? setProjectToolsCollapsed(false) : setPageTools(true)} aria-label="Open project tools" aria-expanded={pageTools}><SlidersHorizontal size={19}/><span>Project tools</span></button></aside>}
      {notice && <div className="dd-notice" role="status"><Check size={18}/><span>{notice}</span><button onClick={() => {setTab('Messages'); setNotice('')}}>View message <ArrowUpRight size={15}/></button><button aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={16}/></button></div>}
      <main aria-label={tab === 'Projects' ? 'Projects canvas' : tab}>
        {tab !== 'Projects' && <div className="dd-page-heading"><div><p className="dd-eyebrow">YOUR WORKSPACE, SIMPLIFIED</p><h1>{tab === 'My tasks' ? 'My tasks' : tab}</h1><p>{({ Projects: 'A little focus. A lot of progress.', 'My tasks': 'One thing at a time. You’ve got this.', Calendar: 'A clear view of what’s coming up.', Forum: 'Ideas and conversations for the whole team.', Messages: 'Your people, one click away.' })[tab]}</p></div>
          {tab === 'My tasks' && <button className="dd-secondary" onClick={() => setAddingTask(true)}><Plus size={18}/>Add task</button>}
          {tab === 'Messages' && <button className="dd-primary" onClick={() => input.current?.focus()}><Send size={18}/>Send something</button>}
        </div>}
        {tab === 'Projects' && <><div className={`dd-projects ${projectView === 'List' ? 'dd-list-view' : ''} ${projectSize === 'Small' ? 'dd-small-cards' : ''}`}>{visibleProjects.map(p => <button key={p.name} className={`dd-project dd-tone-${p.tone}`} onClick={() => setProject(p.name)}><div className={`dd-project-art ${p.tone}`}><span className="dd-project-symbol" aria-hidden="true" style={{'--project-art': `url("/project-art/${p.art}.png")`} as CSSProperties}/><span>{p.category}</span><ArrowUpRight size={20}/></div><div className="dd-project-info"><span className="dd-status">{p.percent === 100 ? 'COMPLETED' : 'IN PROGRESS'}</span><h2>{p.name}</h2><p>{p.description}</p><div className="dd-progress"><span style={{width: `${p.percent}%`}}/></div><div className="dd-card-bottom"><span>{p.count}</span><span className="dd-avatar">{p.name === 'Studio glow-up' ? 'B' : 'G'}</span></div></div></button>)}</div>{visibleProjects.length === 0 && <div className="dd-empty"><h2>No matching projects</h2><button className="dd-secondary" onClick={()=>{setSearch('');setProjectFilter('All')}}>Show all projects</button></div>}</>}
        {tab === 'My tasks' && <section className="dd-panel dd-task-list"><div className="dd-panel-title"><h2>Up next</h2><span>{tasks.filter(t => !t.done).length} to do</span></div>{tasks.map((task, i) => <label key={i} className={`dd-task ${task.done ? 'done' : ''}`}><input type="checkbox" checked={task.done} onChange={() => setTasks(items => items.map((t, n) => n === i ? {...t, done: !t.done} : t))}/><span><strong>{task.title}</strong><small>{task.project}</small></span><span className="dd-task-day">This week</span></label>)}{addingTask && <form className="dd-add-task" onSubmit={e => {e.preventDefault(); if(newTask.trim()) {setTasks(items => [...items, {title: newTask, project:'My tasks', done:false}]); setNewTask('');setAddingTask(false)}}}><input autoFocus placeholder="What needs doing?" aria-label="New task" value={newTask} onChange={e=>setNewTask(e.target.value)}/><button className="dd-primary" disabled={!newTask.trim()}>Add task</button></form>}</section>}
        {tab === 'Calendar' && <section className="dd-panel"><div className="dd-panel-title"><h2>{week === 0 ? 'December 7–13, 2026' : week === 1 ? 'December 14–20, 2026' : 'December 21–27, 2026'}</h2><div className="dd-calendar-controls"><button aria-label="Previous week" disabled={week === 0} onClick={()=>setWeek(w=>w-1)}><ChevronLeft size={20}/></button><button onClick={()=>setWeek(0)}>This week</button><button aria-label="Next week" disabled={week === 2} onClick={()=>setWeek(w=>w+1)}><ChevronRight size={20}/></button></div></div><div className="dd-calendar">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((day, i)=><div key={day} className={i===3 && week===0?'today':''}><span>{day}</span><strong>{7+i+week*7}</strong>{(i===1 || i===3) && <button onClick={()=>setProject(i===1?'Studio session':'Team catch-up')}><span>{i===1?'11:00 AM':'2:00 PM'}</span>{i===1?'Studio session':'Team catch-up'}</button>}</div>)}</div></section>}
        {tab === 'Forum' && <section className="dd-panel"><div className="dd-panel-title"><h2>Team conversations</h2><span>Everyone’s welcome</span></div><button className="dd-forum-topic" onClick={()=>setForumOpen(!forumOpen)} aria-expanded={forumOpen}><span className="dd-topic-icon"><MessageSquare size={24}/></span><div><h2>Ideas for the studio</h2><p>Bridget · Share something that caught your eye.</p></div><span>{2+forumReplies.length} replies</span><ChevronRight size={20}/></button>{forumOpen && <div className="dd-forum-thread"><p><strong>Bridget</strong> What would make the studio feel even better?</p><p><strong>Tony</strong> A little warmer lighting by the mixing desk.</p>{forumReplies.map((text,i)=><p key={i}><strong>You</strong> {text}</p>)}<form className="dd-add-task" onSubmit={e=>{e.preventDefault();if(forumReply.trim()){setForumReplies(r=>[...r,forumReply]);setForumReply('')}}}><input aria-label="Reply to the team" placeholder="Add your idea…" value={forumReply} onChange={e=>setForumReply(e.target.value)}/><button className="dd-primary" disabled={!forumReply.trim()}>Post preview</button></form></div>}</section>}
        {tab === 'Messages' && <section className="dd-inbox dd-panel"><aside aria-label="Conversations"><h2>Conversations</h2>{people.map(name=><button key={name} className={person===name?'selected':''} onClick={()=>setPerson(name)}><span className={`dd-avatar ${name===people[0]?'dd-bridget':''}`}>{name[0]}</span><div><strong>{name.split(' ')[0]}</strong><span>{messages.filter(m=>m.person===name).slice(-1)[0]?.text}</span></div><ChevronRight size={16}/></button>)}</aside><div className="dd-conversation"><header><span className="dd-avatar dd-bridget">{person[0]}</span><div><h2>{person}</h2><span>Direct message</span></div></header><div className="dd-message-list"><span className="dd-message-date">SAMPLE CONVERSATION</span>{messages.filter(m=>m.person===person).map((m,i)=><div key={i} className={`dd-bubble ${m.mine?'mine':''}`}><span>{m.mine?'You':person.split(' ')[0]}</span><p>{m.text}</p></div>)}</div><form onSubmit={submitReply} className="dd-reply"><input aria-label={`Message ${person.split(' ')[0]}`} placeholder={`Message ${person.split(' ')[0]}…`} value={reply} onChange={e=>setReply(e.target.value)} maxLength={10000}/><button className="dd-primary" disabled={!reply.trim()}><Send size={17}/>Send preview</button></form></div></section>}
      </main>
    </div>
    {pageTools && <div className="dd-overlay" onKeyDown={e=>{if(e.key==='Escape')setPageTools(false)}}><div className="dd-backdrop" onClick={()=>setPageTools(false)}/><aside ref={drawer} className="dd-drawer dd-project-drawer" role="dialog" aria-modal="true" aria-label="Project tools">{renderProjectTools(false)}</aside></div>}
    {tools && <div className="dd-overlay" onKeyDown={e=>{if(e.key==='Escape')setTools(false)}}><div className="dd-backdrop" onClick={()=>setTools(false)}/><aside ref={drawer} className="dd-drawer" role="dialog" aria-modal="true" aria-label="Workspace menu"><header><div><p className="dd-eyebrow">WHEN YOU NEED THEM</p><h2>Workspace menu</h2></div><button aria-label="Close more tools" onClick={()=>setTools(false)}><X size={22}/></button></header><p className="dd-drawer-note">The everyday essentials stay up top. Everything else lives here.</p>{[{name:'Overview',icon:FolderKanban},{name:'Booking',icon:CalendarDays},{name:'Media library',icon:Music2},{name:'Team members',icon:Users},{name:'Studio management',icon:Settings},{name:'Appearance & settings',icon:Settings}].map(({name,icon:Icon})=><button key={name} className="dd-tool-row" onClick={()=>{setTools(false);setProject(name)}}><Icon size={20}/>{name}<ChevronRight size={17}/></button>)}<footer><span className="dd-avatar">G</span><div><strong>Gavin</strong><p>Your account</p></div></footer></aside></div>}
    {(picker || project) && <div className="dd-overlay" onKeyDown={event=>{if(event.key==='Escape'){setPicker(false);setProject(null)}}}><div className="dd-backdrop" onClick={()=>{setPicker(false);setProject(null)}}/><div className="dd-modal" ref={dialog} role="dialog" aria-modal="true" aria-label={picker?'Who’s it for?':project ?? ''}><button className="dd-modal-close" aria-label="Close dialog" onClick={()=>{setPicker(false);setProject(null)}}><X size={21}/></button>{picker ? <><span className="dd-modal-icon"><Send size={26}/></span><h2>Who’s it for?</h2><p>Pick a coworker and send it their way.</p><div className="dd-share-preview"><Link size={20}/><p>{draft}</p></div><input className="dd-person-search" aria-label="Find a coworker" placeholder="Find a coworker…" value={filter} onChange={e=>setFilter(e.target.value)}/><div className="dd-recipient-list">{visiblePeople.map(name=><button key={name} onClick={()=>sendPreview(name)}><span className={`dd-avatar ${name===people[0]?'dd-bridget':''}`}>{name[0]}</span><span><strong>{name}</strong><small>Coworker</small></span><span className="dd-recipient-action">Send <Send size={16}/></span></button>)}{visiblePeople.length===0 && <p>No matching coworkers. Try another name.</p>}</div><small className="dd-modal-footnote">Draft only. Clicking Send adds a preview to Messages.</small></> : <><span className="dd-modal-icon"><FolderKanban size={26}/></span><h2>{project}</h2><p>{projects.some(p=>p.name===project)?'A focused place for the work, files, and people behind this project.':'This tool would open here in the finished app.'}</p><div className="dd-project-detail">{projects.some(p=>p.name===project)?<><h3>Next steps</h3><label><input type="checkbox"/> Review the latest ideas</label><label><input type="checkbox"/> Share feedback with the team</label><button className="dd-primary" onClick={()=>{setProject(null);setTab('My tasks')}}>Open my tasks <ChevronRight size={18}/></button></>:<p>This draft focuses on navigation and easy sharing. Your existing detailed tools stay available behind More tools.</p>}</div></>}</div></div>}
  </div>
}
