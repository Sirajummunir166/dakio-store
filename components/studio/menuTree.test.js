import { test } from 'node:test'
import assert from 'node:assert/strict'
import { colForLink, colChildren, colDescIds, productsInCol, menuChildren, headerMenuTree } from './menuTree.js'
import { colCount, pickFeat } from './catalog.js'
import { toStudioCatalog, collectionPage } from './publicCatalog.js'

// Men → (Shirts → Linen shirts), Pants; Women (no children); Sale (flat)
const COLS = [
  { id: 'men', n: 'Men', slug: 'men', pid: null },
  { id: 'shirts', n: 'Shirts', slug: 'shirts', pid: 'men' },
  { id: 'pants', n: 'Pants', slug: 'pants', pid: 'men' },
  { id: 'linen', n: 'Linen shirts', slug: 'linen-shirts', pid: 'shirts' },
  { id: 'women', n: 'Women', slug: 'women', pid: null },
  { id: 'sale', n: 'Sale', slug: 'sale' },
]
const PRODS = [
  { id: 'p1', n: 'Oxford shirt', col: 'shirts', rank: 1, arch: false },
  { id: 'p2', n: 'Chino', col: 'pants', rank: 2, arch: false },
  { id: 'p3', n: 'Linen shirt', col: 'linen', rank: 3, arch: false },
  { id: 'p4', n: 'Kurti', col: 'women', rank: 4, arch: false },
  { id: 'p5', n: 'Old pants', col: 'pants', rank: 5, arch: true },
  { id: 'p6', n: 'No category', col: null, rank: 6, arch: false },
]

test('colForLink finds a category by id, or by name for old docs', () => {
  assert.equal(colForLink(COLS, { t: 'col', ref: 'men' }).id, 'men')
  assert.equal(colForLink(COLS, { t: 'col', ref: 'Women' }).id, 'women')
  assert.equal(colForLink(COLS, { t: 'col', ref: 'gone' }), null)
  assert.equal(colForLink(COLS, { t: 'page', ref: 'men' }), null)
  assert.equal(colForLink(null, { t: 'col', ref: 'men' }), null)
})

test('colChildren lists direct children only (no grandchildren)', () => {
  assert.deepEqual(colChildren(COLS, 'men').map((c) => c.id), ['shirts', 'pants'])
  assert.deepEqual(colChildren(COLS, 'shirts').map((c) => c.id), ['linen'])
  assert.deepEqual(colChildren(COLS, 'women'), [])
  assert.deepEqual(colChildren(COLS, null), [])
})

test('colDescIds covers every level and survives a cycle', () => {
  assert.deepEqual([...colDescIds(COLS, 'men')].sort(), ['linen', 'men', 'pants', 'shirts'])
  assert.deepEqual([...colDescIds(COLS, 'sale')], ['sale'])
  const loop = [{ id: 'a', pid: 'b' }, { id: 'b', pid: 'a' }]
  assert.deepEqual([...colDescIds(loop, 'a')].sort(), ['a', 'b'])
  // A flat catalog from before pid existed: just the category itself.
  assert.deepEqual([...colDescIds([{ id: 'x' }, { id: 'y' }], 'x')], ['x'])
})

test('menuChildren: automatic for category links, off with sub:false', () => {
  const item = { id: 'm1', label: 'Men', link: { t: 'col', ref: 'men' } }
  assert.deepEqual(menuChildren(item, COLS).map((c) => c.n), ['Shirts', 'Pants'])
  assert.deepEqual(menuChildren({ ...item, sub: false }, COLS), [])
  assert.deepEqual(menuChildren({ ...item, sub: true }, COLS).length, 2)
  assert.deepEqual(menuChildren({ id: 'm2', label: 'W', link: { t: 'col', ref: 'women' } }, COLS), [])
  assert.deepEqual(menuChildren({ id: 'm3', label: 'Shop', link: { t: 'sys', ref: 'shop' } }, COLS), [])
  assert.deepEqual(menuChildren({ id: 'm4', label: 'Gone', link: { t: 'col', ref: 'deleted' } }, COLS), [])
  assert.deepEqual(menuChildren(null, COLS), [])
})

