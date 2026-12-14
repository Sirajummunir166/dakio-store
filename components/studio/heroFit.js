// "Match image shape" for the full-bleed hero (props.fit), and the photo's
// width ÷ height it follows (props.ar). One helper for the builder canvas, the
// builder Preview and the live site (/[slug], app/domain/[host]): all three
// draw sections/Hero.jsx, and Hero takes every number from here — so a banner
// looks the same on the live site as it did in the builder.
//
// The default rule (fitOn): OFF. Only fit: true turns it on; absent, null or
// false all mean off — for existing and new heroes alike, so a banner made
// before this (and every new one) draws exactly as before: h / hm or the
// default 580 / 460, the photo covering the frame. Templates never set it.
//
// When it is on and the photo's ratio is known, the banner's height follows
// the width it is drawn at (CSS aspect-ratio, so any screen width works):
//   height = width ÷ ratio, and the WHOLE photo shows, never cropped:
//   • in range           → exactly the photo's shape, text on the photo;
//   • taller than the max (desk 1000 / phone 800, heroHeight.js) → capped at
//     the max, the whole photo contained and centred, the side bars filled
//     with a soft blurred copy of the same photo;
//   • shorter than FIT_TEXT_MIN (desk 360 / phone 300) → still the photo's
//     exact shape, the text still ON the photo, drawn smaller: its sizes
//     follow the banner's height (container query units), so it fits a
//     short phone banner the way it fits the computer one. (Before
//     2026-12-15 it moved under the photo; the owner wants the same look on
//     every screen, only smaller.)
// Which of the three is decided by the drawn width alone (a CSS container
// query, heroFitCss), the same way in the builder and on the live site.
// Phone vs computer is the site's `mob` flag: on the live site
// PublicSite/FunnelSite set it from the (max-width: 767px) media query; in the
// builder it is the device toggle, whose phone canvas is 394px wide.
import { clampHeroHeight, heroHeightRange } from './heroHeight.js';

// The ratio range dakio-api studioValidation (HERO_AR) accepts: an 8:1 strip
// to a 1:10 tall photo.
export const HERO_AR = { min: 0.1, max: 10 };

// Below this banner height (px) the text on the photo is drawn smaller.
export const FIT_TEXT_MIN = { desk: 360, mob: 300 };

// The builder canvas widths (dakio-merchant CanvasFrame: phone frame 412 - 2×9
// border; computer up to 1220 - 2×28 padding - 2px border). Used only to turn
// "Match image shape" off at the height the banner showed there.
export const HERO_REF_W = { desk: 1162, mob: 394 };

// A stored ratio → a number in range rounded to 4 decimals, else null.
export function cleanAr(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  if (v < HERO_AR.min || v > HERO_AR.max) return null;
  return Math.round(v * 10000) / 10000;
}

// A photo's natural size → its ratio as stored (4 decimals), or null.
export function ratioOf(w, h) {
  if (!(w > 0) || !(h > 0)) return null;
  return cleanAr(Math.round((w / h) * 10000) / 10000);
}

// Two ratios that draw the same banner (within 0.5%): a photo re-encoded or
// resized by the image host keeps its stored ratio.
export function sameAr(a, b) {
  const x = cleanAr(a);
  const y = cleanAr(b);
  if (x == null || y == null) return x === y;
  return Math.abs(x / y - 1) <= 0.005;
}

export function fitOn(props) {
  return !!props && props.fit === true;
}

// The banner at one width: 'overlay' (text on the photo), 'small' (text on
// the photo, drawn smaller) or 'cap' (capped at the max, photo contained). h = the photo
// area's height in px (rounded). Mirrors the CSS heroFitCss writes.
export function heroFitLayout(ar, width, mob) {
  const r = cleanAr(ar);
  if (r == null || !(width > 0)) return null;
  const range = heroHeightRange(mob);
  const raw = width / r;
  if (raw > range.max) return { mode: 'cap', h: range.max, raw };
  if (raw < textMin(mob)) return { mode: 'small', h: Math.round(raw), raw };
  return { mode: 'overlay', h: Math.round(raw), raw };
}

function textMin(mob) {
  return mob ? FIT_TEXT_MIN.mob : FIT_TEXT_MIN.desk;
}

// The width under which the text on the photo is drawn smaller (px, 2 decimals).
export function smallUnder(ar, mob) {
  const r = cleanAr(ar);
  return r == null ? 0 : Math.round(textMin(mob) * r * 100) / 100;
}

// Turning "Match image shape" off: the manual height that matches what the
// banner showed at this width (clamped to the manual range).
export function manualFromFit(ar, width, mob) {
  const lay = heroFitLayout(ar, width, mob);
  return clampHeroHeight(lay ? lay.h : undefined, mob);
}

// A class-safe key for a section id.
export function fitScope(id) {
  return 'hf-' + String(id || 'x').replace(/[^a-zA-Z0-9_-]/g, '_');
}

// The scoped CSS for one fit-mode hero: under `smallUnder` px wide the banner
// is short, so the text on the photo shrinks with it. Every size is a share of
// the banner's height (1% of it = (1 ÷ ratio) cqw), never above the normal
// size and never below a readable floor; the badge and the trust row step
// aside. o = { padX, headPx (the headline's normal size) }.
export function heroFitCss(scope, ar, mob, o) {
  const w = smallUnder(ar, mob);
  if (!w) return '';
  const r = cleanAr(ar);
  const { padX = 20, headPx = mob ? 36 : 58 } = o || {};
  const u = (n) => Math.round((n / r) * 1000) / 1000 + 'cqw';
  const s = '.' + scope;
  return '@container (width < ' + w + 'px){'
    // !important: beats the text block's inline padding.
    + s + ' .hf-t{padding:clamp(8px,' + u(5) + ',24px) max(' + padX + 'px, calc((100% - 1120px)/2)) clamp(14px,' + u(12) + ',' + (mob ? 36 : 56) + 'px)!important;'
    + '--hf-hs:clamp(15px,' + u(11) + ',' + headPx + 'px);--hf-lh:1.08;--hf-hm:clamp(2px,' + u(2) + ',12px);'
    + '--hf-es:10px;--hf-el:1.4px;--hf-rm:clamp(8px,' + u(5) + ',20px);'
    + '--hf-bp:' + (mob ? '8px 16px' : '10px 20px') + ';--hf-cp:' + (mob ? '7px 14px' : '9px 18px') + ';--hf-bs:12.5px;}'
    + s + ' .hf-x{display:none;}'
    + s + ' .hf-scrim{background:linear-gradient(to top, rgba(12,13,9,0.78), rgba(12,13,9,0.12) 80%)!important;}'
    + '}';
}
