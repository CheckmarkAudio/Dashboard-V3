import {useEffect, useRef, useState} from 'react'
import {Link} from 'react-router-dom'
import {ChevronLeft, ChevronRight, RefreshCw, X} from 'lucide-react'
import {useQuery} from '@tanstack/react-query'
import {useAuth} from '../contexts/AuthContext'
import {roomAction,roomDay} from '../lib/calendar/rooms'
import {dayOffset, rooms, slotOpen, studioTime, validDate, type Room, type Busy} from '../../supabase/functions/_shared/roomTimes'
import StudioRequests from '../components/calendar/StudioRequests'
import './StudioRooms.css'

function clock(m:number) {
  return (Math.floor(m/60)%12||12)+':'+String(m%60).padStart(2,'0')+(m<720?' AM':' PM')
}
function label(day:string) {
  return new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'})
}
function BusyBlock({block}:{block:Busy}) {
  const text=<><b>{block.source==='google'?
    block.room==='Unassigned'?'Google · Check room':'Google · Busy':
    (block.mine?'You':block.by||'Team')+(block.status==='pending'?' · Pending':'')}</b>
    <span>{clock(block.start)} – {clock(block.end)}</span>
    {block.sync && block.sync!=='synced' && <small>{block.sync==='error'?'Google sync failed':'Google sync pending'}</small>}</>
  return block.id ?
    <Link className="sr-event sr-solid" to={'/sessions?session='+encodeURIComponent(block.id)}>{text}</Link>:
    <div className="sr-event sr-google">{text}</div>
}

