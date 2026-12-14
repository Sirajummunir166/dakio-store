// The hero as a slider, and the full-bleed hero's "show the words / show the
// buttons" switches. One helper for the builder canvas, the builder Preview and
// the live site, all of which draw sections/Hero.jsx.
// dakio-merchant src/store-studio/heroSlides.js is the builder's copy;
// dakio-api studioValidation checks the same props.
//
// Slides: slide 1 is the section itself (its own props and its photo,
// 'st-hero-<id>'), so every hero made before this draws exactly as before.
// More slides live in props.slides = [{ k, eyebrow, head, sub, cta, to,
// txtOff, btnOff }], each with its own photo 'st-hero-<id>-<k>' (k is a
// stable key, so removing a slide never moves another's photo). Everything
// else (layout, height, "Match image shape", badge, second button, trust row,
// background) belongs to the section and is shared by every slide.
// A hero with at least one extra slide is a slider: it moves on by itself
// every props.secs seconds (2 to 15, default 5) unless props.auto is false.
//
// txtOff / btnOff (full-bleed only, per slide): true hides the words (badge,
// small line, headline, trust row) / the buttons, for a ready-made banner that
// already carries its own text. With both hidden the dark shade goes too, and
// the whole banner becomes the link.

// The props each slide has of its own.
export const SLIDE_KEYS = ['eyebrow', 'head', 'sub', 'cta', 'to', 'txtOff', 'btnOff'];
// Slides in all, the section's own included.
export const SLIDES_MAX = 8;
export const SLIDE_SECS = { min: 2, max: 15, def: 5 };

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

// The extra slides, valid ones only (an object with a key).
export function extraSlides(p) {
  const list = p && Array.isArray(p.slides) ? p.slides : [];
  return list.filter((s) => isObj(s) && typeof s.k === 'string' && s.k).slice(0, SLIDES_MAX - 1);
}

export function slideCount(p) {
  return 1 + extraSlides(p).length;
}

export function isSlider(p) {
  return slideCount(p) > 1;
}

export function slideImgId(secId, k) {
  return k ? 'st-hero-' + secId + '-' + k : 'st-hero-' + secId;
}

// The props slide i draws with: the section's own for slide 0; for the others
// the section's shared props with the slide's own (SLIDE_KEYS) in their place.
export function slideProps(p, i) {
  if (!i) return p;
  const s = extraSlides(p)[i - 1];
  if (!s) return p;
  const out = { ...p };
  for (const k of SLIDE_KEYS) {
    if (s[k] === undefined) delete out[k];
    else out[k] = s[k];
  }
  delete out.slides;
  return out;
}

// Where an edit of slide i's own prop k is written: the section's props for
// slide 0, else a path into props.slides (the builder's writeProps reads both).
export function slidePropKey(i, k) {
  return i ? ['slides', i - 1, k] : k;
}

// Every slide, ready to draw: { i, k, props, imgId }.
export function heroSlides(sec) {
  const p = (sec && sec.props) || {};
  const out = [{ i: 0, k: null, props: p, imgId: slideImgId(sec.id, null) }];
  extraSlides(p).forEach((s, j) => out.push({ i: j + 1, k: s.k, props: slideProps(p, j + 1), imgId: slideImgId(sec.id, s.k) }));
  return out;
}

export function autoOn(p) {
  return !p || p.auto !== false;
}

export function slideSecs(p) {
  const n = Number(p && p.secs);
  if (!Number.isFinite(n)) return SLIDE_SECS.def;
  return Math.min(SLIDE_SECS.max, Math.max(SLIDE_SECS.min, Math.round(n)));
}

// Full-bleed only: are the words / the buttons shown on this slide?
export function textShown(p, v) {
  return !(v === 'bleed' && p && p.txtOff === true);
}
export function btnsShown(p, v) {
  return !(v === 'bleed' && p && p.btnOff === true);
}
// Nothing on the photo: no shade, and the banner itself is the link.
export function bareBanner(p, v) {
  return v === 'bleed' && !textShown(p, v) && !btnsShown(p, v);
}

// The next slide index, wrapping both ways.
export function stepSlide(cur, d, n) {
  if (!(n > 0)) return 0;
  return (((cur + d) % n) + n) % n;
}
