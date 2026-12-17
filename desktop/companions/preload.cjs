// This isolated preload belongs only to the two packaged companion pages.
const { ipcRenderer } = require('electron')
window.addEventListener('DOMContentLoaded', () => {
  const send = action => ipcRenderer.send('companion', action)
  const head = document.getElementById('head')
  if (!head) {
    const buttons = document.querySelectorAll('button[data-name]')
    for (const button of buttons) button.onclick = () => send(button.dataset.name)
    const skip = document.getElementById('skip')
    skip.onclick = () => send('skip')
    document.addEventListener('keydown', e => { if (e.key === 'Escape') send('skip') })
    ipcRenderer.on('current', (_, name) => {
      for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.name === name))
      if (name) skip.textContent = 'Cancel'
    })
    return
  }
  ipcRenderer.on('appearance', (_, name, motion) => {
    document.title = name + ' · Checkmark Workspace'
    document.body.classList.toggle('moving', motion)
    const image = head.querySelector('img')
    // Only the floating, motion-enabled image opts into SVG flair.
    const source = name + '.svg' + (motion ? '#play' : '')
    if (image.getAttribute('src') !== source) image.src = source
  })
  const pointer = (action, e) => ipcRenderer.send('companion', action, {
    x: Math.round(e.screenX), y: Math.round(e.screenY),
  })
  head.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || e.ctrlKey) return
    head.setPointerCapture(e.pointerId)
    pointer('down', e)
  })
  head.addEventListener('pointermove', e => {
    if (head.hasPointerCapture(e.pointerId)) pointer('move', e)
  })
  head.addEventListener('pointerup', e => {
    if (head.hasPointerCapture(e.pointerId)) pointer('up', e)
  })
  head.addEventListener('lostpointercapture', () => send('cancel'))
  head.addEventListener('contextmenu', e => {
    e.preventDefault()
    send('menu')
  })
  head.addEventListener('click', e => { if (e.detail === 0) send('open') })
})
