import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone, isPhoneDigits, bubblesOf, defaultDigits, waHref, telHref, resolveBubbles, stackBottom, contactDigits } from './bubbles.js';

const withContact = (phone) => ({ pages: [{ id: 'home', sections: [{ id: 'c', type: 'contact', props: { phone } }] }] });

test('normalizePhone: Bangladesh numbers become 8801…, international ones keep their code', () => {
  assert.equal(normalizePhone('01712345678'), '8801712345678');
  assert.equal(normalizePhone('017-1234 5678'), '8801712345678');
  assert.equal(normalizePhone('1712345678'), '8801712345678');
  assert.equal(normalizePhone('+880 1712-345678'), '8801712345678');
  assert.equal(normalizePhone('008801712345678'), '8801712345678');
  assert.equal(normalizePhone('8801712345678'), '8801712345678');
  assert.equal(normalizePhone('02-9876543'), '88029876543'); // a Dhaka landline, for Call
  assert.equal(normalizePhone('+44 7911 123456'), '447911123456');
  assert.equal(normalizePhone('+1 (415) 555-2671'), '14155552671');
});

test('normalizePhone: refuses what cannot be a number', () => {
  for (const v of ['', '   ', null, undefined, '12345', '0171234567', '017123456789', '01212345678', '+8801212345678', 'call me', '+0 123 456 789', '1234567890123456']) {
    assert.equal(normalizePhone(v), null, String(v));
  }
});

test('isPhoneDigits matches the API rule', () => {
  assert.equal(isPhoneDigits('8801712345678'), true);
  assert.equal(isPhoneDigits('880171234567'), false);
  assert.equal(isPhoneDigits('01712345678'), false);
  assert.equal(isPhoneDigits(8801712345678), false);
});

test('bubblesOf: safe defaults whatever the doc holds', () => {
  assert.deepEqual(bubblesOf({}), { wa: { on: false, num: '', msg: '' }, call: { on: false, num: '' }, pos: null, show: 'both' });
  assert.deepEqual(bubblesOf({ contactBubbles: [] }).wa.on, false);
  const b = bubblesOf({ contactBubbles: { wa: { on: true, num: 'bad', msg: 'x'.repeat(300) }, call: { on: 'yes', num: '8801712345678' }, pos: 'top', show: 'tablet' } });
  assert.equal(b.wa.on, true);
  assert.equal(b.wa.num, '');
  assert.equal(b.wa.msg.length, 200);
  assert.equal(b.call.on, false);
  assert.equal(b.call.num, '8801712345678');
  assert.equal(b.pos, null);
  assert.equal(b.show, 'both');
});

test('defaultDigits: the Contact section first, then the store (WhatsApp number first for WhatsApp)', () => {
  const store = { phone: '01811111111', whatsappNumber: '01922222222' };
  assert.equal(contactDigits(withContact('01712345678')), '8801712345678');
  assert.equal(defaultDigits(withContact('01712345678'), store, 'wa'), '8801712345678');
  assert.equal(defaultDigits({ pages: [] }, store, 'wa'), '8801922222222');
  assert.equal(defaultDigits({ pages: [] }, store, 'call'), '8801811111111');
  assert.equal(defaultDigits({ pages: [] }, { phone: 'n/a' }, 'call'), null);
  assert.equal(defaultDigits({ pages: [] }, null, 'call'), null);
});

test('waHref / telHref: wa.me with the encoded message, tel with +', () => {
  assert.equal(waHref('8801712345678'), 'https://wa.me/8801712345678');
  assert.equal(waHref('8801712345678', 'Hi, I have a question about {page}', 'Silk saree — Muslin'), 'https://wa.me/8801712345678?text=Hi%2C%20I%20have%20a%20question%20about%20Silk%20saree%20%E2%80%94%20Muslin');
  assert.equal(waHref('8801712345678', 'হ্যালো & ?'), 'https://wa.me/8801712345678?text=' + encodeURIComponent('হ্যালো & ?'));
  assert.equal(waHref('8801712345678', 'About {page}', ''), 'https://wa.me/8801712345678?text=About');
  assert.equal(waHref('01712345678'), null);
  assert.equal(telHref('8801712345678'), 'tel:+8801712345678');
  assert.equal(telHref(''), null);
});

test('resolveBubbles: only the bubbles switched on, with a number', () => {
  const doc = { ...withContact('01712345678'), contactBubbles: { wa: { on: true, msg: 'Hi' }, call: { on: true, num: '8801811111111' } } };
  const r = resolveBubbles({ doc });
  assert.deepEqual(r.items, [{ k: 'wa', href: 'https://wa.me/8801712345678?text=Hi' }, { k: 'call', href: 'tel:+8801811111111' }]);
  assert.equal(r.pos, 'right');
  assert.equal(r.show, 'both');
  assert.equal(r.aboveChat, false);
  // Off, or no number anywhere: nothing.
  assert.equal(resolveBubbles({ doc: { contactBubbles: { wa: { on: false }, call: { on: false } } } }), null);
  assert.equal(resolveBubbles({ doc: { pages: [], contactBubbles: { wa: { on: true } } } }), null);
  // The store's phone fills in when the site has no Contact section.
  assert.deepEqual(resolveBubbles({ doc: { pages: [], contactBubbles: { call: { on: true } } }, store: { phone: '01811111111' } }).items, [{ k: 'call', href: 'tel:+8801811111111' }]);
});

test('resolveBubbles: hidden on checkout, funnels and inside another site', () => {
  const doc = { contactBubbles: { call: { on: true, num: '8801811111111' } } };
  assert.ok(resolveBubbles({ doc }));
  assert.ok(resolveBubbles({ doc, system: { kind: 'cart' } }));
  assert.ok(resolveBubbles({ doc, system: { kind: 'prod' } }));
  assert.equal(resolveBubbles({ doc, system: { kind: 'checkout' } }), null);
  assert.equal(resolveBubbles({ doc, funnel: true }), null);
  assert.equal(resolveBubbles({ doc, embed: true }), null);
});

test('resolveBubbles: the corner follows the Website chat unless the owner picked one; they stack above it on the same side', () => {
  const doc = (pos) => ({ contactBubbles: { call: { on: true, num: '8801811111111' }, ...(pos ? { pos } : {}) } });
  assert.deepEqual([resolveBubbles({ doc: doc(), chat: { on: true, pos: 'left' } })].map((r) => [r.pos, r.aboveChat]), [['left', true]]);
  assert.deepEqual([resolveBubbles({ doc: doc(), chat: { on: true, pos: 'right' } })].map((r) => [r.pos, r.aboveChat]), [['right', true]]);
  assert.deepEqual([resolveBubbles({ doc: doc('left'), chat: { on: true, pos: 'right' } })].map((r) => [r.pos, r.aboveChat]), [['left', false]]);
  assert.deepEqual([resolveBubbles({ doc: doc('right'), chat: { on: false, pos: 'right' } })].map((r) => [r.pos, r.aboveChat]), [['right', false]]);
  assert.deepEqual([resolveBubbles({ doc: doc(), chat: null })].map((r) => [r.pos, r.aboveChat]), [['right', false]]);
});

test('stackBottom: the corner, or 12px above the 56px chat bubble', () => {
  assert.equal(stackBottom(false), 20);
  assert.equal(stackBottom(true), 88);
  assert.equal(stackBottom(false, true), 16);
  assert.equal(stackBottom(true, true), 84);
});
