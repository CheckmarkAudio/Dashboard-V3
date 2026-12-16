// Launch with the development Electron binary. The preview never contacts production.
const { app, session } = require('electron')
const { mkdtempSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')
app.setPath('userData', mkdtempSync(path.join(tmpdir(), 'checkmark-companions-')))
app.whenReady().then(() => {
  session.defaultSession.protocol.handle('https', request => {
    const tasks = new URL(request.url).pathname === '/daily'
    return new Response(`<!doctype html><html lang="en"><title>Companion preview</title>
      <style>body{display:grid;place-content:center;background:#f8f6ee;color:#193d44;margin:0;min-height:100vh;text-align:center;font:17px system-ui}
      h1{font:42px Georgia;margin:0}p{line-height:1.6}small{color:#52676c}</style>
      <h1>${tasks ? 'My tasks' : 'Checkmark Workspace'}</h1>
      <p>Click your companion to return here from another app.<br>Right-click for My tasks, size, motion, or Hide companion.</p>
      <small>Desktop preview · Sample window only · View → Choose companion</small></html>`, {
      headers: { 'content-type': 'text/html; charset=utf-8' },
    })
  })
})
require('./main.cjs')
