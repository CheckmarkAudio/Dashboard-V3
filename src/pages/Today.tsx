import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { CalendarDays, Check, ChevronRight, Flame, LockKeyhole, Plus, Undo2 } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useSavedTab } from '../hooks/useSavedTab'
import { useTaskToday } from '../hooks/useTaskToday'
import { usePrivateTasks } from '../components/tasks/PrivateTasks'
import { dailyWork, dueReason, type WorkItem } from '../lib/today'
import { taskCalendarDate } from '../lib/taskDates'
import { projectDetailPath } from '../app/projectPaths'
import { fetchProjects, projectKeys } from '../lib/queries/projects'
import { completeAssignedTask, fetchMemberAssignedTasks } from '../lib/queries/assignments'
import { fetchPendingTaskRequests, taskRequestKeys } from '../lib/queries/taskRequests'
import { useMemberRequests } from '../hooks/useMemberRequests'
import FloatingDetailModal from '../components/FloatingDetailModal'
import TaskDetailModal from '../components/tasks/TaskDetailModal'
import { adminTaskKeys } from '../lib/queries/adminTasks'
import { useTeamSchedule } from '../lib/schedule/useTeamSchedule'
import { loadSessionsWindow } from '../domain/sessions/queries'
import { supabase } from '../lib/supabase'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import './Today.css'

const poll = { refetchInterval: 60000, staleTime: 10000 }
const dayLabel = (day:string) => taskCalendarDate(day).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})
const studioClock = new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'America/Denver'})
const formatSession = (time:string) => new Date('2000-01-01T'+time).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})

