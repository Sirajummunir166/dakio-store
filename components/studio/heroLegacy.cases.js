// The full-bleed hero docs as they exist on live sites today (no `fit`), for
// heroLegacy.test.js: with and without h / hm, with and without a photo (and a
// photo with a crop, and a stored ratio that is ignored while fit is off), on
// a computer and a phone, on the live site (behind PublicSite's image context)
// and in the builder. heroLegacy.fixture.json holds what main (before "Match
// image shape") drew for each; the test draws them with today's code.
export const PHOTO = 'https://res.cloudinary.com/demo/image/upload/v1/hero.jpg';
const sizes = [{}, { h: 720 }, { hm: 380 }, { h: 720, hm: 380 }, { h: 99999, hm: 1 }];
export const CASES = [];
for (const img of [false, true]) {
  for (const extra of [{}, { ar: 3 }, { fit: false, ar: 1.7778 }]) {
    if (!img && extra.ar) continue;
    for (const sz of sizes) {
      for (const mob of [false, true]) {
        for (const mode of ['live', 'edit']) {
          CASES.push({ key: [img ? 'photo' : 'nophoto', JSON.stringify({ ...sz, ...extra }), mob ? 'phone' : 'computer', mode].join(' '), props: { ...sz, ...extra }, img, mob, mode, crop: img && sz.h === 720 ? { x: 30, y: 60, z: 1.3 } : null });
        }
      }
    }
  }
}
for (const v of ['split', 'min']) for (const mob of [false, true]) CASES.push({ key: v + ' ' + (mob ? 'phone' : 'computer'), v, props: { h: 720 }, img: true, mob, mode: 'live' });

// Draw one case with a bundle's Hero / ImgCtx / resolveTheme / React.
export function drawCase(B, c) {
  const { Hero, ImgCtx, resolveTheme, renderToStaticMarkup, createElement } = B;
  const sec = { id: 'h1', type: 'hero', v: c.v || 'bleed', props: { eyebrow: 'New season', head: 'Made for the monsoon', cta: 'Shop now', cta2On: true, cta2: 'Our story', trustOn: true, trust: ['Cash on delivery', 'Free exchange'], badgeOn: true, badge: 'New', bg: 'base', ...c.props } };
  const live = c.mode === 'live';
  const ctx = { ...resolveTheme({ p: 'porcelain', f: 'clean', c: 'soft' }), mob: c.mob, padX: c.mob ? 20 : 48, preview: live, isPublic: live, assets: { ...(c.img ? { 'st-hero-h1': PHOTO } : {}), ...(c.moreAssets || {}) }, theme: {}, cat: { products: [], collections: [], services: [] } };
  const crops = c.crop ? { 'st-hero-h1': c.crop } : {};
  const imgCtx = live
    ? { crops, cropTarget: null, setCropTarget: null, onCrop: null, seo: { compress: true, lazy: true }, lazy: true }
    : { crops, cropTarget: null, setCropTarget: () => {}, onCrop: () => {}, uiLang: 'en' };
  return renderToStaticMarkup(createElement(ImgCtx.Provider, { value: imgCtx }, createElement(Hero, { sec, ctx })));
}
