const { app, BrowserWindow, Menu, shell, session } = require('electron')
const path = require('node:path')
const { APP_ORIGIN, navigationTarget, allowPermission } = require('./navigation.cjs')
let mainWindow
app.enableSandbox()
app.setName('Checkmark Workspace')
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()
else {
  app.on('second-instance', () => {
    if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus() }
  })
  function openWorkspace() {
    mainWindow = new BrowserWindow({
      width: 1280, height: 860, minWidth: 420, minHeight: 560,
      title: 'Checkmark Workspace', backgroundColor: '#292522',
      icon: path.join(__dirname, 'assets/icon.png'),
      webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, spellcheck: true },
    })
    mainWindow.webContents.setUserAgent(mainWindow.webContents.getUserAgent() + ' CheckmarkWorkspaceDesktop/1.0')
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
    void mainWindow.loadURL(APP_ORIGIN + '/projects?source=desktop')
  }
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_contents, permission, callback, details) => callback(allowPermission(permission, details.requestingUrl)))
    session.defaultSession.setPermissionCheckHandler((_contents, permission, requestingOrigin) => allowPermission(permission, requestingOrigin))
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
      { role: 'editMenu' },
      { label: 'View', submenu: [
        { label: 'Reload workspace', accelerator: 'CmdOrCtrl+R', click: () => { if (mainWindow) void mainWindow.loadURL(APP_ORIGIN + '/projects?source=desktop') } },
        { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' },
      ] },
      { role: 'windowMenu' },
    ]))
    openWorkspace()
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) openWorkspace() })
  })
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
}
