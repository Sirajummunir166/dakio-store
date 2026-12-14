import test from 'node:test'
import assert from 'node:assert/strict'
import { zoomOutLayout } from './cropLayout.js'

const square = { w: 1000, h: 1000 }
const wide = { w: 1600, h: 900 }
const portraitFrame = { w: 400, h: 500 } // 4:5

test('at 100% and above there is no special layout (object-fit + scale draws it)', () => {
  assert.equal(zoomOutLayout({ x: 50, y: 50, z: 1 }, 'cover', square, portraitFrame), null)
  assert.equal(zoomOutLayout({ x: 50, y: 50, z: 2 }, 'cover', square, portraitFrame), null)
  assert.equal(zoomOutLayout(undefined, 'cover', square, portraitFrame), null)
})

test('until the photo and the frame are measured there is no layout', () => {
  assert.equal(zoomOutLayout({ z: 0.5 }, 'cover', null, portraitFrame), null)
  assert.equal(zoomOutLayout({ z: 0.5 }, 'cover', square, null), null)
})

test('under 100% the whole photo shrinks, keeping its own shape', () => {
  // A square photo in a 4:5 frame: at 100% (cover) it is 125% wide, 100% tall.
  const l = zoomOutLayout({ x: 50, y: 50, z: 0.5 }, 'cover', square, portraitFrame)
  assert.deepEqual({ w: +l.w.toFixed(2), h: +l.h.toFixed(2) }, { w: 62.5, h: 50 })
  // its shape on screen: 62.5% of 400 by 50% of 500 = 250 × 250, square
  assert.equal((l.w / 100) * 400, (l.h / 100) * 500)
  // centred
  assert.equal(+l.left.toFixed(2), 18.75)
  assert.equal(+l.top.toFixed(2), 25)
})

test('x/y place the smaller photo from one edge to the other, like object-position', () => {
  const left = zoomOutLayout({ x: 0, y: 0, z: 0.4 }, 'cover', wide, portraitFrame)
  assert.equal(left.left, 0)
  assert.equal(left.top, 0)
  const right = zoomOutLayout({ x: 100, y: 100, z: 0.4 }, 'cover', wide, portraitFrame)
  assert.equal(+(right.left + right.w).toFixed(6), 100)
  assert.equal(+(right.top + right.h).toFixed(6), 100)
})

test('a contain frame starts from the photo fitted inside', () => {
  // A wide photo in a 4:5 frame, contain: 100% wide at 100%, so 50% wide at 50%.
  const l = zoomOutLayout({ x: 50, y: 50, z: 0.5 }, 'contain', wide, portraitFrame)
  assert.equal(l.w, 50)
  assert.equal(+((l.h / 100) * 500).toFixed(3), +(((l.w / 100) * 400) * 9 / 16).toFixed(3))
})
