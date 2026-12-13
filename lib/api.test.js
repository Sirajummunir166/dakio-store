import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { getStoreBySlug, getStoreByDomain, getPublishedSite } from './api.js'

// These tests verify the contract that callers depend on:
//   200 → { store: {...} }
//   404 → { notFound: true }
//   5xx → { unavailable: true }
//   network failure → { unavailable: true }
//
// The distinction matters because a false 404 (upstream 5xx treated as notFound)
// caused the 2026-07-01 P0 incident where a working store showed a 404 page.

let savedFetch

function mockFetch(statusOrThrow, body) {
  globalThis.fetch = typeof statusOrThrow === 'number'
    ? async () => ({
        ok: statusOrThrow >= 200 && statusOrThrow < 300,
        status: statusOrThrow,
        json: async () => body,
      })
    : async () => { throw statusOrThrow }
}

describe('getStoreBySlug', () => {
  beforeEach(() => { savedFetch = globalThis.fetch })
  afterEach(() => { globalThis.fetch = savedFetch })

  test('200 — returns full store data object', async () => {
    const payload = { store: { id: 'abc', name: 'Test Store', slug: 'test-abc' } }
    mockFetch(200, payload)
    const result = await getStoreBySlug('test-abc')
    assert.deepEqual(result, payload)
  })

  test('404 — returns { notFound: true } (slug does not exist)', async () => {
    mockFetch(404, { error: 'Store not found' })
    const result = await getStoreBySlug('does-not-exist')
    assert.deepEqual(result, { notFound: true })
  })

  test('500 — returns { unavailable: true } (must NOT become a false 404)', async () => {
    mockFetch(500, { error: 'Server error' })
    const result = await getStoreBySlug('real-store-slug')
    assert.deepEqual(result, { unavailable: true })
    assert.ok(!result.notFound, '500 must not be treated as notFound')
  })

  test('503 — returns { unavailable: true }', async () => {
    mockFetch(503, { error: 'Service unavailable' })
    const result = await getStoreBySlug('real-store-slug')
    assert.deepEqual(result, { unavailable: true })
  })

  test('network failure — returns { unavailable: true }', async () => {
    mockFetch(new Error('ECONNREFUSED'))
    const result = await getStoreBySlug('real-store-slug')
    assert.deepEqual(result, { unavailable: true })
    assert.ok(!result.notFound, 'network failure must not be treated as notFound')
  })

  test('200 with previewToken — passes token in query string', async () => {
    let capturedUrl
    globalThis.fetch = async (url) => {
      capturedUrl = url
      return { ok: true, status: 200, json: async () => ({ store: { slug: 'test' } }) }
    }
    await getStoreBySlug('test', { previewToken: 'tok123' })
    assert.ok(capturedUrl.includes('previewToken=tok123'), 'previewToken must be in URL')
  })
})

describe('getStoreByDomain', () => {
  beforeEach(() => { savedFetch = globalThis.fetch })
  afterEach(() => { globalThis.fetch = savedFetch })

  test('200 — returns full store data object', async () => {
    const payload = { store: { id: 'xyz', name: 'Custom Domain Store', slug: 'my-store' } }
    mockFetch(200, payload)
    const result = await getStoreByDomain('mystore.example.com')
    assert.deepEqual(result, payload)
  })

  test('404 — returns { notFound: true }', async () => {
    mockFetch(404, { error: 'Store not found' })
    const result = await getStoreByDomain('unknown.example.com')
    assert.deepEqual(result, { notFound: true })
  })

  test('500 — returns { unavailable: true } (must NOT become a false 404)', async () => {
    mockFetch(500, { error: 'Server error' })
    const result = await getStoreByDomain('mystore.example.com')
    assert.deepEqual(result, { unavailable: true })
    assert.ok(!result.notFound, '500 must not be treated as notFound')
  })

  test('network failure — returns { unavailable: true }', async () => {
    mockFetch(new TypeError('fetch failed'))
    const result = await getStoreByDomain('mystore.example.com')
    assert.deepEqual(result, { unavailable: true })
  })
})

describe('getPublishedSite', () => {
  beforeEach(() => { savedFetch = globalThis.fetch })
  afterEach(() => { globalThis.fetch = savedFetch })

  const launch = { mode: 'building', at: null, msg: '', lang: null, brand: 'Shop', logo: null }

  test('asks for the 200 form of "no website"', async () => {
    let asked
    globalThis.fetch = async (url) => { asked = url; return { ok: true, status: 200, json: async () => ({ site: { pages: [] } }) } }
    await getPublishedSite('shop')
    assert.match(asked, /\/store\/shop\/site\?launch=1$/)
  })

  test('200 with a site — the site', async () => {
    mockFetch(200, { site: { pages: [{ id: 'home' }] }, publishedAt: 'x' })
    const r = await getPublishedSite('shop')
    assert.deepEqual(r.site.pages, [{ id: 'home' }])
  })

  test('200 with site null — the launch page, like the old 404', async () => {
    mockFetch(200, { site: null, launch, legacyUntil: null, canonicalHost: 'shop.dakio.shop' })
    assert.deepEqual(await getPublishedSite('shop'), { notFound: true, launch, legacyUntil: null, canonicalHost: 'shop.dakio.shop' })
  })

  test('404 from an older API — still the launch page', async () => {
    mockFetch(404, { error: 'No published site', launch, legacyUntil: null, canonicalHost: null })
    assert.deepEqual(await getPublishedSite('shop'), { notFound: true, launch, legacyUntil: null, canonicalHost: null })
  })

  test('missing store, 5xx and network failure keep their meaning', async () => {
    mockFetch(404, { error: 'Store not found' })
    assert.deepEqual(await getPublishedSite('shop'), { notFound: true })
    mockFetch(500, { error: 'Server error' })
    assert.deepEqual(await getPublishedSite('shop'), { unavailable: true })
    mockFetch(new Error('ECONNREFUSED'))
    assert.deepEqual(await getPublishedSite('shop'), { unavailable: true })
  })
})
