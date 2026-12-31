import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { roomAction } from '../../lib/calendar/rooms'

type RequestRow = {id:string;student_id:string;state:'invited'|'requested';room:string;day:string;start_min:number;duration:number}
type Inbox = {students:{id:string;student_name:string}[]; requests:RequestRow[]}
export default function StudioRequests({member,onChange}:{member:string;onChange:()=>void}) {
  const [student,setStudent]=useState('')
  const [link,setLink]=useState('')
  const [notice,setNotice]=useState('')
  const [working,setWorking]=useState(false)
  const inbox=useQuery({queryKey:['studio-inbox',member],queryFn:()=>roomAction<Inbox>({action:'inbox'}),
    refetchInterval:60000,refetchOnWindowFocus:'always',gcTime:0})
  async function act(action:string,r?:RequestRow) {
    setNotice('')
    setWorking(true)
    setLink('')
    try {
      const result=await roomAction<{token?:string}>({action,student,request:r?.id,date:r?.day,
        room:r?.room,start:r?.start_min,duration:r?.duration})
      if (result.token) setLink(location.origin+'/studio-request#'+result.token)
      else setNotice(action==='approve'?'Reserved. Let the student know.':action==='decline'?'Declined. Let the student know.':'Link revoked.')
      await inbox.refetch()
      onChange()
    } catch(e) {setNotice((e as Error).message)}
    finally {setWorking(false)}
  }
  const requests=inbox.data?.requests??[]
  const count=requests.filter(r=>r.state==='requested').length
  return <details className="sr-inbox">
    <summary>Student requests{count>0?' · '+count:''}</summary>
    {inbox.isError?<p role="alert">Couldn’t load student requests. <button onClick={()=>void inbox.refetch()}>Retry</button></p>:
    <fieldset disabled={working}>
      {requests.map(r=><div key={r.id}>
        <b>{inbox.data?.students.find(s=>s.id===r.student_id)?.student_name??'Inactive student'}</b>
        {r.state==='requested'?<>
          <span>{r.room} · {r.day} · {Math.floor(r.start_min/60)}:{String(r.start_min%60).padStart(2,'0')} MT · {r.duration} min</span>
          <button onClick={()=>void act('approve',r)}>Approve &amp; book</button>
          <button onClick={()=>void act('decline',r)}>Decline</button>
        </>:<button onClick={()=>void act('revoke',r)}>Revoke link</button>}
      </div>)}
      <div><select aria-label="Active student" value={student} onChange={e=>{setStudent(e.target.value);setLink('');setNotice('')}}>
        <option value="">Choose a student</option>
        {inbox.data?.students.map(s=><option key={s.id} value={s.id}>{s.student_name}</option>)}
      </select>
      <button disabled={!student||requests.some(r=>r.student_id===student)} onClick={()=>void act('invite')}>Create private link</button></div>
      <small>Share privately. Anyone with this link can request one slot within 7 days. Approval reserves it. Notify the student yourself.</small>
      {link&&<div><input aria-label="Student link" readOnly value={link} onFocus={e=>e.target.select()}/>
        <button onClick={()=>void navigator.clipboard.writeText(link).then(()=>setNotice('Copied.'),()=>setNotice('Select the link to copy it manually.'))}>Copy link</button></div>}
    </fieldset>}
    <p role="status">{notice}</p>
  </details>
}
