// The hero as a slider, and the full-bleed hero's "show the words / show the
// buttons" switches. One helper for the builder canvas, the builder Preview and
// the live site, all of which draw sections/Hero.jsx.
// dakio-merchant src/store-studio/heroSlides.js is the builder's copy;
// dakio-api studioValidation checks the same props.
//
// Slides: slide 1 is the section itself (its own props and its photo,
// 'st-hero-<id>'), so every hero made before this draws exactly as before.
// More slides live in props.slides = [{ k, eyebrow, head, sub, cta, to, ar,
// txtOff, btnOff }], each with its own photo 'st-hero-<id>-<k>'. A photo
// belongs to its slide's key, never to a position: removing or moving a slide
// rewrites the props only. The slide in first place keeps its key in props.k;
// key '0' (or none) is the section's own photo 'st-hero-<id>', so when the
// first slide moves down it is stored with k: '0'. ar is each slide's photo
// width ÷ height. Everything else (layout, height, "Fit height to photo",
// badge, second button, trust row, background) belongs to the section and is
// shared by every slide.
// With "Fit height to photo" on, a slider is as tall as its tallest photo
// (fitArOf), the same on every slide, so the page never jumps as it moves on.
// A hero with at least one extra slide is a slider: it moves on by itself
// every props.secs seconds (2 to 15, default 5) unless props.auto is false.
//
// What shows on a slide, part by part (every layout, per slide): props.hide
// lists the parts that slide leaves out (HERO_PARTS), so a banner can drop
// just its button, its headline and button, or everything for a ready-made
// photo that already carries its own text. Older full-bleed slides say the
// same with txtOff / btnOff (true hides the words: badge, small line,
// headline, trust row / both buttons); those still count, and the builder
// rewrites them as hide when the slide is next changed. On a full-bleed
// banner with nothing left on it the dark shade goes too, and the whole
// banner becomes the link.

// The props each slide has of its own.
export const SLIDE_KEYS = ['k', 'eyebrow', 'head', 'sub', 'cta', 'to', 'ar', 'txtOff', 'btnOff', 'hide'];
// The props a new slide copies from the one in view (not its key or its photo's shape).
export const SLIDE_COPY_KEYS = ['eyebrow', 'head', 'sub', 'cta', 'to', 'txtOff', 'btnOff', 'hide'];
// The key of the section's own photo, 'st-hero-<id>'.
export const BASE_K = '0';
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
  return k && k !== BASE_K ? 'st-hero-' + secId + '-' + k : 'st-hero-' + secId;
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
  const k0 = typeof p.k === 'string' && p.k ? p.k : BASE_K;
  const out = [{ i: 0, k: k0, props: p, imgId: slideImgId(sec.id, k0) }];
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

// The parts of a banner, in the order they are drawn. 'sub' (the longer
// line) is not drawn on a full-bleed banner; badge, cta2 (second button) and
// trust only when the section has that block turned on.
export const HERO_PARTS = ['badge', 'eyebrow', 'head', 'sub', 'cta', 'cta2', 'trust'];
export const TEXT_PARTS = ['badge', 'eyebrow', 'head', 'sub', 'trust'];
export const BTN_PARTS = ['cta', 'cta2'];

// The parts this slide leaves out: its hide list, and on a full-bleed banner
// the older txtOff / btnOff switches.
export function hiddenParts(p, v) {
  const out = new Set();
  for (const x of p && Array.isArray(p.hide) ? p.hide : []) if (HERO_PARTS.includes(x)) out.add(x);
  if (v === 'bleed' && p && p.txtOff === true) TEXT_PARTS.forEach((x) => out.add(x));
  if (v === 'bleed' && p && p.btnOff === true) BTN_PARTS.forEach((x) => out.add(x));
  return out;
}

export function partShown(p, v, part) {
  return !hiddenParts(p, v).has(part);
}

// The parts this layout draws for this section: the ones a slide can show or hide.
export function heroParts(p, v) {
  return HERO_PARTS.filter((x) => {
    if (x === 'sub') return v !== 'bleed';
    if (x === 'badge') return !!(p && p.badgeOn);
    if (x === 'cta2') return !!(p && p.cta2On);
    if (x === 'trust') return !!(p && p.trustOn);
    return true;
  });
}

// A set of hidden parts as a slide's hide list (HERO_PARTS order), or
// undefined for none.
export function hideList(set) {
  const out = HERO_PARTS.filter((x) => set && set.has(x));
  return out.length ? out : undefined;
}

// Is any of the words / either button shown on this slide?
export function textShown(p, v) {
  const h = hiddenParts(p, v);
  return heroParts(p, v).some((x) => TEXT_PARTS.includes(x) && !h.has(x));
}
export function btnsShown(p, v) {
  const h = hiddenParts(p, v);
  return heroParts(p, v).some((x) => BTN_PARTS.includes(x) && !h.has(x));
}
// Full-bleed with nothing on the photo: no shade, and the banner itself is the link.
export function bareBanner(p, v) {
  if (v !== 'bleed') return false;
  const h = hiddenParts(p, v);
  return heroParts(p, v).every((x) => h.has(x));
}

// The next slide index, wrapping both ways.
export function stepSlide(cur, d, n) {
  if (!(n > 0)) return 0;
  return (((cur + d) % n) + n) % n;
}

// The slides as plain objects, in order: the first from the section's own
// props (its key BASE_K when it has none), then props.slides.
export function slideList(p) {
  const first = {};
  for (const k of SLIDE_KEYS) if (p && p[k] !== undefined) first[k] = p[k];
  if (!first.k) first.k = BASE_K;
  return [first, ...extraSlides(p).map((x) => ({ ...x }))];
}

// Write a slide list back into a section's props (mutates props): the first
// slide's own props onto the section, the rest into props.slides.
export function writeSlides(props, list) {
  const [first, ...rest] = list;
  for (const k of SLIDE_KEYS) {
    if (first && first[k] !== undefined && !(k === 'k' && first[k] === BASE_K)) props[k] = first[k];
    else delete props[k];
  }
  if (rest.length) props.slides = rest.map((x) => ({ ...x }));
  else delete props.slides;
  return props;
}

// Move the slide at `from` to `to` (both 0-based), as a new list.
export function moveSlide(list, from, to) {
  const out = list.slice();
  if (from < 0 || from >= out.length || to < 0 || to >= out.length || from === to) return out;
  const [x] = out.splice(from, 1);
  out.splice(to, 0, x);
  return out;
}

// "Fit height to photo" on a slider: the shape of its tallest photo (the
// smallest width ÷ height among slides with a photo and a known shape), so
// every slide is the same height. null when none is known yet.
export function fitArOf(slides, assets) {
  let min = null;
  for (const s of slides || []) {
    const r = Number(s && s.props && s.props.ar);
    if (!assets || !assets[s.imgId] || !Number.isFinite(r) || r < 0.1 || r > 10) continue;
    if (min == null || r < min) min = r;
  }
  return min;
}
