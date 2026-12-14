// Collection grid tiles (colsGrid.js): as many as picked, deleted ones
// skipped, the category's own photo when the site has none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { colsIds, colsPerRow, colTileAssets, deadPicks, livePicks } from './colsGrid.js';

const cat = { collections: [{ id: 'a', n: 'A' }, { id: 'b', n: 'B', img: 'https://x.test/b.jpg' }, { id: 'c', n: 'C' }, { id: 'd', n: 'D' }, { id: 'e', n: 'E' }] };

test('the layout sets tiles per row', () => {
  assert.equal(colsPerRow('3up'), 3);
  assert.equal(colsPerRow('4up'), 4);
  assert.equal(colsPerRow('2big'), 2);
  assert.equal(colsPerRow(undefined), 3);
});

test('every picked collection shows, in order, past the row size', () => {
  assert.deepEqual(colsIds({ picks: ['e', 'a', 'c', 'b', 'd'] }, '3up', cat), ['e', 'a', 'c', 'b', 'd']);
  assert.deepEqual(colsIds({ picks: ['b'] }, '4up', cat), ['b']);
});

test('none picked: the first row of the catalog', () => {
  assert.deepEqual(colsIds({ picks: null }, '3up', cat), ['a', 'b', 'c']);
  assert.deepEqual(colsIds({}, '4up', cat), ['a', 'b', 'c', 'd']);
  assert.deepEqual(colsIds({ picks: [] }, '2big', cat), ['a', 'b']);
  assert.deepEqual(colsIds({}, '3up', { collections: [] }), []);
});

test('a deleted collection is skipped, and the picker can see it', () => {
  // The live store's case: a deleted category stuck first in the picks.
  const p = { picks: ['gone', 'b', 'e'] };
  assert.deepEqual(colsIds(p, '3up', cat), ['b', 'e']);
  assert.deepEqual(livePicks(p, cat), ['b', 'e']);
  assert.deepEqual(deadPicks(p, cat), ['gone']);
  // Only deleted ones left: the catalog's first row, not an empty grid.
  assert.deepEqual(colsIds({ picks: ['gone'] }, '3up', cat), ['a', 'b', 'c']);
});

test("a tile uses the category's photo when the site has none", () => {
  const b = cat.collections[1];
  assert.deepEqual(colTileAssets({}, 'b', b), { 'st-col-b': 'https://x.test/b.jpg' });
  const own = { 'st-col-b': 'https://x.test/site.jpg' };
  assert.equal(colTileAssets(own, 'b', b), own, "the site's own photo wins");
  const none = { x: 1 };
  assert.equal(colTileAssets(none, 'a', cat.collections[0]), none);
  assert.deepEqual(colTileAssets(undefined, 'a', null), {});
});
