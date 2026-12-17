import { test } from 'node:test'
import assert from 'node:assert/strict'
import { desktopRelease } from './desktopRelease.ts'

test('old desktop builds receive the matching upgrade, browsers and current builds do not', () => {
  const mac = 'Macintosh CheckmarkWorkspaceDesktop/1.1'
  assert.ok(desktopRelease(mac,'1.1.1')?.download?.endsWith('1.1.1-mac-universal.dmg'))
  assert.ok(desktopRelease('Windows NT CheckmarkWorkspaceDesktop/1.0','1.1.1')?.download?.endsWith('1.1.1-win-x64.exe'))
  assert.equal(desktopRelease(mac + '.1','1.1.1')?.download, null)
  assert.equal(desktopRelease(mac + '.10','1.1.9')?.download, null)
  assert.equal(desktopRelease('Macintosh','1.1.1'), null)
  assert.equal(desktopRelease(mac,'1.1.1/../../other'), null)
})
