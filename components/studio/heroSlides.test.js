import test from 'node:test';
import assert from 'node:assert/strict';
import { autoOn, bareBanner, btnsShown, extraSlides, heroSlides, isSlider, slideImgId, slidePropKey, slideProps, slideSecs, stepSlide, textShown } from './heroSlides.js';

const sec = (props, v = 'bleed') => ({ id: 's1', type: 'hero', v, props });

test('a hero with no slides is one slide: the section itself', () => {
  const s = heroSlides(sec({ head: 'Hi' }));
  assert.equal(s.length, 1);
  assert.equal(s[0].imgId, 'st-hero-s1');
  assert.equal(isSlider({ head: 'Hi' }), false);
  assert.equal(isSlider({ slides: [] }), false);
});

test('extra slides: own words, own link, own photo; shared look', () => {
  const p = { head: 'One', cta: 'Buy', to: { t: 'sys', ref: 'shop' }, h: 600, fit: true, ar: 2, badgeOn: true, txtOff: true,
    slides: [{ k: 'a', head: 'Two' }, { k: 'b', head: 'Three', btnOff: true }, null, { head: 'no key' }] };
  const s = heroSlides(sec(p));
  assert.equal(s.length, 3);
  assert.deepEqual(s.map((x) => x.imgId), ['st-hero-s1', 'st-hero-s1-a', 'st-hero-s1-b']);
  assert.equal(s[1].props.head, 'Two');
  assert.equal(s[1].props.cta, undefined, 'a slide does not borrow slide 1 words');
  assert.equal(s[1].props.to, undefined);
  assert.equal(s[1].props.txtOff, undefined, 'nor its hide switches');
  assert.equal(s[1].props.h, 600);
  assert.equal(s[1].props.fit, true);
  assert.equal(s[1].props.ar, 2);
  assert.equal(s[1].props.badgeOn, true);
  assert.equal(s[1].props.slides, undefined);
  assert.equal(s[2].props.btnOff, true);
  assert.equal(slideProps(p, 0), p);
});

test('at most 8 slides', () => {
  const slides = Array.from({ length: 12 }, (_, i) => ({ k: 'k' + i }));
  assert.equal(extraSlides({ slides }).length, 7);
});

test('edit keys: slide 1 writes the section, others a path', () => {
  assert.equal(slidePropKey(0, 'head'), 'head');
  assert.deepEqual(slidePropKey(2, 'head'), ['slides', 1, 'head']);
  assert.equal(slideImgId('x', null), 'st-hero-x');
});

test('auto play and time per slide', () => {
  assert.equal(autoOn({}), true);
  assert.equal(autoOn({ auto: false }), false);
  assert.equal(slideSecs({}), 5);
  assert.equal(slideSecs({ secs: 1 }), 2);
  assert.equal(slideSecs({ secs: 40 }), 15);
  assert.equal(slideSecs({ secs: 7.4 }), 7);
  assert.equal(slideSecs({ secs: 'x' }), 5);
});

test('hide words / buttons only on the full-bleed hero', () => {
  assert.equal(textShown({ txtOff: true }, 'bleed'), false);
  assert.equal(textShown({ txtOff: true }, 'split'), true);
  assert.equal(btnsShown({ btnOff: true }, 'bleed'), false);
  assert.equal(btnsShown({}, 'bleed'), true);
  assert.equal(bareBanner({ txtOff: true, btnOff: true }, 'bleed'), true);
  assert.equal(bareBanner({ txtOff: true }, 'bleed'), false);
  assert.equal(bareBanner({ txtOff: true, btnOff: true }, 'min'), false);
});

test('stepping wraps both ways', () => {
  assert.equal(stepSlide(2, 1, 3), 0);
  assert.equal(stepSlide(0, -1, 3), 2);
  assert.equal(stepSlide(5, 0, 3), 2);
  assert.equal(stepSlide(0, 1, 0), 0);
});
