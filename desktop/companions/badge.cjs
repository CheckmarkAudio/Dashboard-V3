// Read-only. No IPC sender, event object, user profile or filesystem API reaches the web page.
const { contextBridge, ipcRenderer } = require('electron')
if (process.isMainFrame && location.origin === 'https://cm-audio.vercel.app') {
  const subscribers = new Set()
  let active = null
  ipcRenderer.on('workspace-companion', (_, name) => {
    active = ['Comet', 'Nova', 'Fuzz'].includes(name) ? name : null
    for (const notify of subscribers) notify(active)
  })
  contextBridge.exposeInMainWorld('workspaceCompanion', {
    subscribe(notify) {
      if (typeof notify !== 'function') return
      subscribers.add(notify)
      notify(active)
      return () => { subscribers.delete(notify) }
    },
  })
}
