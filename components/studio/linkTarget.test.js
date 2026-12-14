import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkTargetOf } from './linkTarget.js';

test('main and second buttons map to their links', () => {
  assert.deepEqual(linkTargetOf({ type: 'hero', props: { to: { t: 'page', ref: 'p1' } } }, 'cta'), { kind: 'sec', slide: 0, unset: false });
  assert.deepEqual(linkTargetOf({ type: 'hero', props: {} }, 'cta2'), { kind: 'sec2', slide: 0, unset: true });
  assert.deepEqual(linkTargetOf({ type: 'band', props: {} }, 'btn2'), { kind: 'sec2', slide: 0, unset: true });
  assert.deepEqual(linkTargetOf({ type: 'ann', props: {} }, 'link'), { kind: 'sec', slide: 0, unset: true });
});

test('a hero slide button reads its own link', () => {
  const sec = { type: 'hero', props: { to: null, slides: [{ to: { t: 'col', ref: 'c1' } }, {}] } };
  assert.deepEqual(linkTargetOf(sec, 'slides.0.cta'), { kind: 'sec', slide: 1, unset: false });
  assert.deepEqual(linkTargetOf(sec, 'slides.1.cta'), { kind: 'sec', slide: 2, unset: true });
});

test('a button that follows the main action is never shown as missing', () => {
  assert.equal(linkTargetOf({ type: 'course', props: {} }, 'btn').unset, false);
});

test('other text and other sections have no link', () => {
  assert.equal(linkTargetOf({ type: 'hero', props: {} }, 'head'), null);
  assert.equal(linkTargetOf({ type: 'ann', props: {} }, 'msg'), null);
  assert.equal(linkTargetOf({ type: 'mail', props: {} }, 'btn'), null);
  assert.equal(linkTargetOf({ type: 'band', props: {} }, 'slides.0.btn'), null);
});
