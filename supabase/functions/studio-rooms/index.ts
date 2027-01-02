import { createClient } from "npm:@supabase/supabase-js@2.49.1"
import { decryptRefreshToken, listGoogleCalendarEvents, refreshAccessToken } from "../_shared/googleCalendar.ts"
import { dayOffset, googleBusy, minutes, rooms, slotOpen, studioTime, validDate, type Busy, type RoomDay } from "../_shared/roomTimes.ts"

const headers = {
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Cache-Control':'private, no-store',
}
const respond = (data:unknown) => Response.json(data,{headers})
const fail = (error:string) => respond({error})
const db = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  {auth:{persistSession:false,autoRefreshToken:false}})
async function digest(token:string) {
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))
  return Array.from(new Uint8Array(hash), x=>x.toString(16).padStart(2,'0')).join('')
}

async function readGoogle(team:string, date:string, mirrors:Map<string,Busy>, count=1) {
  const {data:c} = await db.from('google_calendar_connections')
    .select('calendar_id,encrypted_refresh_token,refresh_token_iv').eq('team_id',team).single()
  if (!c) throw new Error('No calendar')
  const token = await refreshAccessToken({
    clientId:Deno.env.get('GOOGLE_CLIENT_ID')!, clientSecret:Deno.env.get('GOOGLE_CLIENT_SECRET')!,
    refreshToken:await decryptRefreshToken(c.encrypted_refresh_token,c.refresh_token_iv,Deno.env.get('GOOGLE_TOKEN_ENCRYPTION_KEY')!),
  })
  // Include both Mountain offsets, then clip in local time across DST boundaries.
  const result:(Busy & {date:string})[] = []
  let pageToken:string|undefined
  do {
    const page = await listGoogleCalendarEvents(c.calendar_id,token.access_token,{
      pageToken, timeMin:date+'T00:00:00-06:00',timeMax:dayOffset(date,count)+'T00:00:00-07:00',
    })
    for (let i=0;i<count;i++) {
      const key=dayOffset(date,i)
      for(const block of googleBusy(key,page.items,mirrors)) result.push({...block,date:key})
    }
    pageToken = page.nextPageToken
  } while (pageToken)
  return result
}

