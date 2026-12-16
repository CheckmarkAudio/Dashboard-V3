const fs = require('node:fs')

const names = ['Comet', 'Nova', 'Fuzz']

function read(file) {
  let value
  try { value = JSON.parse(fs.readFileSync(file, 'utf8')) } catch {}
  return {
    name: names.includes(value?.name) ? value.name : null,
    enabled: value?.enabled === true && names.includes(value?.name),
    offered: value?.offered === true || value?.enabled === true,
    motion: value?.motion !== false,
    size: [72, 96, 128].includes(value?.size) ? value.size : 96,
    x: Number.isSafeInteger(value?.x) ? value.x : null,
    y: Number.isSafeInteger(value?.y) ? value.y : null,
  }
}

function save(file, state) {
  try {
    fs.writeFileSync(file + '.tmp', JSON.stringify(state), { mode: 0o600 })
    fs.renameSync(file + '.tmp', file)
  } catch (error) { console.warn('Could not remember companion preferences', error.code) }
}

function position(state, area) {
  const right = area.x + area.width - state.size
  const bottom = area.y + area.height - state.size
  return {
    x: Math.max(area.x, Math.min(right, state.x ?? right - 22)),
    y: Math.max(area.y, Math.min(bottom, state.y ?? bottom - 36)),
  }
}

// Use the original screen coordinates. Window-relative deltas would drift as the head moves.
function gesture(start, cursor, dragging) {
  const dx = cursor.x - start.cursor.x
  const dy = cursor.y - start.cursor.y
  if (!dragging && Math.hypot(dx, dy) < 5) return null
  return { x: start.x + dx, y: start.y + dy }
}

module.exports = { names, read, save, position, gesture }
