import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hrefKind, linkAttrs, opensNewTab } from './linkKind.js'

test('phone and email links open in place, never in a new tab', () => {
  assert.equal(hrefKind('tel:+8801712345678'), 'tel')
  assert.equal(hrefKind('TEL:01712345678'), 'tel')
  assert.equal(hrefKind('mailto:hello@shop.com'), 'mailto')
  assert.deepEqual(linkAttrs('tel:01712345678'), {})
  assert.deepEqual(linkAttrs('mailto:hello@shop.com'), {})
  assert.equal(opensNewTab('tel:01712345678'), false)
})

test('other sites open in a new tab with noopener noreferrer', () => {
  assert.equal(hrefKind('https://example.com/a'), 'web')
  assert.deepEqual(linkAttrs('https://example.com'), { target: '_blank', rel: 'noopener noreferrer' })
  assert.equal(opensNewTab('http://example.com'), true)
})

test('the store\'s own pages and anchors stay in the same tab', () => {
  for (const h of ['/shop', '/my-store/shop/men', '#sec-1', '', null, undefined]) {
    assert.equal(hrefKind(h), 'site')
    assert.deepEqual(linkAttrs(h), {})
  }
})
