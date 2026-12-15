// The Stripe-style checkout (CommercePages CheckoutPage, 2026-12-15): it looks
// the same on every store — its own font and colours, whatever the theme — and
// still carries every part it had (bag lines, coupon, delivery, payment
// methods, the merchant's note, the trust line). Bundled with esbuild, as
// heroSlides.render.test.js does; without it the test is skipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
let esbuild = null;
try { esbuild = await import('esbuild'); } catch { /* skipped below */ }

test('checkout: one look for every store, every part still there', { skip: esbuild ? false : 'esbuild is not installed' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dakio-checkout-'));
  try {
    const stub = join(dir, 'nav.js');
    writeFileSync(stub, "export const usePathname = () => '/checkout'; export const useRouter = () => ({}); export const useSearchParams = () => new URLSearchParams();");
    const entry = join(dir, 'entry.jsx');
    writeFileSync(entry, [
      `export { CheckoutPage } from ${JSON.stringify(join(here, 'CommercePages.jsx'))};`,
      `export { resolveTheme } from ${JSON.stringify(join(here, '..', 'theme.js'))};`,
      `export { renderToStaticMarkup } from 'react-dom/server';`,
      `export { createElement } from 'react';`,
    ].join('\n'));
    const out = join(dir, 'bundle.mjs');
    await esbuild.build({
      entryPoints: [entry], outfile: out, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent',
      jsx: 'automatic', loader: { '.js': 'jsx' }, nodePaths: [join(here, '..', '..', '..', 'node_modules')], alias: { 'next/navigation': stub },
      banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    });
    const B = await import(pathToFileURL(out).href);
    const cat = { products: [{ id: 'p1', n: 'Khimar 5116', pr: 1480, sizes: 'S,M,L' }, { id: 'p2', n: 'Silk Hijab', pr: 890 }] };
    const draw = (theme, extra = {}) => B.renderToStaticMarkup(B.createElement(B.CheckoutPage, {
      ctx: { ...B.resolveTheme(theme), mob: false, preview: true, theme: { lang: 'en', ...theme }, assets: {}, cat, demoBag: [{ pid: 'p1', qty: 1, size: 'M' }, { pid: 'p2', qty: 2 }], store: { deliveryInsideDhaka: 60, deliveryOutsideDhaka: 120 }, ...extra },
      sys: {}, brand: { name: 'Rongdhonu', logo: null },
    }));

    const a = draw({ p: 'porcelain', f: 'clean', c: 'soft' });
    const b = draw({ p: 'noir', f: 'boutique', c: 'sharp', mode: 'dark' });
    assert.equal(a, b, 'the theme (palette, fonts, corners, dark mode) changes nothing on the checkout');
    assert.match(a, /font-family:&#x27;Inter&#x27;,&#x27;Hind Siliguri&#x27;/);
    assert.doesNotMatch(a, /Hanken Grotesk|Cormorant/);

    for (const part of ['Khimar 5116', 'Silk Hijab', '৳3,260', 'Discount code', 'Select district', 'Cash on delivery', 'Pay online', 'bKash', 'Nagad', 'Place order', 'We call to confirm', 'SSL secure', '7-day easy exchange', 'Order note', 'Full name', 'Phone number'])
      assert.ok(a.includes(part), part);
    assert.doesNotMatch(a, /FULL NAME|PHONE NUMBER/, 'labels in sentence case');
    // The store at the top, as on Stripe: a back arrow and its name (or logo), back to the website.
    assert.match(a, /aria-label="Back to store"/);
    assert.match(a, /Rongdhonu/);
    assert.doesNotMatch(a, /Back to bag/);

    // An empty bag still has the store and the way back at the top (no site header or footer on checkout).
    const empty = B.renderToStaticMarkup(B.createElement(B.CheckoutPage, {
      ctx: { ...B.resolveTheme({}), mob: false, preview: true, theme: { lang: 'en' }, assets: {}, cat, demoBag: [], store: {} }, sys: {}, brand: { name: 'Rongdhonu', logo: null },
    }));
    assert.match(empty, /Your bag is empty/);
    assert.match(empty, /aria-label="Back to store"/);
    assert.match(empty, /Rongdhonu/);

    const bn = draw({ p: 'porcelain', f: 'clean', c: 'soft', lang: 'bn' });
    assert.match(bn, /ক্যাশ অন ডেলিভারি/);
    assert.match(bn, /অর্ডার করুন/);

    const phone = draw({ p: 'porcelain', f: 'clean', c: 'soft' }, { mob: true });
    assert.match(phone, /aria-expanded="false"/, 'the summary is folded on a phone');
    assert.doesNotMatch(phone, /Khimar 5116/);

    // The store's own switches still count: no trust line, only COD.
    const own = B.renderToStaticMarkup(B.createElement(B.CheckoutPage, {
      ctx: { ...B.resolveTheme({}), mob: false, preview: true, theme: { lang: 'en' }, assets: {}, cat, demoBag: [{ pid: 'p1', qty: 1 }], store: {} },
      sys: { checkout: { trust: false, pays: { cod: true, bkash: false, nagad: false } } },
    }));
    assert.doesNotMatch(own, /SSL secure|Pay online/);
    assert.match(own, /Cash on delivery/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
