import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logoSlotFor, LOGO, LOGO_DARK } from './brandLogo.js';

const both = { [LOGO]: 'https://x/light.png', [LOGO_DARK]: 'https://x/dark.png' };

test('a dark background takes the dark logo', () => {
  assert.equal(logoSlotFor(both, '#2B2220'), LOGO_DARK);
});

test('a light background keeps the main logo', () => {
  assert.equal(logoSlotFor(both, '#FBF7F0'), LOGO);
});

test('no dark logo: the main one everywhere', () => {
  assert.equal(logoSlotFor({ [LOGO]: 'https://x/light.png' }, '#111111'), LOGO);
  assert.equal(logoSlotFor(null, '#111111'), LOGO);
});

test('a colour it cannot read counts as light', () => {
  assert.equal(logoSlotFor(both, 'color-mix(in oklab, red 10%, white)'), LOGO);
});
