const { app, BrowserWindow, Menu, shell, session } = require('electron')
const path = require('node:path')
const { createCompanions } = require('./companions/index.cjs')
const { APP_ORIGIN, navigationTarget, allowPermission } = require('./navigation.cjs')
let mainWindow
app.enableSandbox()
app.setName('Checkmark Workspace')
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()
else {
  let companions
  function reportCompanion(name) {
    const wc = mainWindow?.webContents
    if (wc && !wc.isDestroyed() && navigationTarget(wc.getURL()) === 'app') {
      wc.send('workspace-companion', name)
    }
  }
  function bringForward(tasks = false) {
    if (!mainWindow) return openWorkspace(tasks ? '/daily' : '/projects')
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
    if (tasks && mainWindow.webContents.getURL().split(/[?#]/)[0] !== APP_ORIGIN + '/daily') {
      void mainWindow.loadURL(APP_ORIGIN + '/daily?source=desktop')
    }
  }
  app.on('second-instance', () => { if (app.isReady()) bringForward() })
  function openWorkspace(route = '/projects') {
    mainWindow = new BrowserWindow({
      width: 1280, height: 860, minWidth: 420, minHeight: 560,
      title: 'Checkmark Workspace', backgroundColor: '#292522',
      icon: path.join(__dirname, 'assets/icon.png'),
      webPreferences: { preload: path.join(__dirname, 'companions', 'badge.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, spellcheck: true },
    })
    mainWindow.webContents.setUserAgent(mainWindow.webContents.getUserAgent() + ' CheckmarkWorkspaceDesktop/' + app.getVersion())
    mainWindow.webContents.on('did-finish-load', () => reportCompanion(companions.activeName()))
    const navigate = (event, url) => {
      const target = navigationTarget(url)
      if (target !== 'app') {
        event.preventDefault()
        if (target === 'external') void shell.openExternal(url)
      }
    }
    mainWindow.webContents.on('will-navigate', navigate)
    mainWindow.webContents.on('will-redirect', (event, url) => {
      if (navigationTarget(url) !== 'app') event.preventDefault()
    })
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      const target = navigationTarget(url)
      if (target === 'app') void mainWindow.loadURL(url)
      else if (target === 'external') void shell.openExternal(url)
      return { action: 'deny' }
    })
    mainWindow.webContents.on('will-attach-webview', event => event.preventDefault())
    mainWindow.webContents.on('did-fail-load', (_event, code, _description, _url, isMainFrame) => {
      if (isMainFrame && code !== -3) void mainWindow.loadFile(path.join(__dirname, 'offline.html'))
    })
    mainWindow.on('closed', () => { mainWindow = null })
    void mainWindow.loadURL(APP_ORIGIN + route + '?source=desktop')
  }
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_contents, permission, callback, details) => callback(allowPermission(permission, details.requestingUrl)))
    session.defaultSession.setPermissionCheckHandler((_contents, permission, requestingOrigin) => allowPermission(permission, requestingOrigin))
    companions = createCompanions(() => bringForward(!mainWindow), () => bringForward(true), reportCompanion)
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
      { role: 'editMenu' },
      { label: 'View', submenu: [
        ...companions.items, { type: 'separator' },
        { label: 'Reload workspace', accelerator: 'CmdOrCtrl+R', click: () => { if (mainWindow) void mainWindow.loadURL(APP_ORIGIN + '/projects?source=desktop') } },
        { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' },
      ] },
      { role: 'windowMenu' },
    ]))
    openWorkspace()
    companions.startUp(mainWindow)
    app.on('activate', () => { if (!mainWindow) openWorkspace() })
  })
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
}
