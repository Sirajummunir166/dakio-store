// The full-bleed hero's height: the clamp / default helper, and the Hero
// section drawing that height on the live site (and its drag handle only in
// the builder). The section is JSX, so it is bundled with esbuild (it ships
// with Next); without it the render part is skipped rather than failed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { HERO_H, clampHeroHeight, heroHeight, heroHeightRange } from './heroHeight.js';

const here = dirname(fileURLToPath(import.meta.url));
let esbuild = null;
try { esbuild = await import('esbuild'); } catch { /* skipped below */ }

test('defaults stay 580 on a computer and 460 on a phone', () => {
  assert.equal(heroHeight({}, false), 580);
  assert.equal(heroHeight({}, true), 460);
  assert.equal(heroHeight(undefined, false), 580);
  assert.equal(heroHeight({ h: null, hm: null }, true), 460);
  assert.equal(HERO_H.desk.def, 580);
  assert.equal(HERO_H.mob.def, 460);
});

test('each device reads its own prop', () => {
  assert.equal(heroHeight({ h: 700, hm: 300 }, false), 700);
  assert.equal(heroHeight({ h: 700, hm: 300 }, true), 300);
  assert.equal(heroHeight({ h: 700 }, true), 460);
  assert.equal(heroHeightRange(false).key, 'h');
  assert.equal(heroHeightRange(true).key, 'hm');
});

test('values are clamped to the range and rounded', () => {
  assert.equal(clampHeroHeight(10, false), 320);
  assert.equal(clampHeroHeight(5000, false), 1000);
  assert.equal(clampHeroHeight(10, true), 260);
  assert.equal(clampHeroHeight(5000, true), 800);
  assert.equal(clampHeroHeight(640.6, false), 641);
  assert.equal(clampHeroHeight('720', false), 720);
  assert.equal(heroHeight({ h: -1 }, false), 320);
  assert.equal(heroHeight({ hm: 99999 }, true), 800);
});

test('anything that is not a number falls back to the default', () => {
  for (const bad of [NaN, Infinity, 'tall', '', {}, [], true]) {
    assert.equal(clampHeroHeight(bad, false), 580, String(bad));
    assert.equal(clampHeroHeight(bad, true), 460, String(bad));
  }
});

test('Hero (bleed) draws the saved height; the handle is builder-only', { skip: esbuild ? false : 'esbuild is not installed' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dakio-hero-'));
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
    const draw = (props, { mob = false, preview = true, v = 'bleed' } = {}) => renderToStaticMarkup(createElement(Hero, {
      sec: { id: 'h1', type: 'hero', v, props: { eyebrow: 'New', head: 'Hello', cta: 'Shop', bg: 'base', ...props } },
      ctx: { ...resolveTheme({ p: 'porcelain', f: 'clean', c: 'soft' }), mob, padX: mob ? 20 : 48, preview, isPublic: preview, assets: {}, theme: {}, cat: { products: [], collections: [], services: [] } },
    }));

    // Live site (/[slug] renders with preview: true): the chosen height, per device.
    assert.match(draw({ h: 720 }), /height:720px/);
    assert.match(draw({ h: 720, hm: 380 }, { mob: true }), /height:380px/);
    // No height set: exactly as before.
    assert.match(draw({}), /height:580px/);
    assert.match(draw({}, { mob: true }), /height:460px/);
    // Out of range in the doc: clamped when read.
    assert.match(draw({ h: 99999 }), /height:1000px/);
    assert.match(draw({ hm: 1 }, { mob: true }), /height:260px/);
    // The drag handle never reaches shoppers; the builder has it.
    assert.doesNotMatch(draw({ h: 720 }), /data-hero-resize/);
    const edit = draw({ h: 720 }, { preview: false });
    assert.match(edit, /data-hero-resize/);
    assert.match(edit, /aria-valuenow="720"/);
    // The size guide follows the height.
    assert.match(edit, /~720px tall/);
    // Other layouts are untouched.
    assert.doesNotMatch(draw({ h: 720 }, { v: 'split', preview: false }), /data-hero-resize|height:720px/);
    assert.doesNotMatch(draw({ h: 720 }, { v: 'min', preview: false }), /data-hero-resize|height:720px/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
