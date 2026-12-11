import assert from 'node:assert/strict'
import test from 'node:test'
import { requestAppInstall } from './requestAppInstall.ts'

test('installation opens during the click before any async boundary and awaits the user choice', async () => {
  let opened = false
  let choose!: (value: {outcome: 'accepted' | 'dismissed'}) => void
  const result = requestAppInstall({prompt: async () => { opened = true }, userChoice: new Promise(resolve => { choose = resolve })})
  assert.equal(opened, true)
  choose({outcome: 'accepted'})
  assert.equal(await result, 'accepted')
})
test('missing, canceled and failed install prompts produce explicit fallback states', async () => {
  assert.equal(await requestAppInstall(null), 'unavailable')
  assert.equal(await requestAppInstall({prompt: async () => {}, userChoice: Promise.resolve({outcome: 'dismissed'})}), 'dismissed')
  assert.equal(await requestAppInstall({prompt: async () => { throw new Error('Not allowed') }, userChoice: Promise.resolve({outcome: 'accepted'})}), 'failed')
})
