import {dayOffset, studioTime, slotOpen, type RoomDay, type Room} from '../../supabase/functions/_shared/roomTimes.ts'
const days=new Map<string,RoomDay>()
type Row={id:string;state:string;student_id:string;day:string;room:Room;start_min:number;duration:number}
let requests: Row[]=[]
export function sampleRooms(body:{date:string;action:string;student:string;room:Room;start:number;duration:number;invite?:string;span?:number;request?:string}) {
  const {date,action,room,start,duration,invite}=body
  if (action==='inbox') return {students:[{id:'student',student_name:'Sample student'}],requests}
  if (action==='invite') {
    requests=[{id:'demo',student_id:'student',state:'invited',room,day:date,start_min:start,duration}]
    return {token:'demo'}
  }
  if (['revoke','decline'].includes(action)) { requests=[];return {ok:true} }
  const day:RoomDay=days.get(date)??{date,google:true,hours:{open:600,close:1200},busy:[
    {source:'workspace',room:'Studio A',start:600,end:690,mine:true,by:'Sample Admin',id:'sample-session-0'},
    {source:'google',room:'Studio A',start:780,end:840},
    {source:'google',room:'Studio B',start:660,end:720},
    {source:'workspace',room:'Studio B',start:900,end:960,by:'Jamie Rivera',id:'sample-session-1'},
  ]}
  days.set(date,day)
  if (action==='overlay')return {blocks:Array.from({length:body.span??7},(_,i)=>day.busy.filter(b=>b.source==='google' && (dayOffset(date,i)===studioTime().date || i%3===1)).map(b=>({...b,date:new Date(Date.parse(date)+86400000*i).toISOString().slice(0,10)}))).flat()}
  if (action==='day') return invite===undefined?day:{...day,busy:day.busy.map(b=>({start:b.start,end:b.end,room:b.room,source:'workspace'}))}
  if (!slotOpen(day,room,start,duration)) return {error:'That time is already taken.'}
  if (action==='request') {requests=[{id:'demo',student_id:'student',state:'requested',room,day:date,start_min:start,duration}];return {ok:true}}
  if (action==='approve') requests=[]
  day.busy.push({source:'workspace',room,start,end:start+duration,mine:true,by:'Sample Admin'})
  return {ok:true}
}
