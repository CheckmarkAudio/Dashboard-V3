import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const publicFile = path => new URL(`../public${path.split('?')[0]}`, import.meta.url)
function png(path) {
  const data = readFileSync(publicFile(path))
  assert.equal(data.subarray(1, 4).toString(), 'PNG', `${path} is a PNG`)
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20), colorType: data[25] }
}
// PNG color types 4 and 6 carry an alpha channel; iOS paints transparent icon pixels black.
const opaque = ({ colorType }) => colorType !== 4 && colorType !== 6

test('apple-touch-icon is 180x180 with no transparency', () => {
  const icon = png('/icons/apple-touch-icon.png')
  assert.deepEqual([icon.width, icon.height], [180, 180]); assert.ok(opaque(icon))
})
test('manifest declares crisp 192, 512 and maskable 512 icons that exist at those sizes', () => {
  const manifest = JSON.parse(readFileSync(publicFile('/manifest.webmanifest'), 'utf8'))
  const find = (size, purpose) => manifest.icons.find(icon => icon.sizes === size && icon.purpose === purpose)
  for (const [size, purpose] of [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]) {
    const declared = find(size, purpose); assert.ok(declared, `manifest has ${size} ${purpose}`)
    const file = png(declared.src); assert.equal(`${file.width}x${file.height}`, size); assert.ok(opaque(file), `${declared.src} is opaque`)
  }
})
test('favicon files exist and index.html links them', () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8')
  assert.ok(readFileSync(publicFile('/favicon.ico')).length > 100)
  assert.deepEqual([png('/icons/favicon-32.png').width, png('/icons/favicon-32.png').height], [32, 32])
  for (const href of ['/favicon.ico', '/icons/favicon-32.png', '/icons/apple-touch-icon.png']) assert.ok(html.includes(href), `index.html links ${href}`)
})
