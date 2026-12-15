import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_K, autoOn, bareBanner, btnsShown, extraSlides, fitArOf, heroParts, heroSlides, hiddenParts, hideList, isSlider, moveSlide, partShown, slideImgId, slideList, slidePropKey, slideProps, slideSecs, stepSlide, textShown, writeSlides } from './heroSlides.js';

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
  assert.equal(s[1].props.ar, undefined, 'each slide has its own photo shape');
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
  assert.equal(slideImgId('x', BASE_K), 'st-hero-x');
  assert.equal(slideImgId('x', 'a'), 'st-hero-x-a');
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

test('any part can be left out, on every layout', () => {
  // Just the button.
  assert.equal(partShown({ hide: ['cta'] }, 'split', 'cta'), false);
  assert.equal(partShown({ hide: ['cta'] }, 'split', 'head'), true);
  // Headline and button, on the minimal layout too.
  const hb = { hide: ['head', 'cta'] };
  assert.equal(partShown(hb, 'min', 'head'), false);
  assert.equal(partShown(hb, 'min', 'eyebrow'), true);
  assert.equal(textShown(hb, 'min'), true, 'the small line still shows');
  assert.equal(btnsShown(hb, 'min'), false, 'no second button on this section');
  // Unknown names are ignored.
  assert.deepEqual([...hiddenParts({ hide: ['head', 'nope', 7] }, 'bleed')], ['head']);
  // The older full-bleed switches still count, and only there.
  assert.deepEqual([...hiddenParts({ txtOff: true }, 'bleed')].sort(), ['badge', 'eyebrow', 'head', 'sub', 'trust']);
  assert.equal(hiddenParts({ txtOff: true }, 'split').size, 0);
});

test('the parts a layout draws, and a bare banner', () => {
  assert.deepEqual(heroParts({}, 'split'), ['eyebrow', 'head', 'sub', 'cta']);
  assert.deepEqual(heroParts({}, 'bleed'), ['eyebrow', 'head', 'cta'], 'no longer line on full-bleed');
  assert.deepEqual(heroParts({ badgeOn: true, cta2On: true, trustOn: true }, 'bleed'), ['badge', 'eyebrow', 'head', 'cta', 'cta2', 'trust']);
  // Every drawn part hidden: a bare banner, whichever way it was said.
  assert.equal(bareBanner({ hide: ['eyebrow', 'head', 'cta'] }, 'bleed'), true);
  assert.equal(bareBanner({ hide: ['eyebrow', 'head', 'cta'], cta2On: true }, 'bleed'), false, 'the second button still shows');
  assert.equal(bareBanner({ hide: ['eyebrow', 'head'], btnOff: true }, 'bleed'), true);
  assert.equal(bareBanner({ hide: ['eyebrow', 'head', 'sub', 'cta'] }, 'split'), false, 'only full-bleed is bare');
  // hideList: drawing order, nothing for none.
  assert.deepEqual(hideList(new Set(['cta', 'head'])), ['head', 'cta']);
  assert.equal(hideList(new Set()), undefined);
});

test('a slide keeps its own hide list', () => {
  const p = { head: 'One', hide: ['cta'], slides: [{ k: 'a', head: 'Two' }, { k: 'b', head: 'Three', hide: ['head'] }] };
  const s = heroSlides(sec(p));
  assert.deepEqual(s[0].props.hide, ['cta']);
  assert.equal(s[1].props.hide, undefined, 'slide 2 shows everything');
  assert.deepEqual(s[2].props.hide, ['head']);
  const moved = writeSlides({ ...p }, moveSlide(slideList(p), 2, 0));
  assert.deepEqual(moved.hide, ['head'], 'the list moves with its slide');
  assert.deepEqual(moved.slides[0].hide, ['cta']);
});

test('stepping wraps both ways', () => {
  assert.equal(stepSlide(2, 1, 3), 0);
  assert.equal(stepSlide(0, -1, 3), 2);
  assert.equal(stepSlide(5, 0, 3), 2);
  assert.equal(stepSlide(0, 1, 0), 0);
});

test('photos follow their slide: remove slide 1, move slides', () => {
  const p = { head: 'One', ar: 2, cta: 'Buy', h: 600, fit: true, badgeOn: true, slides: [{ k: 'a', head: 'Two', ar: 1.5 }, { k: 'b', head: 'Three', txtOff: true }] };
  const list = slideList(p);
  assert.deepEqual(list.map((x) => x.k), [BASE_K, 'a', 'b']);
  assert.equal(list[0].h, undefined, 'shared props stay on the section');

  // Remove slide 1: slide 2 takes first place with its own photo key.
  const q = { ...p };
  writeSlides(q, list.slice(1));
  assert.equal(q.k, 'a');
  assert.equal(q.head, 'Two');
  assert.equal(q.ar, 1.5);
  assert.equal(q.cta, undefined, 'slide 1 words go with it');
  assert.equal(q.h, 600);
  assert.equal(q.fit, true);
  assert.equal(q.badgeOn, true);
  assert.deepEqual(q.slides, [{ k: 'b', head: 'Three', txtOff: true }]);
  const s = heroSlides({ id: 'h', props: q });
  assert.deepEqual(s.map((x) => x.imgId), ['st-hero-h-a', 'st-hero-h-b']);

  // Move slide 3 to the front: the old first keeps its photo under key 0.
  const r = { ...p };
  writeSlides(r, moveSlide(list, 2, 0));
  assert.equal(r.k, 'b');
  assert.equal(r.txtOff, true);
  assert.deepEqual(r.slides.map((x) => x.k), [BASE_K, 'a']);
  assert.deepEqual(heroSlides({ id: 'h', props: r }).map((x) => x.imgId), ['st-hero-h-b', 'st-hero-h', 'st-hero-h-a']);
  // And back: no key left on the section.
  writeSlides(r, moveSlide(slideList(r), 1, 0));
  assert.equal(r.k, undefined);
  assert.equal(r.head, 'One');

  // One slide left: no slides list.
  const one = { ...p };
  writeSlides(one, [list[1]]);
  assert.equal(one.slides, undefined);
  assert.equal(isSlider(one), false);
  assert.deepEqual(moveSlide(list, 0, 9).map((x) => x.k), [BASE_K, 'a', 'b']);
});

test('fitted slider: the tallest photo sets the shape', () => {
  const slides = heroSlides({ id: 'h', props: { ar: 2.4, slides: [{ k: 'a', ar: 1.2 }, { k: 'b', ar: 0.5 }, { k: 'c', ar: 3 }] } });
  assert.equal(fitArOf(slides, { 'st-hero-h': 1, 'st-hero-h-a': 1, 'st-hero-h-c': 1 }), 1.2, 'a slide with no photo does not count');
  assert.equal(fitArOf(slides, {}), null);
  assert.equal(fitArOf(slides, { 'st-hero-h-b': 1 }), 0.5);
});
