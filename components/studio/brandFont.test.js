import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brandFontHref, wordmarkLook, wordmarkCss, BRAND_FONTS } from './brandFont.js';

const F = { h: "'Hanken Grotesk',sans-serif", hw: 700, ls: '-0.03em' };

test('no wordmark font: the name is drawn as before, in the pairing\'s heading font', () => {
  assert.deepEqual(wordmarkLook({}, F, 700), { family: F.h, weight: 700, ls: F.ls, transform: 'none' });
  assert.equal(brandFontHref({}), null);
  assert.equal(brandFontHref({ brandFont: 'comic' }), null);
});

test('the kit\'s wordmark: its font, weight and case; Bangla is never tracked', () => {
  assert.deepEqual(wordmarkLook({ brandFont: 'poppins', brandWeight: 'regular', brandCase: 'upper' }, F, 700), { family: "'Poppins',sans-serif", weight: 400, ls: '0.06em', transform: 'uppercase' });
  assert.equal(wordmarkLook({ brandFont: 'tiro-bn', brandWeight: 'bold' }, F, 700).weight, 400, 'a font with one weight is not made fake bold');
  assert.equal(wordmarkLook({ brandFont: 'hind-siliguri', brandCase: 'upper' }, F, 700).ls, '0em');
  assert.match(wordmarkCss({ brandFont: 'playfair' }, F, 700), /^font-family:'Playfair Display',serif; font-weight:700; letter-spacing:-0.01em;$/);
  assert.equal(brandFontHref({ brandFont: 'baloo-da' }), 'https://fonts.googleapis.com/css2?family=Baloo+Da+2:wght@400;700&display=swap');
});

test('every font the kit offers can be drawn (the same 14 as dakio-api lib/brandKit/kit.js FONTS)', () => {
  assert.deepEqual(Object.keys(BRAND_FONTS).sort(), ['anek-bn', 'archivo', 'baloo-da', 'cormorant', 'hanken', 'hind-siliguri', 'instrument-serif', 'inter', 'karla', 'noto-sans-bn', 'noto-serif-bn', 'playfair', 'poppins', 'tiro-bn']);
});
