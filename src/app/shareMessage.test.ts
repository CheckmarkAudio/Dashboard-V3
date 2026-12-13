import test from 'node:test'
import assert from 'node:assert/strict'
import { messageContent, workspaceShareUrl } from './shareMessage.ts'

test('sharing a project keeps the selected task but strips authentication and preview values', () => {
  assert.equal(
    workspaceShareUrl('https://workspace.test/projects/123?task=abc&sample=1&code=secret&access_token=secret#access_token=secret'),
    'https://workspace.test/projects/123?task=abc',
  )
})

test('sharing a conversation keeps its destination and strips arbitrary query parameters', () => {
  assert.equal(workspaceShareUrl('https://workspace.test/content?dm=123&token=secret'), 'https://workspace.test/content?dm=123')
  assert.equal(workspaceShareUrl('https://workspace.test/daily'), 'https://workspace.test/daily')
})

test('YouTube links, timestamps and accompanying messages are sent intact', () => {
  const message = 'Watch this part!\nhttps://www.youtube.com/watch?v=example&t=123'
  assert.equal(messageContent(`  ${message}\n`), message)
  assert.equal(messageContent('https://youtu.be/example?t=23'), 'https://youtu.be/example?t=23')
})

test('empty and oversized messages cannot be sent', () => {
  assert.throws(() => messageContent(' \n '), /Paste a link/)
  assert.throws(() => messageContent('a'.repeat(10001)), /10,000/)
  assert.equal(messageContent('a'.repeat(10000)).length, 10000)
})
