import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sampleFetch } from './sampleFetch.ts'

test('Studio B conflict checks exclude sessions that start at the end of a slot', async () => {
  const url = 'https://example.test/rest/v1/sessions?room=eq.Studio%20B&end_time=gt.10:00:00&start_time=lt.'
  const check = async (end: string) => (await (await sampleFetch(url + end)).json() as {client_name:string}[])
    .some(row => row.client_name === 'Vocal session')
  assert.equal(await check('12:30:00'), false)
  assert.equal(await check('12:45:00'), true)
})

test('sample writes and unknown RPCs fail without touching the network', async () => {
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => { calls++; throw new Error('Network must not be used') }
  try {
    for (const [path, method] of [
      ['/rest/v1/chat_messages','POST'], ['/rest/v1/team_members','PATCH'], ['/rest/v1/sessions','DELETE'],
      ['/rest/v1/rpc/complete_assigned_task','POST'], ['/functions/v1/upload-to-dropbox','POST'], ['/auth/v1/user','PUT'],
    ]) {
      const response = await sampleFetch(`https://example.test${path}`, {method})
      assert.equal(response.status, 403)
      assert.equal((await response.json()).code, 'SAMPLE_READ_ONLY')
    }
    assert.equal(calls, 0)
  } finally { globalThis.fetch = originalFetch }
})
test('profile and date filters return only matching sample records', async () => {
  const profile = await sampleFetch('https://example.test/rest/v1/team_members?id=eq.dev-user', {headers:{Accept:'application/vnd.pgrst.object+json'}})
  assert.equal((await profile.json()).display_name, 'Dev Admin')
  const empty = await sampleFetch('https://example.test/rest/v1/sessions?session_date=gte.2099-01-01')
  assert.deepEqual(await empty.json(), [])
})
test('public channels exclude private messages', async () => {
  const response = await sampleFetch('https://example.test/rest/v1/chat_messages?channel_id=eq.sample-channel-0')
  const messages = await response.json()
  assert.equal(messages.length, 3)
  assert.ok(messages.every((row: {channel_id:string}) => row.channel_id === 'sample-channel-0'))
})
test('sample personal queues do not show another member’s assigned tasks', async () => {
  const response = await sampleFetch('https://example.test/rest/v1/rpc/get_member_assigned_tasks', {method:'POST',body:JSON.stringify({p_user_id:'another-member'})})
  assert.deepEqual(await response.json(), [])
})

test('sample preview can read inspiration images and save them in memory', async () => {
  const list = await sampleFetch('https://example.test/rest/v1/project_inspo_images?project_id=eq.sample-project-0')
  const images = await list.json()
  assert.ok(Array.isArray(images) && images.length >= 2)
  assert.ok(images.every((row: {project_id:string}) => row.project_id === 'sample-project-0'))
  const added = await sampleFetch('https://example.test/rest/v1/rpc/add_project_inspo_image', {
    method: 'POST',
    body: JSON.stringify({
      p_project_id: 'sample-project-0',
      p_title: 'Test upload',
      p_storage_path: 'sample-team/sample-project-0/inspo/dev-user/test.png',
      p_public_url: 'https://example.test/storage/v1/object/public/project-media/sample-team/sample-project-0/inspo/dev-user/test.png',
    }),
  })
  assert.equal(added.status, 200)
  const row = await added.json() as {id:string}
  const deleted = await sampleFetch('https://example.test/rest/v1/rpc/delete_project_inspo_image', {
    method: 'POST',
    body: JSON.stringify({ p_image_id: row.id }),
  })
  assert.equal(deleted.status, 200)
})

test('a watch assignment shares its identity and completion with the recipient queue', async () => {
  const rpc = async (name:string, body:object) => (await sampleFetch('https://example.test/rest/v1/rpc/'+name, {method:'POST',body:JSON.stringify(body)})).json()
  const recipient = '00000000-0000-4000-8000-000000000001'
  const video = 'https://youtu.be/example'
  await rpc('assign_custom_task_to_members', {p_member_ids:[recipient],p_title:'Watch: studio',p_description:video,p_category:'Watch list'})
  const [item] = await rpc('get_member_assigned_tasks',{p_user_id:recipient})
  assert.equal(item.description,video)
  assert.equal(item.is_completed,false)
  await rpc('complete_assigned_task',{p_assigned_task_id:item.id,p_is_completed:true})
  const [teamItem] = await rpc('get_team_assigned_tasks',{})
  assert.equal(teamItem.id,item.id)
  assert.equal(teamItem.is_completed,true)
})

test('Forum and Projects share one conversation per project, separate from DMs and other projects', async () => {
  const base = 'https://example.test/rest/v1/'
  const open = async (id:string) => sampleFetch(base+'rpc/open_project_chat', {
    method:'POST',body:JSON.stringify({p_project_id:id}),
  })
  const room = await (await open('sample-project-0')).json()
  assert.equal(room, 'room-sample-project-0')
  assert.equal((await open('unknown')).status,403)
  const sent = await sampleFetch(base+'chat_messages',{method:'POST',body:JSON.stringify({channel_id:room, content:'Review'})})
  assert.equal(sent.status,201)
  const read = async (project:string) => {
    const channel = await (await open(project)).json()
    return (await sampleFetch(base+'chat_messages?channel_id=eq.'+channel)).json()
  }
  assert.equal((await read('sample-project-0'))[0].content,'Review')
  assert.deepEqual(await read('sample-project-1'),[])
  const dms = await (await sampleFetch(base+'rpc/get_dm_threads')).json()
  assert.ok(!dms.some((dm:{channel_id:string}) => dm.channel_id === room))
})

test('private task examples stay in the sample owner’s list', async () => {
  const tasks = async (owner: string) =>
    (await sampleFetch('https://example.test/rest/v1/private_tasks?owner_id=eq.' + owner)).json()
  const mine = await tasks('dev-user')
  assert.ok(mine.length > 0)
  assert.ok(mine.every((task: { owner_id: string }) => task.owner_id === 'dev-user'))
  assert.deepEqual(await tasks('another-member'), [])
})
