import { test } from 'node:test';
import assert from 'node:assert/strict';
import { socialHref, socialOf, footerSocials, SOCIAL_SITES, SOCIAL_ICONS } from './socials.js';

test('a link is read as a site by its domain', () => {
  assert.equal(socialOf('https://www.facebook.com/saril.bd').k, 'facebook');
  assert.equal(socialOf('fb.com/saril').name, 'Facebook');
  assert.equal(socialOf('https://m.me/saril').k, 'messenger');
  assert.equal(socialOf('instagram.com/saril').k, 'instagram');
  assert.equal(socialOf('https://wa.me/8801700000000').k, 'whatsapp');
  assert.equal(socialOf('https://youtu.be/abc').k, 'youtube');
  assert.equal(socialOf('https://twitter.com/saril').k, 'x');
  assert.equal(socialOf('https://www.tiktok.com/@saril').name, 'TikTok');
});

test('an unknown site gets its name and first letter', () => {
  const s = socialOf('https://www.daraz.com.bd/shop/saril');
  assert.equal(s.k, null);
  assert.equal(s.name, 'Daraz');
  assert.equal(s.letter, 'D');
  assert.equal(socialOf('https://behance.net/x').name, 'Behance');
});

test('only web links are drawn', () => {
  assert.equal(socialHref('javascript:alert(1)'), null);
  assert.equal(socialHref('mailto:a@b.co'), null);
  assert.equal(socialHref('data:text/html,hi'), null);
  assert.equal(socialHref(''), null);
  assert.equal(socialHref('hello'), null);
  assert.equal(socialHref('facebook.com/x'), 'https://facebook.com/x');
  assert.equal(socialHref('HTTP://x.com/a'), 'http://x.com/a');
});

test('the footer list drops bad links and keeps the order', () => {
  const out = footerSocials({ socials: [{ id: 'a', url: 'instagram.com/s' }, { id: 'b', url: 'javascript:x' }, { id: 'c', url: 'https://facebook.com/s' }] });
  assert.deepEqual(out.map((x) => x.id + ':' + x.k), ['a:instagram', 'c:facebook']);
  assert.deepEqual(footerSocials({}), []);
  assert.deepEqual(footerSocials({ socials: 'x' }), []);
});

test('every known site has an icon', () => {
  for (const s of SOCIAL_SITES) assert.ok(SOCIAL_ICONS[s.k], s.k);
});
