const test = require('node:test')
const assert = require('node:assert/strict')
const { navigationTarget, allowPermission } = require('./navigation.cjs')
test('workspace stays in the app and external HTTPS links open in the browser', () => {
  assert.equal(navigationTarget('https://cm-audio.vercel.app/projects/123'), 'app')
  assert.equal(navigationTarget('https://www.youtube.com/watch?v=example'), 'external')
  assert.equal(navigationTarget('https://cm-audio.vercel.app.evil.example/'), 'external')
})
test('privileged and insecure URL schemes cannot leave the renderer', () => {
  for (const value of ['file:///etc/passwd','javascript:alert(1)','data:text/html,hello','http://example.com','ms-settings:test','not a URL']) assert.equal(navigationTarget(value), 'blocked')
})

test('only trusted workspace clipboard writes are permitted', () => {
  assert.equal(allowPermission('clipboard-sanitized-write', 'https://cm-audio.vercel.app/projects'), true)
  assert.equal(allowPermission('clipboard-sanitized-write', 'https://cm-audio.vercel.app'), true)
  assert.equal(allowPermission('clipboard-sanitized-write', 'https://example.com'), false)
  assert.equal(allowPermission('clipboard-read', 'https://cm-audio.vercel.app'), false)
  assert.equal(allowPermission('media', 'https://cm-audio.vercel.app'), false)
  assert.equal(allowPermission('notifications', 'https://cm-audio.vercel.app'), false)
})
