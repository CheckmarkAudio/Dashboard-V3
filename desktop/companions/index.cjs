const { app, BrowserWindow, Menu, screen } = require('electron')
const path = require('node:path')
const { names, read, save, position, gesture } = require('./state.cjs')

function localWindow(options, action) {
  const win = new BrowserWindow({
    frame: false, resizable: false, maximizable: false, minimizable: false,
    fullscreenable: false, show: false, skipTaskbar: true, ...options,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), partition: 'companion',
      sandbox: true, nodeIntegration: false, contextIsolation: true, webSecurity: true,
    },
  })
  if (process.platform !== 'darwin') win.removeMenu()
  const wc = win.webContents
  wc.session.setPermissionRequestHandler((_wc, _name, answer) => answer(false))
  wc.session.setPermissionCheckHandler(() => false)
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
  for (const name of ['will-navigate', 'will-redirect', 'will-attach-webview']) {
    wc.on(name, event => event.preventDefault())
  }
  wc.ipc.on('companion', (event, value, cursor) => {
    if (event.senderFrame === wc.mainFrame) action(value, cursor)
  })
  return win
}

function createCompanions(open, tasks, onChange = () => {}) {
  const file = path.join(app.getPath('userData'), 'companion.json')
  const prefs = read(file)
  const activeName = () => prefs.enabled ? prefs.name : null
  let head, picker, start, dragging = false
  const items = [
    { label: 'Choose companion…', click: () => choose() },
    { id: 'show-companion', label: 'Show companion', type: 'checkbox', checked: prefs.enabled,
      click: entry => {
        if (entry.checked && !prefs.name) {
          entry.checked = false
          choose()
        } else setEnabled(entry.checked)
      } },
  ]

  function place(point = prefs) {
    if (!head) return
    const { size } = prefs
    const display = point.x === null || point.y === null ? screen.getPrimaryDisplay()
      : screen.getDisplayNearestPoint({ x: point.x + size / 2, y: point.y + size / 2 })
    const { x, y } = position({ ...point, size }, display.workArea)
    head.setBounds({ x, y, width: size, height: size })
    Object.assign(prefs, { x, y })
  }

  function menu() {
    Menu.buildFromTemplate([
      { label: 'Show Workspace', click: open },
      { label: 'Open My tasks', click: tasks },
      { type: 'separator' },
      { label: 'Switch companion', submenu: names.map(name => ({
        label: name, type: 'radio', checked: prefs.name === name,
        click: () => setEnabled(true, name),
      })) },
      { label: 'Size', submenu: [72, 96, 128].map((size, i) => ({
        label: ['Small', 'Medium', 'Large'][i], type: 'radio', checked: prefs.size === size,
        click: () => { prefs.size = size; place(); save(file, prefs) },
      })) },
      { label: 'Gentle motion', type: 'checkbox', checked: prefs.motion, click: entry => {
        prefs.motion = entry.checked
        updateAppearance()
        save(file, prefs)
      } },
      { label: 'Hide companion', click: () => setEnabled(false) },
      { type: 'separator' },
      { label: 'Quit Checkmark Workspace', click: () => app.quit() },
    ]).popup({ window: head })
  }

  function handle(action, cursor) {
    if (!head) return
    if (action === 'open') return open()
    if (action === 'menu') { start = null; return menu() }
    if (action === 'cancel') { start = null; return }
    if (!Number.isSafeInteger(cursor?.x) || !Number.isSafeInteger(cursor?.y)) return
    if (action === 'down') {
      start = { ...head.getBounds(), cursor }
      dragging = false
      return
    }
    if (!start) return
    const point = gesture(start, cursor, dragging)
    if (point) { dragging = true; place(point) }
    if (action === 'up') {
      start = null
      if (dragging) save(file, prefs)
      else open()
    }
  }

  function updateAppearance() {
    head?.webContents.send('appearance', prefs.name, prefs.motion)
  }

  function show() {
    if (head) return updateAppearance()
    const win = localWindow({
      title: 'Workspace companion', width: prefs.size, height: prefs.size, transparent: true,
      alwaysOnTop: true, focusable: false, acceptFirstMouse: true, hasShadow: false,
      backgroundColor: '#00000000', roundedCorners: false,
    }, handle)
    head = win
    place()
    if (process.platform === 'darwin') {
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true })
    }
    win.once('closed', () => { if (head === win) { head = null; start = null } })
    win.once('ready-to-show', () => {
      if (head !== win) return
      updateAppearance()
      win.showInactive()
    })
    void win.loadFile(path.join(__dirname, 'floating.html'))
  }

  function setEnabled(enabled, name = prefs.name) {
    if (enabled && !names.includes(name)) return
    prefs.name = name
    prefs.offered = true
    prefs.enabled = enabled
    save(file, prefs)
    const check = Menu.getApplicationMenu()?.getMenuItemById('show-companion')
    if (check) check.checked = enabled
    onChange(activeName())
    if (enabled) show()
    else if (head) { open(); head.close() }
  }

  function choose(parent) {
    if (picker) { picker.focus(); return }
    const win = localWindow({
      title: 'Choose your companion', width: 536, height: 426, parent, modal: Boolean(parent),
      backgroundColor: '#f8f7f2',
    }, action => {
      if (names.includes(action)) setEnabled(true, action)
      else if (action !== 'skip') return
      win.close()
    })
    picker = win
    win.once('ready-to-show', () => {
      win.webContents.send('current', prefs.enabled ? prefs.name : null)
      win.show()
    })
    win.once('closed', () => {
      picker = null
      if (!prefs.offered) setEnabled(false)
    })
    void win.loadFile(path.join(__dirname, 'picker.html'))
  }

  function startUp(parent) {
    const reposition = () => { if (head) { place(); save(file, prefs) } }
    screen.on('display-removed', reposition)
    screen.on('display-metrics-changed', reposition)
    if (prefs.enabled) show()
    else if (!prefs.offered) choose(parent)
  }

  return { items, startUp, activeName }
}
module.exports = { createCompanions }
