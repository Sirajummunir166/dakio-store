// The live site's header with category dropdowns, and a category page, drawn
// to HTML (server render, as a visitor first sees it). JSX is bundled with
// esbuild first (it ships with Next); without it the suite is skipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
let esbuild = null;
try { esbuild = await import('esbuild'); } catch { /* skipped below */ }

const CATEGORIES = [
  { id: 'men', name: 'Men', slug: 'men', parentId: null },
  { id: 'shirts', name: 'Shirts', slug: 'shirts', parentId: 'men' },
  { id: 'pants', name: 'Pants', slug: 'pants', parentId: 'men' },
  { id: 'linen', name: 'Linen shirts', slug: 'linen-shirts', parentId: 'shirts' },
  { id: 'women', name: 'Women', slug: 'women', parentId: null },
];
const PRODUCTS = [
  { id: 'p1', name: 'Oxford Shirt', slug: 'oxford-shirt', sellingPrice: 1500, category: { id: 'shirts' } },
  { id: 'p2', name: 'Cotton Chino', slug: 'cotton-chino', sellingPrice: 1800, category: { id: 'pants' } },
  { id: 'p3', name: 'Linen Camp Shirt', slug: 'linen-camp', sellingPrice: 2200, category: { id: 'linen' } },
  { id: 'p4', name: 'Block Kurti', slug: 'block-kurti', sellingPrice: 1200, category: { id: 'women' } },
];
const docWith = (header, footer = []) => ({
  theme: { brandName: 'Test Store', p: 'sage', f: 'clean', c: 'soft' },
  pages: [{ id: 'home', name: 'Home', slug: '/', seo: {}, sections: [] }],
  menus: { header, footer },
  footer: null,
  sys: {},
});

