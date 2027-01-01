import { fixture, id } from './fixture.mjs'
import assert from 'node:assert/strict'
const { staff, client, db } = await fixture()
try {
  await db.exec('set role authenticated')
  await assert.rejects(staff('directory'), /permission denied/)
  await db.exec('reset role')
  assert.equal((await staff('directory')).people.length, 2)
  const email = 'sarah@example.test'
  await staff('assign', { engineers: [id(3)] })
  await staff('invite', { email })
  await client('eligible', { email }, 'challenge')
  await client('login', { email, principal: id(9), challenge: 'challenge' })
  const other = { client: id(7), email: 'mark@example.test' }
  await staff('assign', { ...other, engineers: [id(4)] })
  await staff('invite', other)
  await client('eligible', other, 'second-challenge')
  await client('login', { ...other, principal: id(8), challenge: 'second-challenge' }, 'mark-login')
  assert.equal((await client('overview', { client: id(6) }, 'mark-login')).client, id(7))
  await assert.rejects(client('note', { body: 'Attempt' }))
  await staff('note', { body: 'Private' }, 3)
  assert.equal((await staff('overview', {}, 3)).notes[0].body, 'Private')
  assert.equal((await client('overview', { client: id(7) })).notes, undefined)
  for (const actor of [4, 5]) await assert.rejects(staff('overview', {}, actor))
  const slot = {
    day: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    engineer: id(3),
    minutes: 60,
    starts: '11:00',
    service: 'Recording',
  }
  assert.ok((await client('slots', slot)).includes(slot.starts))
  for (let n of [11, 12]) await client('request', { ...slot, id: id(n) })
  assert.equal((await client('overview')).sessions.length, 0)
  const decision = { id: id(11), decision: 'confirm' }
  await assert.rejects(client('decide', decision))
  await assert.rejects(staff('decide', decision), /Only the assigned engineer/)
  await staff('assign', { engineers: [id(3), id(4)] })
  await assert.rejects(staff('decide', decision, 4), /Only the assigned engineer/)
  await assert.rejects(staff('propose', { ...slot, id: id(11) }, 4), /Only the assigned engineer/)
  await assert.rejects(staff('withdraw', decision, 3))
  assert.equal((await staff('overview', {}, 3)).viewerId, id(3))
  assert.equal((await client('overview')).sessions.length, 0)
  const { booking } = await staff('decide', decision, 3)
  await staff('decide', decision, 3)
  assert.equal((await client('overview')).sessions.length, 1)
  await assert.rejects(staff('decide', { ...decision, id: id(12) }, 3), /unavailable/)
  await staff('decide', { id: id(12), decision: 'decline' }, 3)
  await client('request', { ...slot, kind: 'change', id: id(13), booking, starts: '12:00' })
  await staff('propose', { ...slot, id: id(13), starts: '13:00' }, 3)
  assert.equal((await client('overview')).sessions[0].starts, '11:00')
  await assert.rejects(staff('decide', { id: id(13), decision: 'confirm' }, 3))
  assert.equal((await client('accept', { id: id(13) })).status, 'requested')
  assert.equal((await client('overview')).sessions[0].starts, '11:00')
  await assert.rejects(client('accept', { id: id(13) }))
  await staff('decide', { id: id(13), decision: 'confirm' }, 3)
  assert.equal((await client('overview')).sessions[0].starts, '13:00')
  await client('request', { id: id(14), booking, kind: 'cancel' })
  assert.equal((await client('overview')).sessions[0].status, 'confirmed')
  await staff('decide', { id: id(14), decision: 'confirm' }, 3)
  assert.equal((await client('overview')).sessions[0].status, 'cancelled')
  await client('request', { ...slot, id: id(15) })
  await staff('propose', { ...slot, starts: '15:00', id: id(15) }, 3)
  await client('accept', { id: id(15) })
  assert.equal((await client('overview')).sessions.length, 1)
  await staff('decide', { id: id(15), decision: 'confirm' }, 3)
  assert.equal((await client('overview')).sessions.length, 2)
  console.log('PASS permissions, requests, conflict checks, changes and cancellation')
  const time = { id: id(40), minutes: 150, paidCents: 12500, reason: 'Studio block' }
  await assert.rejects(client('credit', time))
  await assert.rejects(staff('credit', time, 3))
  await staff('credit', time)
  await staff('credit', time)
  await assert.rejects(staff('credit', { ...time, minutes: 30 }))
  const account = await client('overview')
  assert.equal(account.balanceMinutes, 150)
  assert.equal(account.credits.length, 1)
  assert.equal(account.credits[0].paidCents, undefined)
  assert.equal((await staff('overview')).credits[0].paidCents, 12500)
  assert.equal((await client('overview', {}, 'mark-login')).balanceMinutes, 0)
  await client('request', { ...slot, id: id(43) })
  assert.equal((await client('overview')).balanceMinutes, 150)
  const usage = { id: id(41), minutes: -30, reason: 'Mix session' }
  await staff('credit', usage, 3)
  await assert.rejects(staff('credit', { ...usage, id: id(42), minutes: -121 }, 3))
  await staff('credit', { ...usage, id: id(42), minutes: -120 }, 3)
  assert.equal((await client('overview')).balanceMinutes, 0)
  console.log('PASS credit isolation, idempotency, role checks, overdraw, zero balance')
  const work = id(20),
    file = { work, id: id(21), label: 'Mix.wav', filename: 'Mix.wav', bytes: 6 }
  await staff('work', { id: work, title: 'Blue Hour' })
  await staff('start', file)
  await staff('cursor', { ...file, cursor: 'abc' })
  await staff('advance', { ...file, cursor: 'abc', previous: 0, offset: 6 })
  await staff('finish', { ...file, cursor: 'abc', rev: '123', provider: 'id:2' })
  const job = await client('scanJob')
  await client('scanned', { id: job.id, lease: job.lease, result: 'ready', preview: '456' })
  assert.equal((await client('overview')).files.length, 0)
  await assert.rejects(client('read', file))
  await assert.rejects(
    staff('publish', {
      id: id(22),
      work,
      recipient: other.email,
      files: [file.id],
      downloads: false,
      kind: 'Mix',
    }),
  )
  await staff('publish', {
    id: id(22),
    work,
    recipient: email,
    files: [file.id],
    downloads: false,
    kind: 'Mix',
  })
  assert.equal((await client('overview')).files.length, 1)
  await assert.rejects(client('read', file))
  assert.equal((await client('read', { ...file, mode: 'preview' })).rev, '456')
  await assert.rejects(client('read', { ...file, mode: 'preview' }, 'mark-login'))
  await assert.rejects(client('withdrawDelivery', { id: id(22) }))
  await staff('ticket', { id: file.id, digest: 'temporary' }, 3)
  assert.equal((await client('redeem', { id: file.id }, 'temporary')).rev, '123')
  await staff('withdrawDelivery', { id: id(22) })
  await assert.rejects(client('read', { ...file, mode: 'preview' }))
  const second = { ...file, id: id(23) }
  await staff('start', second)
  await staff('cursor', { ...second, cursor: 'two' })
  await staff('advance', { ...second, cursor: 'two', previous: 0, offset: 6 })
  await staff('finish', { ...second, cursor: 'two', rev: '789', provider: 'id:3' })
  const next = await client('scanJob')
  await client('scanned', { id: next.id, lease: next.lease, result: 'ready', preview: '987' })
  await staff('publish', {
    id: id(24),
    work,
    recipient: email,
    files: [second.id],
    downloads: true,
    kind: 'Master',
  })
  assert.equal((await client('overview')).files[0].version, 2)
  assert.equal((await client('read', { id: second.id, mode: 'original' })).rev, '789')
  await staff('assign', { engineers: [id(4)] })
  await assert.rejects(staff('overview', {}, 3))
  await assert.rejects(client('redeem', { id: file.id }, 'temporary'))
  await db.exec("update clients set email='new@example.test' where id='" + id(7) + "'")
  await assert.rejects(client('overview', {}, 'mark-login'))
  await staff('revoke')
  await staff('invite', { email })
  await db.exec("update client_portal.accounts set expires=now()-interval '1 minute'")
  assert.equal(await client('eligible', { email }, 'expired'), null)
  await staff('revoke')
  await assert.rejects(client('overview'))
  console.log('PASS file lifecycle, listen only, withdrawal, staff and client revocation')
} catch (e) {
  console.error(e.message, e.where, e.detail)
  process.exitCode = 1
} finally {
  await db.close()
}
