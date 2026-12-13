import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appendShoppingLink, linkDetails, webLink } from './links.ts'
import { emptyBoard, validateBoard } from './model.ts'

test('product links use metadata, readable fallbacks and safe image schemes', () => {
  const url = webLink('www.example.com/studio-headphones?color=red')
  assert.equal(url, 'https://www.example.com/studio-headphones?color=red')
  assert.equal(linkDetails(url).name, 'studio headphones')
  assert.equal(linkDetails(url,{ image:'javascript:x' }).image, undefined)
  assert.equal(linkDetails(url,{ title:'Headphones', image:'https://example.com/photo' }).name, 'Headphones')
  for (const invalid of ['file:///thing','javascript:alert(1)','https://user:secret@example.com','item name',42]) assert.equal(webLink(invalid),'')
})

test('saving into a chosen list keeps sibling lists and rejects duplicates or stale destinations', () => {
  const item = { ...linkDetails('https://example.com/photo.png'), done:false, measurementId:null, id:'a' }
  const first = appendShoppingLink(emptyBoard(),'new',item)
  const second = appendShoppingLink(first,'new',item)
  const id = second.tools[1]!.id
  const updated = appendShoppingLink(second,id,{...item,id:'b',url:'https://example.com/b'})
  validateBoard(updated)
  assert.equal(updated.tools[0],first.tools[0])
  assert.notEqual(second.tools[1],updated.tools[1])
  assert.throws(() => appendShoppingLink(second,id,item))
  assert.throws(() => appendShoppingLink(first,id,item))
})