test('header dropdowns and category pages', { skip: esbuild ? false : 'esbuild is not installed' }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'dakio-header-'));
  const entry = join(dir, 'entry.jsx');
  const out = join(dir, 'bundle.mjs');
  writeFileSync(entry, [
    `export { default as PublicSite } from ${JSON.stringify(join(here, 'PublicSite.jsx'))};`,
    `export { toStudioCatalog } from ${JSON.stringify(join(here, 'publicCatalog.js'))};`,
    `export { renderToStaticMarkup } from 'react-dom/server';`,
    `export { createElement } from 'react';`,
  ].join('\n'));
  try {
    await esbuild.build({
      entryPoints: [entry], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent',
      jsx: 'automatic', loader: { '.js': 'jsx' }, nodePaths: [join(here, '..', '..', 'node_modules')],
      banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    });
    const { PublicSite, toStudioCatalog, renderToStaticMarkup, createElement } = await import(pathToFileURL(out).href);
    const catalog = toStudioCatalog(PRODUCTS, CATEGORIES, { list: true });
    const draw = (doc, extra = {}) => renderToStaticMarkup(createElement(PublicSite, {
      doc, pageId: 'home', basePath: '/shopx', products: catalog.products, collections: catalog.collections, extra: [], ...extra,
    }));
    const header = (html) => html.slice(html.indexOf('data-site-header'), html.indexOf('data-site-header') + 20000);

    await t.test('a category link with subcategories gets a dropdown, automatically', () => {
      const html = draw(docWith([
        { id: 'h1', label: 'Home', link: { t: 'page', ref: 'home' } },
        { id: 'h2', label: 'Men', link: { t: 'col', ref: 'men' } },
        { id: 'h3', label: 'Women', link: { t: 'col', ref: 'women' } },
      ]));
      const h = header(html);
      assert.equal((h.match(/data-nav-dropdown=""/g) || []).length, 1, 'only Men has children');
      assert.match(h, /aria-haspopup="true"/);
      assert.match(h, /aria-expanded="false"/);
      assert.match(h, /aria-label="Men: subcategories"/);
      // Parent label still links to the parent category; rows link to each child.
      assert.match(h, /href="\/shopx\/shop\/men"[^>]*>Men<\/a>/);
      assert.match(h, />View all</);
      assert.match(h, /href="\/shopx\/shop\/shirts"[^>]*>Shirts</);
      assert.match(h, /href="\/shopx\/shop\/pants"[^>]*>Pants</);
      // One level only: the grandchild is not a row.
      assert.doesNotMatch(h, /Linen shirts/);
      // A category without children stays a plain link.
      assert.match(h, /href="\/shopx\/shop\/women"[^>]*>Women<\/a>/);
    });

    await t.test('sub:false turns the dropdown off for that item', () => {
      const h = header(draw(docWith([{ id: 'h2', label: 'Men', link: { t: 'col', ref: 'men', }, sub: false }])));
      assert.doesNotMatch(h, /data-nav-dropdown/);
      assert.match(h, /href="\/shopx\/shop\/men"/);
    });

    await t.test('the footer menu never gets a dropdown', () => {
      const html = draw(docWith([], [{ id: 'f1', label: 'Men', link: { t: 'col', ref: 'men' } }]));
      assert.doesNotMatch(html, /data-nav-dropdown/);
    });

    await t.test('phone and email menu links open in place; other sites in a new tab', () => {
      const h = header(draw(docWith([
        { id: 'c1', label: 'Call us', link: { t: 'url', ref: 'tel:+8801712345678' } },
        { id: 'c2', label: 'Email us', link: { t: 'url', ref: 'mailto:hello@shop.com' } },
        { id: 'c3', label: 'Blog', link: { t: 'url', ref: 'https://blog.example.com' } },
      ])));
      assert.match(h, /<a href="tel:\+8801712345678" class="studio-nav-link" style="[^"]*">Call us<\/a>/);
      assert.match(h, /<a href="mailto:hello@shop.com" class="studio-nav-link" style="[^"]*">Email us<\/a>/);
      assert.match(h, /<a href="https:\/\/blog.example.com" class="studio-nav-link" style="[^"]*" target="_blank" rel="noopener noreferrer">Blog<\/a>/);
      const unsafe = header(draw(docWith([{ id: 'x', label: 'Bad', link: { t: 'url', ref: 'javascript:alert(1)' } }])));
      assert.doesNotMatch(unsafe, /javascript:/);
    });

    await t.test('custom domain links have no tenant prefix', () => {
      const html = renderToStaticMarkup(createElement(PublicSite, {
        doc: docWith([{ id: 'h2', label: 'Men', link: { t: 'col', ref: 'men' } }]), pageId: 'home', basePath: '',
        products: catalog.products, collections: catalog.collections, extra: [],
      }));
      assert.match(html, /href="\/shop\/shirts"/);
    });

    await t.test('a subcategory page lists its own products; the parent page includes descendants', () => {
      const shirts = catalog.collections.find((c) => c.id === 'shirts');
      const sh = draw(docWith([]), { system: { kind: 'col', col: shirts } });
      assert.match(sh, /Oxford Shirt/);
      assert.match(sh, /Linen Camp Shirt/); // grandchild rolls up
      assert.doesNotMatch(sh, /Cotton Chino/);
      assert.doesNotMatch(sh, /Block Kurti/);
      assert.match(sh, />Men<\/span>/, 'the crumb names the parent category');
      const pants = catalog.collections.find((c) => c.id === 'pants');
      const pa = draw(docWith([]), { system: { kind: 'col', col: pants } });
      assert.match(pa, /Cotton Chino/);
      assert.doesNotMatch(pa, /Oxford Shirt/);
      const men = catalog.collections.find((c) => c.id === 'men');
      const mn = draw(docWith([]), { system: { kind: 'col', col: men } });
      for (const n of ['Oxford Shirt', 'Cotton Chino', 'Linen Camp Shirt']) assert.match(mn, new RegExp(n));
      assert.doesNotMatch(mn, /Block Kurti/);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
