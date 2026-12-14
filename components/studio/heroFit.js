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
//     exact shape, and the text moves BELOW the photo, on the section's
//     background in its normal colours.
// Which of the three is decided by the drawn width alone (a CSS container
// query, heroFitCss), the same way in the builder and on the live site.
// Phone vs computer is the site's `mob` flag: on the live site
// PublicSite/FunnelSite set it from the (max-width: 767px) media query; in the
// builder it is the device toggle, whose phone canvas is 394px wide.
import { clampHeroHeight, heroHeightRange } from './heroHeight.js';

// The ratio range dakio-api studioValidation (HERO_AR) accepts: an 8:1 strip
// to a 1:10 tall photo.
export const HERO_AR = { min: 0.1, max: 10 };

// Below this banner height (px) the text no longer sits on the photo.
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

// The banner at one width: 'overlay' (text on the photo), 'below' (text under
// the photo) or 'cap' (capped at the max, photo contained). h = the photo
// area's height in px (rounded). Mirrors the CSS heroFitCss writes.
export function heroFitLayout(ar, width, mob) {
  const r = cleanAr(ar);
  if (r == null || !(width > 0)) return null;
  const range = heroHeightRange(mob);
  const raw = width / r;
  if (raw > range.max) return { mode: 'cap', h: range.max, raw };
  if (raw < textMin(mob)) return { mode: 'below', h: Math.round(raw), raw };
  return { mode: 'overlay', h: Math.round(raw), raw };
}

function textMin(mob) {
  return mob ? FIT_TEXT_MIN.mob : FIT_TEXT_MIN.desk;
}

// The width under which the text moves below the photo (px, 2 decimals).
export function belowUnder(ar, mob) {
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

// The scoped CSS for one fit-mode hero: below `belowUnder` px wide the text
// block drops under the photo (grid row 2) in the section's own colours, and
// the scrim goes. `cols` = the section's colours (fg, sub, eyebrow, acc, btnBg, btnFg).
export function heroFitCss(scope, ar, mob, cols, padX) {
  const w = belowUnder(ar, mob);
  if (!w) return '';
  const c = cols || {};
  const s = '.' + scope;
  return '@container (width < ' + w + 'px){'
    // !important: these beat the text block's inline (on-the-photo) placement.
    + s + ' .hf-t{grid-area:2/1!important;align-self:start!important;padding:' + (mob ? 26 : 34) + 'px ' + padX + 'px ' + (mob ? 34 : 48) + 'px!important;'
    + '--hf-fg:' + c.fg + ';--hf-eb:' + c.eyebrow + ';--hf-sub:' + c.sub + ';--hf-acc:' + c.acc + ';'
    + '--hf-btn-bg:' + c.btnBg + ';--hf-btn-fg:' + c.btnFg + ';--hf-c2:' + c.sub + ';--hf-c2fg:' + c.fg + ';}'
    + s + ' .hf-scrim{display:none;}'
    + '}';
}