async function schedule(team:string, date:string, member:string|null):Promise<RoomDay> {
  const [hours,sessions,people] = await Promise.all([
    db.from('studio_hours_of_operation').select('active,open_time,close_time')
      .eq('weekday',new Date(date+'T12:00:00Z').getUTCDay()).single(),
    db.from('sessions').select('id,room,status,created_by,start_time,end_time,google_event_id,google_sync_status')
      .eq('team_id',team).eq('session_date',date).neq('status','cancelled'),
    member ? db.from('team_members').select('id,display_name').eq('team_id',team) : {data:[],error:null},
  ])
  if (sessions.error || people.error || !hours.data || sessions.data.length >= 1000) throw new Error('Unavailable')
  const names = new Map(people.data.map(p=>[p.id,p.display_name]))
  const mirrors = new Map<string,Busy>()
  const busy:Busy[] = []
  for (const s of sessions.data) {
    const room = rooms.find(r=>r.toLowerCase()===s.room?.trim().toLowerCase())
    const block:Busy = {source:'workspace',room:room??'Unassigned',
      start:Math.floor(minutes(s.start_time)),end:Math.ceil(minutes(s.end_time))}
    if (s.google_event_id) mirrors.set(date+s.google_event_id,block)
    if (s.room?.trim() && !room && ['Virtual Session','External Location'].includes(s.room.trim())) continue
    if (member) Object.assign(block,{id:s.id,by:names.get(s.created_by) || 'Team',mine:member===s.created_by,
      status:s.status,sync:s.google_sync_status})
    busy.push(block)
  }
  let google = true
  try { busy.push(...await readGoogle(team,date,mirrors)) }
  catch { google=false }
  const h=hours.data
  return {date,google,busy,hours:h.active?{open:minutes(h.open_time),close:minutes(h.close_time)}:null}
}

Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response(null,{headers})
  if(req.method!=='POST') return new Response(null,{status:405,headers})
  try {
    const {action,date,room,start,duration,invite,student,request,span} = await req.json()
    let team:string, member:string|null=null, invitation:string|null=null, admin=false
    if (invite !== undefined) {
      if (typeof invite!=='string'|| !/^[0-9a-f]{64}$/.test(invite) || !['day','request'].includes(action))
        return fail('Invalid student link.')
      const {data:link}=await db.from('studio_room_requests')
        .select('id,team_id,student_id').eq('token_digest',await digest(invite))
        .eq('state','invited').gt('expires_at',new Date().toISOString()).maybeSingle()
      if (!link) return fail('Link expired or already used. Ask the studio for a new link.')
      const {data:active}=await db.from('education_students').select('id')
        .eq('id',link.student_id).eq('team_id',link.team_id).eq('status','active').maybeSingle()
      if (!active) return fail('Student access unavailable.')
      team=link.team_id
      invitation=link.id
    } else {
      const bearer=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1]
      if (!bearer) return fail('Sign in to Workspace.')
      const {data:{user}}=await db.auth.getUser(bearer)
      if(!user) return fail('Sign in to Workspace.')
      const {data:p}=await db.from('team_members').select('id,team_id,role').eq('id',user.id).eq('status','active').single()
      if(!p?.team_id) return fail('Active team membership required.')
      member=user.id
      team=p.team_id
      admin=['admin','owner'].includes(p.role)
    }
    if (admin && action==='inbox') {
      const [roster,links]=await Promise.all([
        db.from('education_students').select('id,student_name').eq('team_id',team).eq('status','active').order('student_name'),
        db.from('studio_room_requests').select('id,student_id,room,day,start_min,duration,state,expires_at')
          .eq('team_id',team).in('state',['invited','requested']).order('day'),
      ])
      if (roster.error||links.error) return fail('Could not read student requests.')
      return respond({students:roster.data,requests:links.data.filter(r=>r.state==='requested'||Date.parse(r.expires_at)>Date.now())})
    }
    if (admin && action==='invite') {
      const {data:s}=await db.from('education_students').select('id').eq('team_id',team).eq('id',student).eq('status','active').single()
      if (!s) return fail('Select an active student.')
      const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('')
      await db.from('studio_room_requests').delete().eq('team_id',team).eq('student_id',s.id)
        .eq('state','invited').lte('expires_at',new Date().toISOString())
      const {error}=await db.from('studio_room_requests').insert({student_id:s.id,team_id:team,issued_by:member,token_digest:await digest(token)})
      return error?fail('Check for an existing request or revoke the previous link first.'):respond({token})
    }
    if (admin && ['decline','revoke'].includes(action)) {
      const {data}=await db.from('studio_room_requests').update({state:'declined'}).eq('team_id',team)
        .eq('id',request).eq('state',action==='decline'?'requested':'invited').select('id').single()
      return data?respond({ok:true}):fail('Request already changed. Refresh and try again.')
    }
    if (typeof date!=='string'||!validDate(date)) return fail('Choose a date.')
    const today=studioTime().date
    if (invitation && (date<today || date>dayOffset(today,60))) return fail('Choose a date within the next 60 days.')
    if (member && action==='overlay') {
      const count=Number(span)
      if (![7,28,35,42].includes(count)) return fail('Choose a week or month.')
      const {data:rows,error}=await db.from('sessions').select('session_date,room,start_time,end_time,google_event_id')
        .eq('team_id',team).neq('status','cancelled').gte('session_date',date).lt('session_date',dayOffset(date,count))
        .not('google_event_id','is',null)
      if(error||rows.length>=1000) return fail('Google Calendar unavailable.')
      const mirrors=new Map<string,Busy>()
      for(const row of rows) mirrors.set(row.session_date+row.google_event_id,{source:'workspace',
        start:Math.floor(minutes(row.start_time)),end:Math.ceil(minutes(row.end_time)),
        room:rooms.find(r=>r===row.room)??'Unassigned'})
      return respond({blocks:await readGoogle(team,date,mirrors,count)})
    }
    const day=await schedule(team,date,member)
    if (action==='day') {
      if (invitation) {
        // Outside the team, reveal only occupied half-hours during opening hours.
        const blocks:Busy[]=[]
        if (day.hours && day.google) for (const r of rooms) {
          for (let t=Math.ceil(day.hours.open/30)*30;t+30<=day.hours.close;t+=30)
            if(!slotOpen(day,r,t,30,{date,minute:0})) blocks.push({start:t,end:t+30,room:r,source:'workspace'})
        }
        day.busy=blocks
      }
      return respond(day)
    }
    if (!day.google) return fail('Google Calendar is unavailable. Try again before reserving.')
    if (!slotOpen(day,room,start,duration)) return fail('This time is unavailable. Choose another opening.')
    if (invitation && action==='request') {
      const {data}=await db.from('studio_room_requests').update({state:'requested',room,day:date,start_min:start,duration})
        .eq('id',invitation).eq('team_id',team).eq('state','invited').gt('expires_at',new Date().toISOString()).select('id').single()
      return data?respond({ok:true}):fail('Link expired or already used.')
    }
    if (!member || !(action==='reserve' || (admin && action==='approve' && typeof request==='string')))
      return fail('This action is unavailable.')
    const {data:id,error}=await db.rpc('reserve_studio_room',{p_team:team,p_member:member,p_day:date,
      p_room:room,p_start:start,p_duration:duration,p_request:action==='approve'?request:null})
    return error?fail('Could not reserve that time. Refresh and check availability.'):respond({ok:true,id})
  } catch {return fail('Could not verify studio availability. Please try again.')}
})
