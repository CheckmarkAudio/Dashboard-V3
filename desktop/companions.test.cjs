const test = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { names, read, save, gesture, position } = require('./companions/state.cjs')
const { readFileSync } = require('node:fs')

function profile(t) {
  const folder = mkdtempSync(join(tmpdir(), 'companion-state-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  return join(folder, 'companion.json')
}

test('first launch offers a companion without opting anyone in, Not now sticks', t => {
  const file = profile(t)
  const first = read(file)
  assert.equal(first.enabled, false)
  assert.equal(first.offered, false)
  save(file, { ...first, offered: true })
  assert.deepEqual(read(file), { ...first, offered: true })
})

test('opt-in, position, size and still mode survive a restart', t => {
  const file = profile(t)
  const choice = { name: 'Fuzz', enabled: true, offered: true, motion: false, size: 128, x: -800, y: 32 }
  save(file, choice)
  assert.deepEqual(read(file), choice)
  save(file, { ...choice, enabled: false })
  assert.deepEqual(read(file), { ...choice, enabled: false })
})

test('malformed preferences cannot enable a pet or force invalid dimensions', t => {
  const file = profile(t)
  const defaults = read(file)
  writeFileSync(file, '{')
  assert.deepEqual(read(file), defaults)
  writeFileSync(file, JSON.stringify({ enabled: 'false', size: 3400, x: [], y: '5' }))
  assert.deepEqual(read(file), defaults)
  writeFileSync(file, JSON.stringify({ enabled: true, name: '../other' }))
  assert.equal(read(file).enabled, false)
  assert.equal(read(file).name, null)
})

test('the picker and the switch menu offer the same three packaged faces', () => {
  const picker = readFileSync(join(__dirname, 'companions', 'picker.html'), 'utf8')
  assert.deepEqual(names, ['Comet', 'Nova', 'Fuzz'])
  assert.deepEqual([...picker.matchAll(/data-name="(\w+)"/g)].map(m => m[1]), names)
  for (const name of names) {
    const svg = readFileSync(join(__dirname, 'companions', name + '.svg'), 'utf8')
    assert.ok(picker.includes('src="' + name + '.svg"'))
    assert.ok(svg.includes('<title>' + name + '</title>'))
  }
})

test('switching companion keeps a custom size, position and still mode after reopening', t => {
  const file = profile(t)
  const prefs = { enabled: true, offered: true, motion: false, size: 72, x: 516, y: 408 }
  save(file, { ...prefs, name: 'Nova' })
  for (const name of ['Comet', 'Fuzz', 'Nova']) {
    save(file, { ...read(file), name })
    assert.deepEqual(read(file), { ...prefs, name })
  }
})

test('dragging across monitors respects the available work area including the dock', () => {
  const second = { x: -1440, y: 25, width: 1440, height: 810 }
  const laptop = { x: 0, y: 30, width: 1280, height: 720 }
  assert.deepEqual(position({ x: -800, y: 32, size: 96 }, second), { x: -800, y: 32 })
  assert.deepEqual(position({ x: -800, y: 32, size: 96 }, laptop), { x: 0, y: 32 })
  assert.deepEqual(position({ x: 2000, y: 1090, size: 128 }, laptop), { x: 1152, y: 622 })
  assert.deepEqual(position({ size: 96 }, laptop), { x: 1162, y: 618 })
})

test('slight hand movement is still a click, a drag back to the origin stays a drag', () => {
  const start = { x: 144, y: 88, cursor: { x: 181, y: 120 } }
  assert.equal(gesture(start, { x: 184, y: 122 }, false), null)
  assert.deepEqual(gesture(start, { x: 196, y: 105 }, false), { x: 159, y: 73 })
  assert.deepEqual(gesture(start, start.cursor, true), { x: 144, y: 88 })
})

// Exercise the actual window/menu callbacks with an isolated Electron test double.
test('both switch controls reuse the floating window and a canceled picker keeps the selection', t => {
  const { EventEmitter } = require('node:events')
  const path = require('node:path')
  const file = profile(t)
  const workArea = { x: 0, y: 0, width: 1280, height: 800 }
  let menu
  const windows = []
  class Window extends EventEmitter {
    constructor(opts) {
      super()
      windows.push(this)
      this.webContents = Object.assign(new EventEmitter(), {
        session: { setPermissionRequestHandler() {}, setPermissionCheckHandler() {} },
        setWindowOpenHandler() {}, ipc: new EventEmitter(), mainFrame: {},
        send: (...message) => { this.message = message },
      })
      this.options = opts
    }
    receive(action) {
      this.webContents.ipc.emit('companion', { senderFrame: this.webContents.mainFrame }, action)
    }
    setBounds(bounds) { this.bounds = bounds }
    loadFile() { this.emit('ready-to-show') }
    close() { this.emit('closed') }
    removeMenu() {}
    showInactive() {}
    show() {}
    setVisibleOnAllWorkspaces() {}
  }
  const electron = {
    BrowserWindow: Window,
    app: { getPath: () => path.dirname(file) },
    screen: { on() {}, getPrimaryDisplay: () => ({ workArea }) },
    Menu: { getApplicationMenu: () => null, buildFromTemplate: items => ({ popup: () => { menu = items } }) },
  }
  const dir = join(__dirname, 'companions')
  const context = {
    module: {}, __dirname: dir, process: { platform: process.platform },
    require: name => name === 'electron' ? electron : name === './state.cjs' ? require('./companions/state.cjs') : require(name),
  }
  require('node:vm').runInNewContext(readFileSync(join(dir, 'index.cjs'), 'utf8'), context)
  const reported = []
  const controller = context.module.exports.createCompanions(() => {}, () => {}, name => reported.push(name))
  assert.equal(controller.activeName(), null)
  controller.startUp({})
  windows[0].receive('Nova')
  const head = windows[1]
  const original = head.bounds
  assert.equal(head.options.alwaysOnTop, true)
  assert.deepEqual(head.message, ['appearance', 'Nova', true])
  head.receive('menu')
  const switches = menu.find(item => item.label === 'Switch companion').submenu
  for (const name of names) {
    switches.find(item => item.label === name).click()
    assert.deepEqual(head.message, ['appearance', name, true])
    assert.equal(controller.activeName(), name)
    assert.equal(reported.at(-1), name)
    assert.equal(read(file).name, name)
    assert.equal(head.bounds, original)
    assert.equal(windows.length, 2)
  }
  controller.items[0].click()
  windows[2].receive('skip')
  assert.equal(read(file).name, 'Fuzz')
  controller.items[0].click()
  windows[3].receive('Comet')
  assert.equal(read(file).name, 'Comet')
  assert.equal(head.bounds, original)
  assert.deepEqual(head.message, ['appearance', 'Comet', true])
  controller.items[1].click({ checked: false })
  assert.equal(controller.activeName(), null)
  assert.equal(reported.at(-1), null)
})

test('badge only reports valid active names to the main production page, including late subscribers', () => {
  function boot(origin, isMainFrame = true) {
    const ipcRenderer = new (require('node:events').EventEmitter)()
    let api
    const contextBridge = { exposeInMainWorld: (key, value) => {
      assert.equal(key, 'workspaceCompanion')
      api = value
    } }
    require('node:vm').runInNewContext(readFileSync(join(__dirname, 'companions', 'badge.cjs'), 'utf8'), {
      process: { isMainFrame }, location: { origin }, require: () => ({ ipcRenderer, contextBridge }),
    })
    return { api, publish: value => ipcRenderer.emit('workspace-companion', {}, value) }
  }
  const { APP_ORIGIN } = require('./navigation.cjs')
  assert.equal(boot('https://example.com').api, undefined)
  assert.equal(boot(APP_ORIGIN, false).api, undefined)
  const { api, publish } = boot(APP_ORIGIN)
  assert.deepEqual(Object.keys(api), ['subscribe'])
  publish('Nova')
  const received = []
  const stop = api.subscribe((...args) => received.push(args))
  publish('Comet')
  publish({ name: 'Fuzz', x: 400 })
  stop()
  publish('Fuzz')
  assert.deepEqual(received, [['Nova'], ['Comet'], [null]])
})

test('each floating companion has motion-gated flair and a persistent gold halo', () => {
  const css = readFileSync(join(__dirname, 'companions/style.css'), 'utf8')
  assert.match(css, /radial-gradient\(ellipse closest-side, #ffd458/)
  for (const name of names) {
    const svg = readFileSync(join(__dirname, 'companions', name + '.svg'), 'utf8')
    assert.match(svg, /prefers-reduced-motion: no-preference/)
    assert.match(svg, /#play:target .flair/)
  }
})