function Schedule({owner, today}: {owner:string;today:string}) {
  const range = useMemo(()=>{
    const end = new Date(today+'T12:00:00Z')
    end.setUTCDate(end.getUTCDate()+14)
    return {from:today,to:end.toISOString().slice(0,10)}
  },[today])
  const schedule = useTeamSchedule({range,memberId:owner})
  const sessions = useQuery({ queryKey:['today-sessions',owner,today],queryFn:loadSessionsWindow,...poll })
  const [time,setTime]=useState(()=>Date.now())
  useEffect(()=>{
    const tick=()=>setTime(Date.now())
    const timer=window.setInterval(tick,30000)
    window.addEventListener('focus',tick)
    return ()=>{clearInterval(timer);window.removeEventListener('focus',tick)}
  },[])
  const next = sessions.data?.find(s=>s.assignedTo===owner && s.rawStatus.toLowerCase()==='confirmed' &&
    (s.date>today || (s.date===today && s.endTime.slice(0,5)>studioClock.format(time))))
  const shift = schedule.expanded.filter(s=>s.member_id===owner && s.kind==='work' && s.status==='approved' &&
    Date.parse(s.ends_at)>time).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at))[0]
  return <section className="today-box day-calendar">
    <h2><CalendarDays size={19}/> Schedule</h2>
    <Link to={next?'/sessions?session='+encodeURIComponent(next.id):'/calendar'}>
      <span><small>Studio session</small>
        {sessions.isError?'Check bookings':sessions.isPending?'Loading…':next?<><b>{next.client} · {next.studio}</b>
        <small>{next.date===today?'Today':dayLabel(next.date)} · {formatSession(next.startTime)} – {formatSession(next.endTime)} MT</small></>:'View bookings'}</span><ChevronRight size={17}/>
    </Link>
    <Link to="/calendar?view=rooms"><b>Book Studio A or B</b><ChevronRight size={17}/></Link>
    <Link to="/calendar?view=mine"><span><small>My shift</small>
      {schedule.error?'Check schedule':schedule.loading?'Loading…':shift?<><b>{new Date(shift.starts_at).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</b>
        <small>Ends {new Date(shift.ends_at).toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit',timeZoneName:'short'})}</small></>:'View my schedule'}</span><ChevronRight size={17}/></Link>
    <Link to="/calendar?view=time-off">Request time off<ChevronRight size={17}/></Link>
  </section>
}

export default function Today({owner}:{owner:string}) {
  useDocumentTitle('Today - Checkmark Workspace')
  const {profile,isAdmin} = useAuth()
  const client=useQueryClient()
  const today=useTaskToday()
  const [start,setStart]=useSavedTab<'today'|'projects'>('launch','today',['today','projects'])
  const [choice,pick]=useState(()=>{
    try { return sessionStorage.getItem('first:'+owner+':'+today) || '' } catch { return '' }
  })
  function choose(key:string) {
    pick(key)
    try { sessionStorage.setItem('first:'+owner+':'+today,key) } catch { /* Session-only fallback. */ }
  }
  useEffect(()=>{pick('');try{pick(sessionStorage.getItem('first:'+owner+':'+today)||'')}catch{/* optional */}},[owner,today])
  const [details,setDetails]=useState<Pick<WorkItem, "id" | "personal">>()
  const [text,setText]=useState('')
  const [last,setLast]=useState<WorkItem>()
  const [notice,setNotice]=useState('')
  const shared=useQuery({queryKey:['assigned-tasks',owner],queryFn:()=>fetchMemberAssignedTasks(owner,{includeCompleted:true}),...poll})
  const personal=usePrivateTasks(owner)
  const {requests,moves,pending,transfers,waiting}=useMemberRequests(owner)
  const queue=useQuery({queryKey:[...taskRequestKeys.pending(),owner],queryFn:fetchPendingTaskRequests,enabled:isAdmin,...poll})
  const projects=useQuery({queryKey:projectKeys.list(),queryFn:fetchProjects,staleTime:60000})
  const saved=(profile?.preferences as Record<string,unknown>|null)?.my_tasks_order
  const {now,later,sharedCount,privateCount}=dailyWork(shared.data??[],personal.data??[],owner,today,waiting,
    Array.isArray(saved)?saved.filter(x=>typeof x==='string'):[],choice)
  const first=now[0]
  // Private reminders and assigned tasks have separate IDs and permissions.
  const selected = details?.personal ? [...now, ...later].find(item => item.personal && item.id === details.id) : undefined
  const activeTask = details && !details.personal ? shared.data?.find(t => t.id === details.id) : undefined
  const restricted=shared.data?.filter(t=>!t.can_complete&&!t.is_completed&&!waiting.has(t.id))??[]
  const scheduled=shared.data?.filter(t=>t.start_date&&t.start_date>today&&!t.is_completed)??[]
  const projectName=(t:WorkItem)=>projects.data?.find(p=>p.id===t.project_id)?.title
  const workQueries=[shared,personal,requests,moves]
  const [online,setOnline]=useState(navigator.onLine)
  useEffect(()=>{
    const changed=()=>setOnline(navigator.onLine)
    window.addEventListener('online',changed);window.addEventListener('offline',changed)
    return ()=>{window.removeEventListener('online',changed);window.removeEventListener('offline',changed)}
  },[])
  const failed=workQueries.some(q=>q.isError)
  const loading=workQueries.some(q=>q.isPending)
  const synced=Math.min(shared.dataUpdatedAt, personal.dataUpdatedAt)
  const change=useMutation({
    retry:false,networkMode:'always',
    mutationFn:async ({item,done}:{item:WorkItem;done:boolean})=>{
      if (!navigator.onLine) throw new Error('Reconnect before saving.')
      if (item.personal) {
        const {error,data}=await supabase.from('private_tasks').update({is_completed:done})
          .eq('id',item.id).eq('owner_id',owner).select('id,is_completed').single()
        if (error||data?.is_completed!==done) throw new Error('Could not confirm this change.')
      } else {
        const result=await completeAssignedTask(item.id,done)
        if(result.id!==item.id || result.is_completed!==done) throw new Error('Could not confirm this change.')
      }
    },
    onSuccess:(_, {item,done})=>{
      setLast(done?item:undefined)
      setNotice(done?'':'Task reopened.')
      choose(done?'':item.key)
    },
    onSettled:async()=>{await Promise.all([['assigned-tasks',owner],['private-tasks',owner],projectKeys.all,
      ['team-assigned-tasks'],['studio-assigned-tasks'],adminTaskKeys.all].map(queryKey=>client.invalidateQueries({queryKey})))},
  })
  const add=useMutation({
    retry:false,networkMode:'always',
    mutationFn:async (title:string)=>{
      if(!navigator.onLine) throw new Error('Offline')
      const {error,data}=await supabase.from('private_tasks').insert({owner_id:owner,title,due_date:today}).select('id').single()
      if(error||!data?.id) throw new Error('Save failed')
    },
    onSuccess:async()=>{ setText('');setNotice('Private reminder saved.')
      await client.invalidateQueries({queryKey:['private-tasks',owner]}) },
  })
  function reason(item:WorkItem) {
    return <span className="day-reason">{item.is_required&&<b><Flame size={15}/> Priority</b>}
      <span className={item.due_date&&item.due_date<today?'day-late':''}>{dueReason(item.due_date,today)}</span>
      {item.personal&&<span><LockKeyhole size={13}/> Private</span>}</span>
  }
  function openTask(item: WorkItem) {
    return <button type="button" className="day-open" aria-haspopup="dialog"
      aria-label={`Open ${item.personal ? 'private reminder' : 'task'}: ${item.title}`}
      onClick={event => {
        event.currentTarget.focus({preventScroll:true})
        setDetails({id: item.id, personal: item.personal})
      }}>{item.title}</button>
  }
  function row(item:WorkItem) {
    return <div className="day-row" key={item.key}>
      <div>{openTask(item)}{reason(item)}
        {projectName(item)&&<small>{projectName(item)}</small>}
      </div>
      <button type="button" className="day-first" disabled={change.isPending}
        aria-label={'Do first: '+item.title} onClick={()=>choose(item.key)}>Do first ↑</button>
    </div>
  }
  const anyDone=!!last || [...shared.data??[],...personal.data??[]].some(t=>t.is_completed)
  const pendingCount=pending.length+transfers.length
  return <div className="today-page">
    {activeTask&&<TaskDetailModal task={activeTask} onClose={()=>setDetails(undefined)}/>}
    {selected?.personal && <FloatingDetailModal ariaLabel="Private reminder" eyebrow="Private reminder"
      onClose={()=>setDetails(undefined)} locked={change.isPending} maxWidth={460}
      footer={<button type="button" disabled={!online||change.isPending} className="focus-ring rounded-xl bg-gold text-black font-semibold px-4 min-h-11"
        onClick={()=>change.mutate({item:selected,done:true},{onSuccess:()=>setDetails(undefined)})}>
        {change.isPending?'Saving…':'Mark done'}
      </button>}>
      <h2 className="text-xl font-bold [overflow-wrap:anywhere]">{selected.title}</h2>
      <p className="mt-2">{selected.is_required && 'Priority · '}{dueReason(selected.due_date,today)}</p>
      {projectName(selected)&&<p>{projectName(selected)}</p>}
      <p className="mt-3 text-sm text-text-muted">Only you can see this reminder.</p>
      {change.isError && change.variables?.item.key===selected.key && <p role="alert">Couldn’t confirm completion. Check your tasks before retrying.</p>}
    </FloatingDetailModal>}
    <header><div><small>{dayLabel(today)} · Mountain time</small><h1>Today</h1></div><Link className="day-secondary" to="/daily?view=all">All tasks <ChevronRight size={17}/></Link></header>
    {isAdmin&&!!queue.data?.length&&<Link className="today-box day-review" to="/admin?view=requests">{queue.data.length} task request{queue.data.length===1?'':'s'} awaiting review <ChevronRight size={18}/></Link>}
    <div className="today-columns">
      <div className="day-primary">
      {!online&&<p role="status">Offline · {synced?'Last checked '+new Date(synced).toLocaleTimeString():'Reconnect to load work'}</p>}
      {failed?<div className="today-box" role="alert">Couldn’t verify all of your work. <button className="underline" onClick={()=>workQueries.forEach(q=>void q.refetch())}>Retry</button></div>:
        loading?<section className="today-box" role="status">Checking your tasks…</section>:<>
        <section className="today-box day-focus">
          {first?<>{reason(first)}
            <h2>{openTask(first)}</h2>
            <div className="day-context">
            {first.project_id&&!first.personal?<Link to={projectDetailPath(first.project_id,undefined,{task:first.id})} state={{fromTasks:true}}>{projectName(first)??'Open project'} ↗</Link>:first.personal?'Only you can see this reminder':'Team task'}
            {choice===first.key&&<button onClick={()=>choose('')}>Reset order</button>}</div>
            <button className="day-done" disabled={change.isPending||!online}
              onClick={()=>change.mutate({item:first,done:true})}><Check size={19}/>{change.isPending?'Saving…':'Mark done'}</button>
          </>:<>
            <h2>{restricted.length?'Some work needs access':later.length||anyDone||scheduled.length?'Nothing else due today':pendingCount?'Waiting for approval':'Nothing assigned yet'}</h2>
            {restricted.length||scheduled.length?null:later.length?<p>Choose a task below to get ahead.</p>:anyDone?<p>Check your schedule for what’s next.</p>:<p>Need a starting point? <Link to="/messages?new=1">Message a teammate</Link></p>}
          </>}
          <div aria-live="polite">
          {change.isError&&<p role="alert">Change unconfirmed. Check the list before retrying.</p>}
          {notice&&<p>{notice}</p>}
          {last&&<div className="day-feedback"><span>Completed · {last.title}</span>
            <button disabled={change.isPending||!online} onClick={()=>change.mutate({item:last,done:false})}><Undo2 size={15}/> Undo</button></div>}
          </div>
        </section>
        {now.length>1&&<details className="today-box day-next" open><summary>Up next · {now.length-1}</summary>{now.slice(1,4).map(row)}
          {now.length>4&&<details><summary>Show {now.length-4} more</summary>{now.slice(4).map(row)}</details>}</details>}
        {later.length>0&&<details className="today-box day-later" open={!first}><summary>Later &amp; undated · {later.length}</summary>{later.map(row)}</details>}
        {restricted.length>0&&<section className="today-box"><h2>Access needed · {restricted.length}</h2><p>Ask your studio admin about the tasks you can’t update. <Link className="underline" to="/messages?new=1">Message a teammate</Link></p></section>}
        {scheduled.length>0&&<details className="today-box"><summary>Scheduled · {scheduled.length}</summary>
          {scheduled.map(t=><p key={t.id}>{t.title} · Starts {dayLabel(t.start_date!)}</p>)}</details>}
        {pendingCount>0&&<details className="today-box" open={!first}><summary>Waiting for review · {pendingCount}</summary>
          {pending.map(r=><p key={r.id}>{r.title} · {r.kind==='create'?'New task':r.kind==='edit'?'Edit':'Removal'} pending</p>)}
          {transfers.map(r=><p key={r.task_id}>{shared.data?.find(t=>t.id===r.task_id)?.title} · Awaiting {r.other_party_name||'teammate'}</p>)}
          <Link to="/daily?view=all">View requests in My Tasks</Link></details>}
        <Link className="day-total" to="/daily?view=all">{sharedCount+privateCount} open · {sharedCount} shared · {privateCount} private <ChevronRight size={16}/></Link>
      </>}
      </div>
      <aside>
        <Schedule owner={owner} today={today}/>
        <section className="today-box">
          <h2><LockKeyhole size={17}/> Private reminder</h2>
          <form onSubmit={event=>{event.preventDefault();if(text.trim()&&!add.isPending)add.mutate(text.trim())}}>
            <input aria-label="Private reminder for today" placeholder="Remember today…" required maxLength={240} value={text} readOnly={add.isPending} onChange={e=>setText(e.target.value)}/>
            <button disabled={!online||add.isPending||!text.trim()}><Plus size={16}/>{add.isPending?'Saving…':'Add'}</button>
          </form>
          {add.isError&&<p role="alert">Couldn’t confirm the save. Your draft is here. Check All tasks before retrying.</p>}
        </section>
        <label className="day-start">Open Checkmark on
         <select aria-label="Start screen on this device" value={start} onChange={e=>setStart(e.target.value as typeof start)}>
           <option value="today">Today</option><option value="projects">Projects</option>
         </select></label>
      </aside>
    </div>
  </div>
}
