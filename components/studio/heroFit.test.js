// "Match image shape" for the full-bleed hero: the default rule, the ratio
// helpers, the three layouts (overlay / smaller text on the photo / capped) and the Hero
// section drawing the SAME banner in the builder and on the live site. The
// section is JSX, so it is bundled with esbuild (it ships with Next); without
// it the render part is skipped rather than failed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  HERO_AR, FIT_TEXT_MIN, HERO_REF_W, cleanAr, ratioOf, sameAr, fitOn,
  heroFitLayout, smallUnder, manualFromFit, fitScope, heroFitCss,
} from './heroFit.js';

const here = dirname(fileURLToPath(import.meta.url));
let esbuild = null;
try { esbuild = await import('esbuild'); } catch { /* skipped below */ }

test('fit is OFF by default: only fit: true turns it on', () => {
  assert.equal(fitOn({}), false);
  assert.equal(fitOn(undefined), false);
  assert.equal(fitOn(null), false);
  assert.equal(fitOn({ fit: null }), false);
  assert.equal(fitOn({ fit: false }), false);
  assert.equal(fitOn({ fit: 'yes' }), false);
  assert.equal(fitOn({ ar: 3 }), false); // a stored ratio alone changes nothing
  assert.equal(fitOn({ h: 700 }), false);
  assert.equal(fitOn({ fit: true }), true);
  assert.equal(fitOn({ fit: true, h: 700, hm: 300 }), true);
});

test('ratios: rounded to 4 decimals, 0.1–10, anything else is missing', () => {
  assert.deepEqual(HERO_AR, { min: 0.1, max: 10 });
  assert.equal(ratioOf(1920, 1080), 1.7778);
  assert.equal(ratioOf(1200, 1500), 0.8);
  assert.equal(ratioOf(2400, 300), 8);
  assert.equal(ratioOf(0, 100), null);
  assert.equal(ratioOf(100, 0), null);
  assert.equal(ratioOf(5000, 100), null); // 50:1 is out of range
  assert.equal(cleanAr(2.123456), 2.1235);
  for (const bad of [undefined, null, '1.5', NaN, Infinity, 0, 0.05, 11, true, {}]) assert.equal(cleanAr(bad), null, String(bad));
  assert.equal(sameAr(3, 3.01), true); // within 0.5%: a resized copy keeps its ratio
  assert.equal(sameAr(3, 3.1), false);
  assert.equal(sameAr(undefined, 3), false);
  assert.equal(sameAr(null, undefined), true);
});

test('in range: the exact photo shape, text on the photo', () => {
  assert.equal(heroFitLayout(16 / 9, 1440, false).mode, 'overlay');
  assert.equal(heroFitLayout(16 / 9, 1440, false).h, 810);
  assert.equal(heroFitLayout(3, 1200, false).mode, 'overlay'); // 400px
  assert.equal(heroFitLayout(1, 390, true).mode, 'overlay'); // 390px on a phone
});

test('too short: the photo keeps its shape and the text stays on it, smaller', () => {
  // 3:1 on a 390px phone → 130px: small (threshold 300 on phones)
  assert.deepEqual(heroFitLayout(3, 390, true), { mode: 'small', h: 130, raw: 130 });
  // 16:9 on a phone → 219px
  assert.equal(heroFitLayout(16 / 9, 390, true).h, 219);
  assert.equal(heroFitLayout(16 / 9, 390, true).mode, 'small');
  // 8:1 on a computer: a thin strip, still the whole photo
  assert.deepEqual(heroFitLayout(8, 1440, false), { mode: 'small', h: 180, raw: 180 });
  // The width the switch happens at: threshold × ratio
  assert.equal(FIT_TEXT_MIN.desk, 360);
  assert.equal(FIT_TEXT_MIN.mob, 300);
  assert.equal(smallUnder(3, false), 1080);
  assert.equal(smallUnder(3, true), 900);
  assert.equal(heroFitLayout(3, 1079, false).mode, 'small');
  assert.equal(heroFitLayout(3, 1080, false).mode, 'overlay');
  assert.equal(smallUnder(undefined, true), 0);
});