test('menuChildren picks up a new subcategory without editing the menu', () => {
  const item = { id: 'm1', label: 'Women', link: { t: 'col', ref: 'women' } }
  assert.equal(menuChildren(item, COLS).length, 0)
  const more = [...COLS, { id: 'sarees', n: 'Sarees', slug: 'sarees', pid: 'women' }]
  assert.deepEqual(menuChildren(item, more).map((c) => c.id), ['sarees'])
})

test('headerMenuTree keeps every item and attaches children', () => {
  const tree = headerMenuTree([
    { id: 'a', label: 'Home', link: { t: 'page', ref: 'home' } },
    { id: 'b', label: 'Men', link: { t: 'col', ref: 'men' } },
  ], COLS)
  assert.equal(tree.length, 2)
  assert.deepEqual(tree[0].children, [])
  assert.deepEqual(tree[1].children.map((c) => c.id), ['shirts', 'pants'])
  assert.equal(tree[1].label, 'Men')
  assert.deepEqual(headerMenuTree(undefined, COLS), [])
})

test('productsInCol: a parent lists its subcategories\' products, a child only its own', () => {
  assert.deepEqual(productsInCol(PRODS, COLS, 'men').map((p) => p.id), ['p1', 'p2', 'p3', 'p5'])
  assert.deepEqual(productsInCol(PRODS, COLS, 'shirts').map((p) => p.id), ['p1', 'p3'])
  assert.deepEqual(productsInCol(PRODS, COLS, 'pants').map((p) => p.id), ['p2', 'p5'])
  assert.deepEqual(productsInCol(PRODS, COLS, 'linen').map((p) => p.id), ['p3'])
  assert.deepEqual(productsInCol(PRODS, COLS, 'sale'), [])
})

test('colCount counts live products of the category and everything below it', () => {
  const cat = { products: PRODS, collections: COLS }
  assert.equal(colCount(cat, 'men'), 3) // p5 is archived
  assert.equal(colCount(cat, 'shirts'), 2)
  assert.equal(colCount(cat, 'women'), 1)
  assert.equal(colCount({ products: PRODS, collections: [] }, 'shirts'), 1) // flat catalog: own products only
})

test('a featured-products section bound to a parent category shows its subcategories\' products', () => {
  const cat = { products: PRODS, collections: COLS }
  const sec = { props: { src: 'rule', rule: 'col', col: 'men', count: 8 } }
  assert.deepEqual(pickFeat(sec, cat).map((p) => p.id), ['p1', 'p2', 'p3'])
  assert.deepEqual(pickFeat({ props: { ...sec.props, col: 'pants' } }, cat).map((p) => p.id), ['p2'])
})

test('toStudioCatalog carries the parent id as pid (null for top categories)', () => {
  const cat = toStudioCatalog([], [
    { id: 'men', name: 'Men', slug: 'men', parentId: null, tenantId: 't' },
    { id: 'shirts', name: 'Shirts', slug: 'shirts', parentId: 'men', tenantId: 't', image: 'https://x.test/s.jpg' },
    { id: 'old', name: 'Old API', slug: 'old' },
  ])
  assert.deepEqual(cat.collections, [
    { id: 'men', n: 'Men', slug: 'men', pid: null, img: null },
    { id: 'shirts', n: 'Shirts', slug: 'shirts', pid: 'men', img: 'https://x.test/s.jpg' },
    { id: 'old', n: 'Old API', slug: 'old', pid: null, img: null },
  ])
})

test('collectionPage counts a parent\'s subcategory products in its SEO line', () => {
  const pg = collectionPage(COLS[0], { products: PRODS, collections: COLS })
  assert.match(pg.seo.desc, /4 pieces/)
  const leaf = collectionPage(COLS[3], { products: PRODS, collections: COLS })
  assert.match(leaf.seo.desc, /1 piece,/)
})
