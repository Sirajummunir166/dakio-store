// "Existing banners: unchanged." Every full-bleed hero doc as it exists on live
// sites today (no `fit`; with and without h / hm, with and without a photo,
// with a crop, with a stored ratio while fit is off), on a computer and a
// phone, on the live site and in the builder, must draw EXACTLY what main drew
// before "Match image shape" existed — the same markup, byte for byte, so the
// same height, cover framing and text placement. heroLegacy.fixture.json was
// rendered from main's own Hero.jsx (see its "from"). The section is JSX, so it
// is bundled with esbuild (it ships with Next); without it the test is skipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CASES, drawCase } from './heroLegacy.cases.js';

const here = dirname(fileURLToPath(import.meta.url));
let esbuild = null;
try { esbuild = await import('esbuild'); } catch { /* skipped below */ }

test('existing heroes (no fit) draw exactly as on main', { skip: esbuild ? false : 'esbuild is not installed' }, async () => {
  const fixture = JSON.parse(readFileSync(join(here, 'heroLegacy.fixture.json'), 'utf8'));
  const dir = mkdtempSync(join(tmpdir(), 'dakio-herolegacy-'));
  const entry = join(dir, 'entry.jsx');
  const out = join(dir, 'bundle.mjs');
  writeFileSync(entry, [
    `export { default as Hero } from ${JSON.stringify(join(here, 'sections', 'Hero.jsx'))};`,
    `export { ImgCtx } from ${JSON.stringify(join(here, 'ImageSlot.jsx'))};`,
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
    const B = await import(pathToFileURL(out).href);
    assert.equal(Object.keys(fixture.cases).length, CASES.length);
    // Builder-only words and markers are not the banner's look: a photo's
    // hover hint (2026-12-15: "Click for photo tools") and the text markers
    // the link icon reads (data-sid / data-k) are left out of the compare.
    // The photo's builder icons (data-studio-tools, 2026-12-15) and the old
    // recenter badge they took in are left out too.
    const dropTools = (h) => {
      let out = h;
      for (let i = out.indexOf('<div data-studio-tools'); i >= 0; i = out.indexOf('<div data-studio-tools')) {
        let depth = 0;
        let j = i;
        const re = /<div\b|<\/div>/g;
        re.lastIndex = i;
        for (let m = re.exec(out); m; m = re.exec(out)) {
          depth += m[0] === '</div>' ? -1 : 1;
          if (depth === 0) { j = m.index + 6; break; }
        }
        out = out.slice(0, i) + out.slice(j);
      }
      return out;
    };
    const norm = (h) => dropTools(String(h))
      .replace(/<div title="This photo[^>]*>[^<]*<\/div>/g, '')
      .replace(/ data-(sid|k|ph)="[^"]*"/g, '')
      .replace(/ class="st-pbox"/g, '')
      // The words line up with the page's width since 2026-12-15 (owner):
      // the same padX on a narrow screen, more on a wide one.
      .replace(/(left|right):max\((\d+)px, calc\(\(100% - 1120px\)\/2\)\)/g, '$1:$2px')
      .replace(/ title="(Click |Double-click )[^"]*"/g, '');
    for (const c of CASES) {
      assert.equal(norm(drawCase(B, c)), norm(fixture.cases[c.key]), c.key);
    }
    // Sanity: the fixture really holds the old banner.
    assert.match(fixture.cases['photo {} computer live'], /height:580px/);
    assert.match(fixture.cases['photo {} computer live'], /object-fit:cover/);
    assert.match(fixture.cases['photo {"hm":380} phone live'], /height:380px/);
    assert.doesNotMatch(Object.values(fixture.cases).join(''), /data-hero-fit/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
