import { sampleAudio, sampleArtwork } from './mediaSamples.ts'
// Synthetic records only. Never imported by production data paths.
const now = new Date()
export const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`
const stamp = now.toISOString()
export const sampleMembers = [
  { id: 'dev-user', display_name: 'Dev Admin', email: 'preview@example.test', role: 'admin', position: 'Operations', department: 'Studio', bio: 'Production, scheduling, and team operations.', pronouns: 'they/them' },
  ...['Jamie Rivera', 'Alex Morgan', 'Riley Chen', 'Taylor Brooks'].map((display_name, index) => ({ id: `00000000-0000-4000-8000-00000000000${index+1}`, display_name, email: `member${index+1}@example.test`, role: 'member', position: ['Studio','Production','Marketing','Operations'][index], department: 'Studio', bio: null, pronouns: null })),
].map(member => ({...member, status:'active', avatar_url:null, banner_url:null, socials:{}, preferences:{}, created_at:stamp, managed_by:'dev-user'}))
function dayOffset(days: number) {
  const date = new Date(now)
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
}
const projectSeed = [
  { title:'Echoes in Gold', objective:'Mix and master the record for release, keeping the warm gold tone of the demos.', status:'active', target_date:dayOffset(14), completed_at:null },
  { title:'After Hours EP', objective:'Finish vocal edits and lock the song sequence for the EP.', status:'active', target_date:dayOffset(7), completed_at:null },
  { title:'The Long Way Home', objective:'Prepare final delivery and artwork for the album.', status:'active', target_date:dayOffset(21), completed_at:null },
  { title:'Northline Sessions', objective:'Record and arrange the Northline live sessions in Studio A.', status:'active', target_date:dayOffset(30), completed_at:null },
  { title:'Holiday Special', objective:'Deliver the holiday special mix, artwork, and rollout plan.', status:'completed', target_date:dayOffset(-12), completed_at:stamp },
  { title:'Studio B Refresh', objective:'Plan the Studio B refresh: storage, lighting, and a clearer floor plan.', status:'paused', target_date:null, completed_at:null },
  { title:'Checkmarkaudio.com RELAUNCH', objective:'Ship the refreshed marketing site.', status:'active', target_date:dayOffset(45), completed_at:null },
  { title:'Brainstorming', objective:'', status:'planned', target_date:null, completed_at:null },
  { title:'EDITS TO WORKSPACE APP', objective:'', status:'active', target_date:null, completed_at:null },
] as const
export const sampleProjects = projectSeed.map((project, index) => ({ id:`sample-project-${index}`, team_id:'sample-team', owner_id:'dev-user', title:project.title, name:project.title, objective:project.objective, status:project.status, target_date:project.target_date, created_at:stamp, updated_at:stamp, completed_at:project.completed_at }))
export const sampleTasks = ['Review the latest mix','Prepare session files','Confirm the vocal session'].map((title,index) => ({ id:`sample-task-${index}`, title, description:null, category:'Production', sort_order:index, is_required:false, is_completed:false, completed_at:null, due_date:today, visible_on_overview:true, source_type:'custom', source_template_id:null, source_template_item_id:null, created_at:stamp, updated_at:stamp, scope:'member', assigned_to:'dev-user', assigned_to_name:'Dev Admin', can_complete:true, batch:null, project_id:sampleProjects[index]!.id, project_objective_id:null }))
export const sampleSessions = ['Mix review','Vocal session','Team sync'].map((client_name,index) => ({id:`sample-session-${index}`, project_id:sampleProjects[index]!.id, client_name, session_date:today, start_time:['10:00:00','12:30:00','15:00:00'][index], end_time:['11:00:00','14:00:00','16:00:00'][index], session_type:['mixing','recording','meeting'][index], status:'confirmed', room:['Studio A','Studio B','Creative room'][index], notes:null, created_by:'dev-user', assigned_to:sampleMembers[index]!.id, google_event_id:null, google_sync_status:'synced', created_at:stamp}))
// A few more sessions spread over the month so the phone month grid has chips and a "+N" day (sample mode only).
const extraSessionSeed: [number, string, string, string, string, string][] = [
  [-3, 'Guitar overdubs', '11:00:00', '13:00:00', 'recording', 'Studio A'],
  [1, 'Vocal comp', '09:30:00', '11:00:00', 'lesson', 'Studio B'],
  [1, 'Artwork call', '12:00:00', '12:45:00', 'meeting', 'Creative room'],
  [1, 'Mastering', '13:30:00', '15:30:00', 'mixing', 'Studio A'],
  [1, 'Client review', '16:00:00', '17:00:00', 'meeting', 'Studio B'],
  [3, 'Podcast tape', '10:00:00', '12:00:00', 'recording', 'Studio A'],
  [6, 'Mix review 2', '14:00:00', '16:00:00', 'mixing', 'Studio B'],
  [9, 'Team sync', '15:00:00', '16:00:00', 'meeting', 'Creative room'],
  [9, 'Strings tracking', '10:00:00', '14:00:00', 'recording', 'Studio A'],
]
sampleSessions.push(...extraSessionSeed.map(([offset, client_name, start_time, end_time, session_type, room], index) => ({id:`sample-session-extra-${index}`, project_id:sampleProjects[index % 4]!.id, client_name, session_date:dayOffset(offset), start_time, end_time, session_type, status:'confirmed', room, notes:null, created_by:'dev-user', assigned_to:sampleMembers[index % 3]!.id, google_event_id:null, google_sync_status:'synced', created_at:stamp})))
const channels = ['Mix review','Session planning','Announcements'].map((name,index) => ({ id:`sample-channel-${index}`, name, slug:`sample-${index}`, description:'', kind:'public', pinned_at:null, created_at:stamp }))
export const sampleMessages = channels.flatMap(channel => ['The latest mix is ready for review. https://example.com/studio-monitors', 'I’ll check the vocal balance before the session.', 'Session files are organized and ready.'].map((content,index) => ({ id:`${channel.id}-message-${index}`, channel_id:channel.id, sender_name:sampleMembers[index]!.display_name, sender_id:sampleMembers[index]!.id, sender_initial:sampleMembers[index]!.display_name.charAt(0), content, created_at:new Date(now.getTime()-(3-index)*600000).toISOString(), attachments:[], edited_at:null })))
export const sampleTables: Record<string, Record<string, unknown>[]> = {
  team_members:sampleMembers, projects:sampleProjects, assigned_tasks:sampleTasks, sessions:sampleSessions, chat_channels:channels, chat_messages:sampleMessages,
  private_tasks: ['Pack my headphones', 'Write down ideas for the next mix', 'Back up my session notes'].map((title, index) => ({
    id: 'sample-private-' + index, title, owner_id: 'dev-user', created_at: stamp, is_completed: index === 2,
    is_required: false, due_date: index === 0 ? today : null, project_id: null, project_objective_id: null,
  })),
  media_submissions: ['EchoesInGold_Mix04.wav','StudioSession_CamA.mp4','AfterHours_Cover03.png','Northline_VocalComp.aiff','Master_Print_v2.wav','Mix_Notes_Round04.pdf'].map((original_filename,index) => ({id:`sample-media-${index}`, member_id:'dev-user', drive_file_id:`sample-file-${index}`, drive_view_url:null, original_filename, stored_filename:original_filename, size_bytes:(index+1)*1024*1024, content_type:['audio/wav','video/mp4','image/png','audio/aiff','audio/wav','application/pdf'][index], created_at:stamp, submitter:{display_name:sampleMembers[index%sampleMembers.length]!.display_name}})),
}
export const sampleThreads = sampleMembers.slice(1,3).map((member,index) => ({channel_id:`sample-dm-${index}`,kind:'dm',title:null,members:[{id:member.id,display_name:member.display_name,avatar_url:null}],unread_count:index === 0 ? 2 : 0,latest_id:`sample-dm-message-${index}`,latest_content:['The session files are ready.','Thursday works for me.'][index],latest_sender:member.display_name,latest_created_at:stamp,last_read_at:stamp}))
for (const thread of sampleThreads) {
  sampleTables.chat_messages!.push({id:thread.latest_id,channel_id:thread.channel_id,sender_name:thread.latest_sender,sender_id:thread.members[0]!.id,sender_initial:thread.latest_sender.charAt(0),content:thread.latest_content,created_at:stamp,attachments:[],edited_at:null})
}

Object.assign(sampleTables.media_submissions![0]!, { drive_view_url: sampleAudio, size_bytes: 16044 })
Object.assign(sampleTables.media_submissions![2]!, { original_filename: 'AfterHours_Cover03.svg', content_type: 'image/svg+xml', drive_view_url: sampleArtwork, size_bytes: 706 })
Object.assign(sampleTasks[0]!, { project_task_images: [{ task_id: sampleTasks[0]!.id }] })
sampleTables.project_task_images = [{ task_id: sampleTasks[0]!.id, image: sampleArtwork }]
const objectiveDone = [0, 1, 2, 1, 3, 0]
sampleTables.project_objectives = sampleProjects.flatMap((project,index) => ['Prepare','Review','Deliver'].map((title,step) => {
  const is_completed = step < objectiveDone[index]!
  return {id:`${project.id}-objective-${step}`,project_id:project.id,title,sort_order:step,is_completed,completed_at:is_completed?stamp:null,created_at:stamp}
}))

function projectMember(projectId: string, member: (typeof sampleMembers)[number]) {
  return { project_id:projectId, member_id:member.id, member:{display_name:member.display_name,avatar_url:member.avatar_url} }
}
sampleTables.project_members = [
  projectMember('sample-project-0', sampleMembers[0]!), projectMember('sample-project-0', sampleMembers[1]!), projectMember('sample-project-0', sampleMembers[2]!),
  projectMember('sample-project-1', sampleMembers[0]!), projectMember('sample-project-1', sampleMembers[3]!),
  projectMember('sample-project-2', sampleMembers[0]!), projectMember('sample-project-2', sampleMembers[4]!), projectMember('sample-project-2', sampleMembers[1]!),
  projectMember('sample-project-3', sampleMembers[0]!), projectMember('sample-project-3', sampleMembers[2]!), projectMember('sample-project-3', sampleMembers[3]!), projectMember('sample-project-3', sampleMembers[4]!),
  projectMember('sample-project-4', sampleMembers[0]!), projectMember('sample-project-4', sampleMembers[1]!),
  projectMember('sample-project-5', sampleMembers[0]!), projectMember('sample-project-5', sampleMembers[4]!),
]

// Project-tool UI fixtures only; sample edits live in memory and reset on reload.
sampleTables.project_toolboards = [{project_id:'sample-project-0',revision:1,updated_at:stamp,content:{version:1,tools:[
  {id:'fixture-tasks',type:'tasks',title:'Next steps',wide:false,objectiveId:null},
  {id:'fixture-note',type:'note',title:'Studio ideas',wide:false,text:'Warm lighting. Clear floors. Everything has a home.'},
  {id:'fixture-measure',type:'measurements',title:'Measurements',wide:false,entries:[
    {id:'fixture-closet',name:'Closet opening',width:'34',depth:'18',height:'72',unit:'in',notes:'Leave room for the door.'},
    {id:'fixture-booth',name:'Vocal booth',width:'48',depth:'48',height:'96',unit:'in',notes:'Keep the ceiling clear of lights.'},
  ]},
  {id:'fixture-shopping',type:'shopping',title:'Shopping list',wide:false,items:[
    {id:'fixture-shelf',name:'Storage shelf',done:false,measurementId:'fixture-closet'},
    {id:'fixture-cable',name:'Gold patch cable',done:false,measurementId:null},
    {id:'fixture-lamp',name:'Desk lamp',done:true,measurementId:null},
  ]},
  {id:'fixture-sketch',type:'sketch',title:'Room sketch',wide:true,strokes:[{width:4,points:[[80,80],[920,80],[920,520],[80,520],[80,80]]},{width:2,points:[[80,200],[400,200],[400,520]]}],text:'Rough floor plan for the vocal booth and closet.'},
]}}]

sampleTables.project_inspo_images = [
  {id:'inspo-gold',project_id:'sample-project-0',team_id:'sample-team',created_by:'dev-user',title:'Gold tone reference',public_url:'/project-art/mic.png',storage_path:'sample-team/sample-project-0/inspo/dev-user/mic.png',created_at:stamp},
  {id:'inspo-vinyl',project_id:'sample-project-0',team_id:'sample-team',created_by:'dev-user',title:'Artwork mood',public_url:'/project-art/cd.png',storage_path:'sample-team/sample-project-0/inspo/dev-user/cd.png',created_at:stamp},
]
