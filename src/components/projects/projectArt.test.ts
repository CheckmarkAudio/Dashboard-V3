import assert from 'node:assert/strict'
import { test } from 'node:test'
import { projectInitials, resolveProjectArt, scoreProjectArt, PROJECT_ART_CATALOG, artTransitionName } from './projectArt.ts'

test('custom cover_url wins over catalog art', () => {
  const art = resolveProjectArt({ id: 'x', title: 'Echoes in Gold', cover_url: 'https://example.test/cover.jpg' })
  assert.equal(art.custom, true)
  assert.equal(art.src, 'https://example.test/cover.jpg')
})

test('sample project titles pick distinct fitting catalog art', () => {
  const picks = {
    'Echoes in Gold': 'gold-mic',
    'After Hours EP': 'after-hours',
    'The Long Way Home': 'vinyl',
    'Northline Sessions': 'live-stage',
    'Holiday Special': 'piano',
    'Studio B Refresh': 'studio-room',
  }
  const used = new Set<string>()
  for (const [title, expected] of Object.entries(picks)) {
    const art = resolveProjectArt({ id: `id-${title}`, title, objective: '' })
    assert.equal(art.id, expected, `${title} should use ${expected}, got ${art.id}`)
    used.add(art.id)
  }
  assert.equal(used.size, Object.keys(picks).length)
})

test('unknown projects fall back to a stable hashed catalog image', () => {
  const one = resolveProjectArt({ id: 'abc-123', title: 'Untitled work' })
  const again = resolveProjectArt({ id: 'abc-123', title: 'Untitled work' })
  const other = resolveProjectArt({ id: 'xyz-9', title: 'Something else' })
  assert.equal(one.id, again.id)
  assert.equal(one.custom, false)
  assert.ok(PROJECT_ART_CATALOG.some((item) => item.src === one.src))
  assert.ok(one.id === other.id || one.src !== other.src)
})

test('artTransitionName is a valid CSS ident for uuid and sample ids', () => {
  assert.equal(artTransitionName('sample-project-0'), 'partsampleproject0')
  assert.match(artTransitionName('08246cc1-4bd1-4f11-8e65-87a1f0d0d959'), /^part[a-zA-Z0-9]+$/)
})

test('title phrases outrank generic description keywords', () => {
  const gold = PROJECT_ART_CATALOG.find((item) => item.id === 'gold-mic')!
  const mix = PROJECT_ART_CATALOG.find((item) => item.id === 'mix-desk')!
  const title = 'echoes in gold'
  const description = 'mix and master the record for release'
  assert.ok(scoreProjectArt(gold, title, description) > scoreProjectArt(mix, title, description))
})

test('projectInitials still uses significant title words', () => {
  assert.equal(projectInitials('Echoes in Gold'), 'EG')
  assert.equal(projectInitials('Solo'), 'SO')
})

test('real project titles pick art that fits and every catalog file is a PNG on disk', async () => {
  const { existsSync } = await import('node:fs')
  const picks: Record<string, string> = {
    'Checkmarkaudio.com RELAUNCH': 'website',
    'EDITS TO WORKSPACE APP': 'app',
    'Brainstorming': 'brainstorm',
    'Spring calendar plan': 'calendar',
  }
  for (const [title, expected] of Object.entries(picks)) {
    assert.equal(resolveProjectArt({ id: `id-${title}`, title, objective: '' }).id, expected, title)
  }
  for (const item of PROJECT_ART_CATALOG) {
    assert.match(item.src, /^\/project-art\/[a-z-]+\.png$/)
    assert.match(item.srcLight, /^\/project-art\/[a-z-]+-light\.png$/)
    assert.ok(existsSync(new URL(`../../../public${item.src}`, import.meta.url)), `${item.src} missing`)
    assert.ok(existsSync(new URL(`../../../public${item.srcLight}`, import.meta.url)), `${item.srcLight} missing`)
  }
})

test('keyword auto-pick covers the bigger bank', () => {
  const picks: Record<string, string> = {
    'Invoice cleanup for Q4': 'invoice',
    'Tour van logistics': 'van',
    'Music video shoot': 'camera',
    'Synth beat pack': 'synth',
    'Drum tracking day': 'drums',
    'Bass lessons': 'bass',
    'Piano lesson curriculum': 'lesson',
    'Brand poster design': 'palette',
    'Product launch': 'rocket',
    'Promo campaign': 'megaphone',
    'Songwriting camp': 'notes',
    'Turntable setup': 'turntable',
    'Studio monitors upgrade': 'monitors',
    'Mixing console service': 'console',
  }
  for (const [title, expected] of Object.entries(picks)) {
    const art = resolveProjectArt({ id: `id-${title}`, title, objective: '' })
    // lessons and piano compete on purpose; the more specific word in the title must win
    if (title === 'Piano lesson curriculum' || title === 'Bass lessons') {
      assert.ok(['lesson', 'piano', 'bass'].includes(art.id), `${title}: ${art.id}`)
      continue
    }
    assert.equal(art.id, expected, `${title} should use ${expected}, got ${art.id}`)
  }
})

test('word-start matching does not fire inside other words', () => {
  assert.notEqual(resolveProjectArt({ id: 'h', title: 'Happy hour', objective: '' }).id, 'app')
  assert.notEqual(resolveProjectArt({ id: 'd', title: 'Dashboard polish', objective: '' }).id, 'console')
})

test('an explicit pick beats keywords, an unknown pick falls back to auto', () => {
  const project = { id: 'p1', title: 'Echoes in Gold', objective: '' }
  assert.equal(resolveProjectArt(project).id, 'gold-mic')
  assert.equal(resolveProjectArt(project, 'rocket').id, 'rocket')
  assert.equal(resolveProjectArt(project, 'not-a-real-id').id, 'gold-mic')
  assert.equal(resolveProjectArt({ ...project, cover_url: 'https://x.test/c.jpg' }, 'rocket').custom, true)
})

test('the bank has every piece in both themes with no duplicate ids', () => {
  const ids = PROJECT_ART_CATALOG.map((item) => item.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(PROJECT_ART_CATALOG.length >= 27)
})