test('too tall: capped at the device max (the photo is contained)', () => {
  // portrait 4:5 at 1440 → 1800px → 1000 on a computer
  assert.deepEqual(heroFitLayout(0.8, 1440, false), { mode: 'cap', h: 1000, raw: 1800 });
  // on a phone: 390 / 0.8 = 487.5 → in range
  assert.equal(heroFitLayout(0.8, 390, true).mode, 'overlay');
  assert.equal(heroFitLayout(0.4, 390, true).h, 800); // 975 → 800
  assert.equal(heroFitLayout(0.4, 390, true).mode, 'cap');
});

test('a missing ratio draws nothing special (the manual / default height applies)', () => {
  assert.equal(heroFitLayout(undefined, 1440, false), null);
  assert.equal(heroFitLayout(3, 0, false), null);
  assert.equal(heroFitCss('hf-x', null, false, {}, 48), '');
  assert.equal(manualFromFit(null, 1162, false), 580);
  assert.equal(manualFromFit(null, 394, true), 460);
});

test('turning fit off starts the manual height from what the banner showed', () => {
  assert.deepEqual(HERO_REF_W, { desk: 1162, mob: 394 });
  assert.equal(manualFromFit(16 / 9, 1162, false), 654);
  assert.equal(manualFromFit(3, 394, true), 260); // 131 → the manual minimum
  assert.equal(manualFromFit(0.8, 1162, false), 1000);
});

