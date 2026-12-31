import { sampleProjectToolRpc } from './projectToolsSample.ts'
import { sampleProjects, sampleMembers, sampleTables, sampleTasks, sampleSessions, sampleThreads, today } from './fixtures.ts'

// Deliberately no network fallback. Unknown reads are empty; all writes fail
// explicitly except isolated, in-memory edits. No messages leave the preview.
const sampleGroups: Array<{channel_id:string;title:string|null;kind:'group';members:typeof sampleMembers;unread_count:number}> = []
const samplePins = new Set<string>()
export const sampleFetch: typeof fetch = async (input, init) => {
  const request = input instanceof Request ? input : new Request(input, init)
  const url = new URL(request.url)
  const method = (init?.method ?? request.method).toUpperCase()
  const headers = new Headers(init?.headers ?? request.headers)
  const respond = (body: unknown, status = 200, count?: number) => new Response(JSON.stringify(body), {status, headers:{'Content-Type':'application/json', ...(count === undefined ? {} : {'Content-Range':`0-${Math.max(0,count-1)}/${count}`})}})
  const blocked = () => respond({ message:'Sample preview is read-only. No changes were saved.', code:'SAMPLE_READ_ONLY' }, 403)
  if (url.pathname.endsWith('/functions/v1/studio-rooms')) {
    const {sampleRooms}=await import('./roomsSample.ts')
    return respond(sampleRooms(await request.json()))
  }
  const threads = [...sampleGroups,...sampleThreads]
  if (url.pathname.endsWith('/rest/v1/dm_pins')) {
    if (method==='GET') return respond([...samplePins].reverse().map(channel_id=>({channel_id})))
    const id = method==='POST' && request.body ? (await request.json()).channel_id : url.searchParams.get('channel_id')?.slice(3)
    if (!threads.some(t=>t.channel_id===id)) return blocked()
    if (method==='POST') samplePins.add(id)
    else if (method==='DELETE') samplePins.delete(id)
    else return blocked()
    return respond(null)
  }
  if (url.pathname.endsWith('/rest/v1/chat_messages') && method === 'POST') {
    if (!request.body) return blocked()
    const row = await request.json()
    if (!sampleProjects.some(p => 'room-'+p.id === row.channel_id) && !threads.some(g=>g.channel_id===row.channel_id)) return blocked()
    const message = {...row,id:crypto.randomUUID(),created_at:new Date().toISOString(),edited_at:null}
    sampleTables.chat_messages!.push(message)
    return respond(message,201)
  }
  if (url.pathname.includes('/rpc/')) {
    const rpc = url.pathname.split('/').pop()
    if (rpc === 'assign_custom_task_to_members' || rpc === 'complete_assigned_task') {
      const args = JSON.parse((typeof init?.body === 'string' ? init.body : await request.text()) || '{}')
      if (rpc === 'complete_assigned_task') {
        const video = sampleTasks.find(t => t.id === args.p_assigned_task_id && t.category === 'Watch list')
        if (!video || typeof args.p_is_completed !== 'boolean') return blocked()
        video.is_completed = args.p_is_completed
        return respond(video)
      }
      const member = sampleMembers.find(m => m.id === args.p_member_ids?.[0])
      if (args.p_category !== 'Watch list' || !member || typeof args.p_description !== 'string') return blocked()
      const id = crypto.randomUUID()
      sampleTasks.unshift(Object.assign({...sampleTasks[0]!}, {
        id, title:args.p_title, category:args.p_category, description:args.p_description,
        assigned_to:member.id, assigned_to_name:member.display_name, project_id:null, due_date:null,
        is_completed:false, project_task_images:[], batch:{id, assigned_by:'dev-user',assignment_type:'custom_task'},
      }))
      return respond({batch_id:id,task_count:1,recipient_count:1,notification_count:0})
    }
    if (rpc === 'save_project_toolboard') {
      const args = JSON.parse(typeof init?.body === 'string' ? init.body : await request.text())
      const result = sampleProjectToolRpc(rpc, args)!
      return respond(result.body, result.status)
    }
    if (rpc === 'add_project_inspo_image' || rpc === 'delete_project_inspo_image' || rpc === 'set_project_cover') {
      const { sampleProjectMediaRpc } = await import('./projectMediaSample.ts')
      const args = JSON.parse(typeof init?.body === 'string' ? init.body : await request.text())
      const result = sampleProjectMediaRpc(rpc, args)
      if (!result) return blocked()
      return respond(result.body, result.status)
    }
    if (rpc === 'open_project_chat') {
      const {p_project_id} = await request.json()
      return sampleProjects.some(p=>p.id===p_project_id) ? respond('room-'+p_project_id) : blocked()
    }
    if (rpc === 'create_group_dm') {
      const {p_members,p_title} = await request.json()
      const members = sampleMembers.filter(m=>m.id!=='dev-user' && p_members?.includes(m.id))
      if (members.length < 2) return blocked()
      const channel_id = crypto.randomUUID()
      sampleGroups.unshift({channel_id,kind:'group',title:p_title,members,unread_count:0})
      return respond(channel_id)
    }
    if (rpc === 'mark_channel_read' && request.body) {
      const {p_channel_id} = await request.json()
      const thread = threads.find(t=>t.channel_id===p_channel_id)
      if (!thread) return blocked()
      thread.unread_count = 0
      return respond(null)
    }
    if (rpc === 'get_dm_threads') return respond([...sampleGroups,...sampleThreads])
    if (rpc === 'find_or_create_dm') {
      const body = JSON.parse(typeof init?.body === 'string' ? init.body : await request.text())
      const thread = sampleThreads.find(item => item.members.some(member => member.id === body.p_other))
      return thread ? respond(thread.channel_id) : blocked()
    }
    if (rpc === 'member_overview_snapshot') return respond({today_note:null,must_do:{submission_type:'daily',submission:null},today_sessions:sampleSessions,primary_kpi:null,kpi_entries:[],streak:0,checklist:{source:'member_overview_snapshot',frequency:'daily',date_key:today,target_user_id:'dev-user',items:[],instance_id:null,pending_requests:[]}})
    if (rpc === 'get_member_assigned_tasks') {
      const params = JSON.parse((typeof init?.body === 'string' ? init.body : await request.text()) || '{}')
      return respond(sampleTasks.filter(task => task.assigned_to === params.p_user_id))
    }
    if (['get_team_assigned_tasks','admin_list_all_assigned_tasks'].includes(rpc ?? '')) return respond(sampleTasks)
    if (rpc === 'admin_list_all_sessions') return respond(sampleSessions)
    if (rpc === 'get_my_open_clock_entry') return respond(null)
    if (rpc === 'get_team_site_branding') return respond({})
    if (['get_studio_assigned_tasks','get_assignment_notifications','get_task_template_library','get_task_template_detail','get_clients','search_clients','get_pending_task_requests','get_my_task_requests','get_my_incoming_reassign_requests','get_my_outgoing_pending_reassign_requests','admin_recent_assignments','admin_recent_approvals','admin_currently_clocked_in','admin_list_clock_entries','get_my_open_clock_entry'].includes(rpc ?? '')) return respond([])
    return blocked()
  }
  if (!url.pathname.includes('/rest/v1/') || !['GET','HEAD'].includes(method)) return blocked()
  const table = url.pathname.split('/').pop() ?? ''
  let rows = [...(sampleTables[table] ?? [])]
  for (const [key, value] of url.searchParams) {
    if (value.startsWith('eq.')) rows = rows.filter(row => String(row[key]) === value.slice(3))
    if (value.startsWith('neq.')) rows = rows.filter(row => String(row[key]) !== value.slice(4))
    if (value.startsWith('gte.')) rows = rows.filter(row => String(row[key]) >= value.slice(4))
    if (value.startsWith('gt.')) rows = rows.filter(row => String(row[key]) > value.slice(3))
    if (value.startsWith('lt.')) rows = rows.filter(row => String(row[key]) < value.slice(3))
    if (value.startsWith('in.(')) rows = rows.filter(row => value.slice(4, -1).split(',').includes(String(row[key])))
    if (value.startsWith('lte.')) rows = rows.filter(row => String(row[key]) <= value.slice(4))
  }
  const count = rows.length
  const limit = Number(url.searchParams.get('limit'))
  if (limit > 0) rows = rows.slice(0, limit)
  if (headers.get('accept')?.includes('vnd.pgrst.object+json')) return respond(rows[0] ?? null)
  return respond(rows, 200, count)
}
