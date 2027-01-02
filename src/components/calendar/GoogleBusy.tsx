import {useQuery} from '@tanstack/react-query'
import {Link} from 'react-router-dom'
import type {CSSProperties} from 'react'
import {type Busy, rooms} from '../../../supabase/functions/_shared/roomTimes'
import {roomAction} from '../../lib/calendar/rooms'
import {useAuth} from '../../contexts/AuthContext'

type Block=Busy & {date:string}
const hm=(minute:number)=>String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')
const clock=(minute:number)=>(Math.floor(minute/60)%12||12)+':'+hm(minute).slice(3)+(minute<720?' AM':' PM')
export function useGoogleBusy(first:string,span:number,room:string|null,enabled:boolean) {
  const {profile}=useAuth()
  const query=useQuery({queryKey:['studio-overlay',profile?.id,first,span],enabled:enabled&&!!profile,
    queryFn:()=>roomAction<{blocks:Block[]}>({action:'overlay',date:first,span}),
    refetchInterval:60000,refetchOnWindowFocus:'always',gcTime:0,retry:0})
  const blocks=(query.data?.blocks??[]).filter(b=>!room||room===b.room||
    (rooms.some(r=>r===room)&&(b.room==='Both'||b.room==='Unassigned')))
  return {
    error:query.isError,loading:query.isFetching,
    onDay:(date:string)=>blocks.filter(b=>b.date===date),
    chips:blocks.map((b,i)=>({date:b.date,id:'google'+i,type:'google',client:'Busy',startTime:hm(b.start)})),
    grid:(date:string)=>blocks.filter(b=>b.date===date && b.start<1200 && b.end>420).map(b=>({
      external:b,startTime:hm(Math.max(420,b.start)),endTime:hm(Math.min(1200,b.end)),
    })),
  }
}

export function GoogleBusy({block,style}:{block:Block;style?:CSSProperties}) {
  const label=block.room==='Unassigned'?'Check room':block.room==='Both'?'Both rooms':block.room
  const time=clock(block.start)+' – '+clock(block.end)
  return <Link to={'/calendar?view=rooms&date='+block.date}
    className={'block focus-ring text-text text-xs rounded-md p-1.5 overflow-hidden '+(style?'absolute z-20':'my-1')}
    title={'Google Calendar · '+label+' · '+time+' MT'}
    style={{...style,background:'rgba(112,151,211,.14)',border:'1px dashed #7795b9'}}>
    <b>Google · {label}</b><span className="block">{time}</span>
  </Link>
}