test('the scoped CSS draws the text smaller on a short banner, still on the photo', () => {
  assert.equal(fitScope('s1'), 'hf-s1');
  assert.equal(fitScope('a b"c'), 'hf-a_b_c');
  const css = heroFitCss('hf-s1', 2, true, { padX: 20, headPx: 36 });
  assert.match(css, /^@container \(width < 600px\)\{/);
  // Sizes are shares of the banner's height: 1% of it = (1 ÷ 2) cqw.
  assert.match(css, /\.hf-s1 \.hf-t\{padding:clamp\(8px,2\.5cqw,24px\) max\(20px, calc\(\(100% - 1120px\)\/2\)\) clamp\(14px,6cqw,36px\)!important;/);
  assert.match(css, /--hf-hs:clamp\(15px,5\.5cqw,36px\);/);
  assert.match(css, /\.hf-s1 \.hf-x\{display:none;\}/);
  assert.doesNotMatch(css, /grid-area|display:none;\}\.hf-s1 \.hf-scrim\{display:none/);
  assert.doesNotMatch(css, /\.hf-scrim\{display:none/);
});

test('Hero (bleed): fit draws the same banner in the builder and on the live site', { skip: esbuild ? false : 'esbuild is not installed' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dakio-herofit-'));
  const entry = join(dir, 'entry.jsx');
  const out = join(dir, 'bundle.mjs');
  writeFileSync(entry, [
    `export { default as Hero } from ${JSON.stringify(join(here, 'sections', 'Hero.jsx'))};`,
    `export { resolveTheme } from ${JSON.stringify(join(here, 'theme.js'))};`,
    `export { renderToStaticMarkup } from 'react-dom/server';`,
    `export { createElement } from 'react';`,
  ].join('\n'));
  try {
    await esbuild.build({
      entryPoints: [entry], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent',
      jsx: 'automatic', loader: { '.js': 'jsx' }, nodePaths: [join(here, '..', '..', 'node_modules')],
      banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    });
    const { Hero, resolveTheme, renderToStaticMarkup, createElement } = await import(pathToFileURL(out).href);
    const IMG = 'https://example.com/hero.jpg';
    // live: what /[slug] and app/domain/[host] pass (PublicSite: preview + isPublic);
    // edit: the builder canvas; prev: the builder's Preview.
    const draw = (props, { mob = false, mode = 'live', v = 'bleed', img = IMG } = {}) => renderToStaticMarkup(createElement(Hero, {
      sec: { id: 'h1', type: 'hero', v, props: { eyebrow: 'New', head: 'Hello', cta: 'Shop', bg: 'base', ...props } },
      ctx: { ...resolveTheme({ p: 'porcelain', f: 'clean', c: 'soft' }), mob, padX: mob ? 20 : 48, preview: mode !== 'edit', isPublic: mode === 'live', assets: img ? { 'st-hero-h1': img } : {}, theme: {}, cat: { products: [], collections: [], services: [] } },
    }));
    // The parts that decide the banner's size, framing and text position.
    const layoutOf = (html) => ({
      fit: /data-hero-fit/.test(html),
      container: (html.match(/<div class="hf [^"]*"[^>]*style="([^"]*)"/) || [])[1],
      grid: (html.match(/class="hf-g" style="([^"]*)"/) || [])[1],
      sizer: (html.match(/class="hf-s"[^>]*style="([^"]*)"/) || [])[1],
      text: (html.match(/class="hf-t" style="([^"]*)"/) || [])[1],
      css: (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1],
      photo: (html.match(/<img(?![^>]*data-hero-backdrop)[^>]*style="([^"]*)"/) || [])[1],
      backdrop: /data-hero-backdrop/.test(html),
      manualH: (html.match(/position:relative;height:(\d+)px/) || [])[1],
    });

    for (const mob of [false, true]) {
      for (const ar of [3, 1.7778, 0.8, 8]) {
        const live = layoutOf(draw({ fit: true, ar }, { mob }));
        const edit = layoutOf(draw({ fit: true, ar }, { mob, mode: 'edit' }));
        const prev = layoutOf(draw({ fit: true, ar }, { mob, mode: 'prev' }));
        assert.deepEqual(edit, live, `builder vs live, ar ${ar}, ${mob ? 'phone' : 'computer'}`);
        assert.deepEqual(prev, live, `preview vs live, ar ${ar}, ${mob ? 'phone' : 'computer'}`);
        assert.equal(live.fit, true);
        assert.match(live.sizer, new RegExp('aspect-ratio:' + ar + ';max-height:' + (mob ? 800 : 1000) + 'px'));
        assert.match(live.photo, /object-fit:contain/);
        assert.equal(live.backdrop, true);
        assert.match(live.css, new RegExp('width < ' + smallUnder(ar, mob) + 'px'));
        assert.match(live.container, /container-type:inline-size/);
        assert.match(live.text, /grid-area:1 \/ 1;align-self:end/);
      }
    }

    // Fit off (absent or false), or no photo, or no ratio yet: the old banner (cover, h / hm).
    const off = draw({ ar: 3, fit: false, h: 720 });
    assert.doesNotMatch(off, /data-hero-fit/);
    assert.match(off, /height:720px/);
    assert.match(off, /object-fit:cover/);
    assert.match(draw({ ar: 3 }), /height:580px/); // fit absent = off, even with a ratio
    assert.doesNotMatch(draw({ ar: 3 }), /data-hero-fit/);
    assert.match(draw({ fit: true, ar: 3 }, { img: null }), /height:580px/);
    assert.match(draw({ fit: true, ar: 3 }, { img: null, mob: true }), /height:460px/);
    assert.match(draw({ fit: true }), /height:580px/); // a photo but no stored ratio: default until it loads
    assert.match(draw({ fit: true, ar: 50 }), /height:580px/); // out-of-range ratio = missing

    // The builder adds only the handle; shoppers never get it.
    assert.doesNotMatch(draw({ fit: true, ar: 3 }), /data-hero-resize/);
    assert.match(draw({ fit: true, ar: 3 }, { mode: 'edit' }), /data-hero-resize/);
    assert.match(draw({ fit: true, ar: 3 }, { mode: 'edit' }), /turns off Match image shape/);
    assert.match(draw({ ar: 3 }, { mode: 'edit' }), /double-click to reset/);

    // The text stays white on the photo on a short phone banner, sized by CSS vars.
    const html = draw({ fit: true, ar: 3 }, { mob: true });
    assert.match(html, /font-size:var\(--hf-hs, \d+px\)/);
    assert.match(html, /--hf-hs:clamp\(15px,3\.667cqw,\d+px\)/);
    assert.doesNotMatch(html, /grid-area:2\/1/);

    // Other layouts are untouched.
    assert.doesNotMatch(draw({ fit: true, ar: 3 }, { v: 'split' }), /data-hero-fit/);
    assert.doesNotMatch(draw({ fit: true, ar: 3 }, { v: 'min' }), /data-hero-fit/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
