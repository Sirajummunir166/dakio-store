// Floating contact bubbles: WhatsApp and call, in a corner of every page of a
// Studio site. Set in the builder (Store settings → Chat & contact buttons) and
// published with the site, so they live in the doc:
//
//   doc.contactBubbles = {
//     wa:   { on: bool, num: '8801712345678' | '', msg: 'Hi, I have a question about {page}' },
//     call: { on: bool, num: '8801712345678' | '' },
//     pos:  'right' | 'left'          (absent: the Website chat's side, else right)
//     show: 'both' | 'mobile' | 'desktop'
//   }
//
// `num` is international digits with no '+'. '' means "the first Contact
// section's number, else the store's" (WhatsApp tries the store's WhatsApp
// number before its phone). `{page}` in `msg` becomes the page's title.
// dakio-api lib/studioValidation.js checks the same shape.
//
// The Website chat bubble is not part of the doc: it is a live setting
// (Add-ons → Website chat) drawn by dakio-api's widget.js, 56px round, 20px
// from the bottom and the side (16px on a phone ≤480px). These bubbles take
// the same size and sit 12px above it when it is on in the same corner.

/** The first Contact section's phone, as digits with the country code (8801…), or null. */
export function contactDigits(doc) {
  for (const pg of (doc && doc.pages) || []) {
    const s = (pg.sections || []).find((x) => x.type === 'contact');
    if (s && s.props && s.props.phone) {
      const d = String(s.props.phone).replace(/\D/g, '');
      if (d) return d.startsWith('0') ? '88' + d : d;
    }
  }
  return null;
}

export const BUBBLE_MSG_MAX = 200;
export const BUBBLE_SIZE = 56;
export const BUBBLE_GAP = 12;
// The chat widget's launcher (dakio-api src/webchat/widget.js): bottom/side offset, desktop and phone.
export const CHAT_OFFSET = { desk: 20, phone: 16 };

/**
 * A phone number as typed → international digits ('8801712345678'), or null
 * when it cannot be one. Bangladesh first: 01XXXXXXXXX (and 1XXXXXXXXX with the
 * 0 dropped) becomes 8801XXXXXXXXX; a landline 0XXXXXXXX gets 88. Written with
 * '+' or '00', any E.164 number (8–15 digits) is kept.
 */
export function normalizePhone(input) {
  if (input == null) return null;
  const raw = String(input).trim();
  if (!raw) return null;
  if (/[a-z]/i.test(raw)) return null;
  const intl = /^(\+|00)/.test(raw);
  let d = raw.replace(/\D/g, '');
  if (intl && raw.startsWith('00')) d = d.slice(2);
  let out = null;
  if (intl) out = d;
  else if (/^01[3-9]\d{8}$/.test(d)) out = '88' + d;
  else if (/^1[3-9]\d{8}$/.test(d)) out = '880' + d;
  else if (/^0\d{8,10}$/.test(d)) out = '88' + d;
  else out = d;
  return isPhoneDigits(out) ? out : null;
}

/** International digits a bubble can use: 8–15 digits, no leading 0; a Bangladesh mobile is exactly 8801[3-9] + 8. */
export function isPhoneDigits(v) {
  return typeof v === 'string' && /^[1-9]\d{7,14}$/.test(v) && (!/^8801/.test(v) || /^8801[3-9]\d{8}$/.test(v));
}

/** The settings, safe whatever the doc holds. */
export function bubblesOf(doc) {
  const b = doc && doc.contactBubbles && typeof doc.contactBubbles === 'object' && !Array.isArray(doc.contactBubbles) ? doc.contactBubbles : {};
  const part = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  const wa = part(b.wa);
  const call = part(b.call);
  const num = (v) => (isPhoneDigits(v) ? v : '');
  return {
    wa: { on: wa.on === true, num: num(wa.num), msg: typeof wa.msg === 'string' ? wa.msg.slice(0, BUBBLE_MSG_MAX) : '' },
    call: { on: call.on === true, num: num(call.num) },
    pos: b.pos === 'left' || b.pos === 'right' ? b.pos : null,
    show: b.show === 'mobile' || b.show === 'desktop' ? b.show : 'both',
  };
}

/**
 * The number a bubble calls when the owner left it blank: the first Contact
 * section's, else the store's (WhatsApp: its WhatsApp number first).
 * `store` is the public store ({ phone, whatsappNumber }).
 */
export function defaultDigits(doc, store, kind = 'call') {
  const fromContact = normalizePhone(contactDigits(doc));
  if (fromContact) return fromContact;
  if (kind === 'wa') { const w = normalizePhone(store && store.whatsappNumber); if (w) return w; }
  return normalizePhone(store && store.phone);
}

/** wa.me link; `{page}` in the message becomes `pageTitle`. */
export function waHref(digits, msg = '', pageTitle = '') {
  if (!isPhoneDigits(digits)) return null;
  const text = String(msg || '').replace(/\{page\}/g, String(pageTitle || '').trim()).replace(/\s+/g, ' ').trim();
  return 'https://wa.me/' + digits + (text ? '?text=' + encodeURIComponent(text) : '');
}

/** tel: link with the country code. */
export function telHref(digits) {
  return isPhoneDigits(digits) ? 'tel:+' + digits : null;
}

/**
 * What the visitor sees, or null for nothing. Hidden inside another site
 * (booking embed), on funnels (their sticky order bar owns the bottom edge)
 * and on checkout (nothing between the shopper and Place order).
 *
 * `chat`: the Website chat's live state on this page — { on, pos } — so the
 * bubbles stack above it in the same corner.
 * Returns { items: [{ k: 'wa'|'call', href }], pos, show, aboveChat }.
 */
export function resolveBubbles({ doc, store = null, chat = null, system = null, embed = false, funnel = false, pageTitle = '' } = {}) {
  if (embed || funnel) return null;
  if (system && system.kind === 'checkout') return null;
  const b = bubblesOf(doc);
  const items = [];
  if (b.wa.on) {
    const href = waHref(b.wa.num || defaultDigits(doc, store, 'wa'), b.wa.msg, pageTitle);
    if (href) items.push({ k: 'wa', href });
  }
  if (b.call.on) {
    const href = telHref(b.call.num || defaultDigits(doc, store, 'call'));
    if (href) items.push({ k: 'call', href });
  }
  if (!items.length) return null;
  const chatOn = !!(chat && chat.on);
  const chatPos = chat && chat.pos === 'left' ? 'left' : 'right';
  const pos = b.pos || (chatOn ? chatPos : 'right');
  return { items, pos, show: b.show, aboveChat: chatOn && chatPos === pos };
}

/** The bottom offset of the stack's lowest bubble, in px: the corner, or just above the chat bubble. */
export function stackBottom(aboveChat, phone = false) {
  const base = phone ? CHAT_OFFSET.phone : CHAT_OFFSET.desk;
  return aboveChat ? base + BUBBLE_SIZE + BUBBLE_GAP : base;
}

const WORDS = {
  en: { wa: 'WhatsApp', call: 'Call us', chat: 'Chat', waAria: 'Chat with us on WhatsApp', callAria: 'Call us' },
  bn: { wa: 'হোয়াটসঅ্যাপ', call: 'কল করুন', chat: 'চ্যাট', waAria: 'হোয়াটসঅ্যাপে আমাদের মেসেজ দিন', callAria: 'আমাদের কল করুন' },
};
export const bubbleWords = (lang) => WORDS[lang === 'bn' ? 'bn' : 'en'];