export default function StudioRooms({guest=false}:{guest?:boolean}) {
  const {profile,isAdmin}=useAuth()
  const [invite]=useState(()=>guest?window.location.hash.slice(1):undefined)
  const [now,setNow]=useState(()=>studioTime())
  const [date,setDate]=useState(()=>{
    const initial=new URLSearchParams(location.search).get('date')
    return !guest&&initial&&validDate(initial)?initial:now.date
  })
  const [duration,setDuration]=useState(60)
  const [slot,setSlot]=useState<{room:Room;start:number}|null>(null)
  const [saving,setSaving]=useState(false)
  const [done,setDone]=useState('')
  const [error,setError]=useState('')
  const dialog=useRef<HTMLDialogElement>(null)
  const [key]=useState(()=>crypto.randomUUID())
  const updated=useRef<HTMLParagraphElement>(null)
  useEffect(()=>{if(done)updated.current?.scrollIntoView({block:'nearest'})},[done])
  const query=useQuery({queryKey:['studio-rooms',guest?key:profile?.id,date],
    queryFn:()=>roomDay(date,invite),enabled:guest?!done:!!profile,
    refetchInterval:60000,refetchOnWindowFocus:'always',retry:0,gcTime:0})
  const day=query.data
  useEffect(()=>{
    const t=setInterval(()=>setNow(studioTime()),15000)
    return ()=>clearInterval(t)
  },[])
  useEffect(()=>{if(slot)dialog.current?.showModal()},[slot])
  function changeDate(next:string) {
    if(!next)return
    setDate(next)
    setDone('')
    setError('')
  }
  async function save() {
    if(!slot||saving)return
    setSaving(true)
    setError('')
    try {
      await roomAction({action:guest?'request':'reserve',date,duration,...slot,invite})
      const description=slot.room+' · '+label(date)+' · '+clock(slot.start)+' – '+clock(slot.start+duration)+' MT'
      setDone((guest?'Request received. Wait for staff approval. ':'Reserved in Workspace. ')+description)
      if(!guest) await query.refetch()
      setSlot(null)
    }catch(e){
      setError((e as Error).message)
      await query.refetch()
    }finally{setSaving(false)}
  }
  const hours=day?.hours
  const ok=day?.google&&!query.isError
  const fresh=!!ok && (!guest||!done)
  const canSave=slot && day && fresh && slotOpen(day,slot.room,slot.start,duration,now)
  const lastDay=dayOffset(now.date,60)
  return <main className={'studio-rooms'+(guest?' sr-guest':'')}>
    <header>
      <div>{!guest&&<Link to="/calendar">‹ Calendar</Link>}<h1>{guest?'Request studio time':'Studio A & B'}</h1></div>
      {isAdmin&&!guest&&profile&&<StudioRequests member={profile.id} onChange={()=>void query.refetch()}/>}
    </header>
    {done&&<p ref={updated} role="status" className="sr-feedback">{done}</p>}
    {guest&&done?null:<>
      <div className="sr-tools">
        <div><button aria-label="Previous day" disabled={guest&&date<=now.date} onClick={()=>changeDate(dayOffset(date,-1))}><ChevronLeft/></button>
          <label>{label(date)}<input aria-label="Choose date" type="date" value={date} min={guest?now.date:undefined}
            max={guest?lastDay:undefined} onChange={e=>changeDate(e.target.value)}/></label>
          <button aria-label="Next day" disabled={guest&&date>=lastDay} onClick={()=>changeDate(dayOffset(date,1))}><ChevronRight/></button>
          <button onClick={()=>changeDate(now.date)} aria-pressed={now.date===date}>Today</button>
        </div>
        <div><select aria-label="Session length" value={duration} onChange={e=>setDuration(Number(e.target.value))}>
          {[30,60,90,120,180,240].map(d=><option key={d} value={d}>{d%60?d+' min':d/60+(d===60?' hour':' hours')}</option>)}
        </select><span>Mountain time</span>
        <button aria-label="Refresh availability" disabled={query.isFetching} onClick={()=>void query.refetch()}><RefreshCw size={16}/></button></div>
      </div>
      {!guest&&<div className="sr-key"><span><i className="sr-solid"/>Workspace</span><span><i className="sr-google"/>Google busy</span>
        {ok&&<small>{query.isFetching?'Checking…':'Updated '+clock(Math.floor(studioTime(new Date(query.dataUpdatedAt)).minute))}</small>}</div>}
      {guest&&<p>Choose a start time to request a room. Staff will confirm your booking.</p>}
      {query.isPending?<p role="status">Checking both studios…</p>:query.isError?<p role="alert">{query.error.message}</p>:
        !day?.google?<p role="alert">Google Calendar unavailable. Refresh to check times before booking.</p>:
        !hours?<p className="sr-feedback">Closed on {label(date)}. Pick another day.</p>:null}
      {!guest&&day?.busy.some(b=>b.room==='Unassigned')&&<p className="sr-note">Room unconfirmed. Check with staff before using either room during these times.</p>}
      {day&&<div className="sr-columns">
        {rooms.map(room=>{
          const blocks=day.busy.filter(b=>b.room===room||b.room==='Both'||b.room==='Unassigned').sort((a,b)=>a.start-b.start)
          const starts:number[]=[]
          if(hours&&fresh)for(let m=Math.ceil(hours.open/30)*30;m+duration<=hours.close;m+=30)
            if(slotOpen(day,room,m,duration,now))starts.push(m)
          return <section key={room}>
            <h2>{room}</h2>
            {!guest&&<><h3>Booked time</h3>
            {blocks.map((block,i)=><BusyBlock key={block.id??i} block={block}/>)}
            {!blocks.length&&ok&&<p>No bookings</p>}</>}
            {hours&&<><h3>Available starts</h3>
            <div className="sr-starts">
              {starts.map(start=><button key={start} aria-label={room+' at '+clock(start)} onClick={()=>{setDone('');setError('');setSlot({room,start})}}>{clock(start)}</button>)}
            </div>
            {!starts.length&&<p>{!fresh?'Check availability':date<now.date?'Past date':'No openings for this length'}</p>}</>}
          </section>
        })}
      </div>}
    </>}
    {slot&&<dialog ref={dialog} className="sr-modal" aria-labelledby="sr-confirm" onCancel={e=>{if(saving)e.preventDefault()}} onClose={()=>setSlot(null)}>
      <button aria-label="Close" disabled={saving} onClick={()=>setSlot(null)}><X size={20}/></button>
      <h2 id="sr-confirm">{slot.room}</h2>
      <p>{label(date)} · {duration} min</p><b>{clock(slot.start)} – {clock(slot.start+duration)} MT</b>
      <p>{guest?'Staff approval required.':'Booked under '+profile?.display_name}</p>
      {(error||(!canSave&&!saving))&&<p role="alert">{error||'This time is no longer available.'}</p>}
      <button disabled={!canSave||saving} onClick={()=>void save()}>{saving?'Checking…':guest?'Request this time':'Reserve '+slot.room}</button>
    </dialog>}
  </main>
}
