// The hero slider and the full-bleed "hide words / buttons" switches, drawn
// with the real Hero.jsx (bundled with esbuild, as heroLegacy.test.js does).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { drawCase } from './heroLegacy.cases.js';

const here = dirname(fileURLToPath(import.meta.url));
let esbuild = null;
try { esbuild = await import('esbuild'); } catch { /* skipped below */ }

async function bundle() {
  const dir = mkdtempSync(join(tmpdir(), 'dakio-heroslides-'));
  const entry = join(dir, 'entry.jsx');
  const out = join(dir, 'bundle.mjs');
  writeFileSync(entry, [
    `export { default as Hero } from ${JSON.stringify(join(here, 'sections', 'Hero.jsx'))};`,
    `export { ImgCtx } from ${JSON.stringify(join(here, 'ImageSlot.jsx'))};`,
    `export { resolveTheme } from ${JSON.stringify(join(here, 'theme.js'))};`,
    `export { renderToStaticMarkup } from 'react-dom/server';`,
    `export { createElement } from 'react';`,
  ].join('\n'));
  await esbuild.build({
    entryPoints: [entry], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent',
    jsx: 'automatic', loader: { '.js': 'jsx' }, nodePaths: [join(here, '..', '..', 'node_modules')],
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  });
  const B = await import(pathToFileURL(out).href);
  return { B, done: () => rmSync(dir, { recursive: true, force: true }) };
}

const SCRIM = 'linear-gradient(to top, rgba(12,13,9,0.72)';

test('hero slider and hide switches', { skip: esbuild ? false : 'esbuild is not installed' }, async () => {
  const { B, done } = await bundle();
  try {
    const draw = (props, extra = {}) => drawCase(B, { props, img: true, mob: false, mode: 'live', ...extra });

    // Words hidden: no headline, the button stays, the shade stays.
    let h = draw({ txtOff: true });
    assert.doesNotMatch(h, /Made for the monsoon/);
    assert.doesNotMatch(h, /Cash on delivery/);
    assert.match(h, /Shop now/);
    assert.ok(h.includes(SCRIM));

    // Buttons hidden: words stay.
    h = draw({ btnOff: true });
    assert.match(h, /Made for the monsoon/);
    assert.doesNotMatch(h, /Shop now/);
    assert.doesNotMatch(h, /Our story/);

    // Both hidden: a bare banner, no shade. Same with "Match image shape".
    for (const props of [{ txtOff: true, btnOff: true }, { txtOff: true, btnOff: true, fit: true, ar: 3 }]) {
      h = draw(props);
      assert.doesNotMatch(h, /Made for the monsoon|Shop now/);
      assert.ok(!h.includes(SCRIM), JSON.stringify(props));
      assert.match(h, /hero\.jpg/);
    }

    // The switches do nothing on the other layouts.
    h = draw({ txtOff: true, btnOff: true }, { v: 'split' });
    assert.match(h, /Made for the monsoon/);
    assert.match(h, /Shop now/);

    // One part at a time (props.hide), on every layout.
    h = draw({ hide: ['cta'] });
    assert.match(h, /Made for the monsoon/);
    assert.doesNotMatch(h, /Shop now/);
    assert.match(h, /Our story/, 'the second button stays');
    assert.ok(h.includes(SCRIM));
    for (const v of ['split', 'bleed', 'min']) {
      h = draw({ sub: 'Long line here', hide: ['head', 'cta'] }, { v });
      assert.doesNotMatch(h, /Made for the monsoon|Shop now/, v);
      assert.match(h, /New season/, v + ': the small line stays');
      assert.match(h, /Our story/, v);
      assert.match(h, /Cash on delivery/, v);
    }
    h = draw({ sub: 'Long line here', hide: ['sub', 'trust', 'badge'] }, { v: 'split' });
    assert.doesNotMatch(h, /Long line here|Cash on delivery|>New</);
    assert.match(h, /Made for the monsoon/);
    // Split and minimal: with both buttons left out, no empty button row.
    h = draw({ hide: ['cta', 'cta2'] }, { v: 'min' });
    assert.doesNotMatch(h, /Shop now|Our story/);
    assert.doesNotMatch(h, /flex-wrap:wrap;align-items:center;justify-content:center/);

    // Every part left out with hide: a bare banner, as with the older switches.
    h = draw({ hide: ['badge', 'eyebrow', 'head', 'cta', 'cta2', 'trust'] });
    assert.ok(!h.includes(SCRIM));
    assert.doesNotMatch(h, /Made for the monsoon|Shop now|Our story/);

    // Three slides: one region, three slides, the first shown, three dots.
    h = draw({ slides: [{ k: 'a', head: 'Second slide', cta: 'Go' }, { k: 'b', head: 'Third slide', txtOff: true, btnOff: true }] });
    assert.match(h, /data-hero-slider="3"/);
    assert.equal((h.match(/data-hero-slide="/g) || []).length, 3);
    assert.match(h, /Made for the monsoon/);
    assert.match(h, /Second slide/);
    assert.doesNotMatch(h, /Third slide/, 'slide 3 hides its words');
    assert.equal((h.match(/aria-label="Slide \d"/g) || []).length, 3);
    assert.equal((h.match(/aria-hidden="true" inert=""/g) || []).length, 2, 'two hidden slides');
    assert.match(h, /aria-label="Next slide"/);

    // "Fit height to photo" on a slider: every slide takes the tallest photo's
    // shape (here slide 2's 1.5:1), so the slider never changes height.
    h = drawCase(B, { props: { fit: true, ar: 3, slides: [{ k: 'a', head: 'Tall one', ar: 1.5 }, { k: 'b', ar: 2.5, txtOff: true, btnOff: true }] }, img: true, moreAssets: { 'st-hero-h1-a': 'https://x.test/a.jpg', 'st-hero-h1-b': 'https://x.test/b.jpg' }, mob: false, mode: 'live' });
    assert.equal((h.match(/aspect-ratio:1\.5/g) || []).length, 3, 'all three slides share the tallest shape');
    assert.doesNotMatch(h, /aspect-ratio:3[;"]/);
  } finally {
    done();
  }
});
