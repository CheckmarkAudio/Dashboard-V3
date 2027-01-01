import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Profile, StaffProfile } from './api.ts'
import { createStudioDemo } from './studioDemo.ts'

test('The studio walkthrough is isolated, and only the engineer can confirm a client request', async () => {
  const demo = createStudioDemo('/fixture.mp3')
  const client = demo.artist('jordan')
  const staff = demo.staff('jordan')
  const request = { id: 'jordan-req', decision: 'confirm' }
  const original = await client.post<Profile>('overview')
  await assert.rejects(client.post('decide', request), /Only studio staff/)
  assert.equal(original.requests.length, 1)
  assert.equal(original.sessions.length, 1)
  await staff.post('decide', request)
  const after = await client.post<Profile>('overview')
  assert.equal(after.requests.length, 0)
  assert.equal(after.sessions.length, 2)
  assert.equal((await demo.artist('sarah').post<Profile>('overview')).sessions.length, 1)
  const reopened = createStudioDemo('/fixture.mp3').artist('jordan')
  assert.equal((await reopened.post<Profile>('overview')).sessions.length, 1)
})
test('A demo credit stays private, is idempotent and cannot overdraw', async () => {
  const demo = createStudioDemo('/fixture.mp3')
  const staff = demo.staff('sarah')
  const client = demo.artist('sarah')
  const entry = { id: 'demo-credit', reason: 'Studio session', minutes: 60, paidCents: 5000 }
  await assert.rejects(client.post('credit', entry), /Only studio staff/)
  await staff.post('credit', entry)
  await staff.post('credit', entry)
  const view = await client.post<Profile>('overview')
  assert.equal(view.balanceMinutes, 60)
  assert.equal(view.credits?.length, 1)
  assert.equal(view.credits?.[0]?.paidCents, undefined)
  assert.equal((await staff.post<StaffProfile>('overview')).credits?.[0]?.paidCents, 5000)
  await assert.rejects(staff.post('credit', { ...entry, id: 'extra', minutes: -90 }), /amount/)
  await staff.post('credit', { ...entry, id: 'apply', minutes: -60 })
  assert.equal((await client.post<Profile>('overview')).balanceMinutes, 0)
})
test('The demo keeps unshared files and disabled accounts out of client view', async () => {
  const demo = createStudioDemo('/fixture.mp3')
  const client = demo.artist('sarah')
  assert.equal(await client.url('sarah-check', 'original'), '/fixture.mp3')
  await assert.rejects(client.url('sarah-draft', 'original'), /unavailable/)
  await assert.rejects(client.url('jordan-check', 'original'), /unavailable/)
  await demo.staff('sarah').post('revoke')
  await assert.rejects(client.post('overview'), /Access off/)
  await demo.staff('sarah').post('invite')
  assert.equal((await client.post<Profile>('overview')).client, 'sarah')
})
