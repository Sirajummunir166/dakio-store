'use client';
// Store system pages (Phase 8) — /shop, the collection template and the product
// template. Data-bound to the live catalog and template-driven: the merchant
// edits the template once (doc.sys), every collection & product follows.
// Rendered by the studio canvas (edit + preview) and the public storefront.
import { useEffect, useMemo, useRef, useState } from 'react';
import Editable from '../Editable';
import ImageSlot from '../ImageSlot';
import ProductCard from '../ProductCard';
import { co, btnColors, sx, SPM } from '../theme';
import { fmtPr, colCount, liveProds, shortDesc } from '../catalog';
import { getCart, onCartChange } from '../cartStore';
import { sizeInStock, firstInStockSize, priceFor, soldOutSize, variantFor } from '../variants';
import RichContent, { RichContentStyles } from '../RichContent';
import { resolveProductTabs } from '../productTabs';
import { livePairs, togetherUnit, buyTotal } from '../addOns';
import { productPhotos, photoSlotId } from '../productPhotos';
import { usePreload, warm, underlay, GALLERY_CSS } from '../gallery';
import { siteText } from '../siteText';
import { colDescIds } from '../menuTree';
import { colTileAssets } from '../colsGrid';

export const SYS_DEFAULTS = {
  shop: { head: 'Shop all', cols: 4, hd: { v: 'left', bg: 'base', count: true }, gr: { bg: 'base', sp: 'normal', fCol: true, fPr: true, fSz: true, fStock: true, sort: true } },
  col: { v: 'left', sub: 'Woven slow, delivered fast — every piece from the live catalog.', bg: 'base', sp: 'normal', cols: 3, gr: { bg: 'base', sp: 'normal', filters: false } },
  prod: {
    btn: 'Add to bag', note: 'Cash on delivery everywhere · Delivery charge set by district at checkout', alsoOn: true, alsoHead: 'You may also like',
    // Goes well with (DAKIO_PAIRINGS_PLAN.md): the merchant's add-ons for the
    // product, from the product page in the dashboard. Code defaults, so every
    // Studio store shows it without publishing; turning it off is per store.
    pairOn: true, pairHead: 'Goes well with', pairBtn: 'Add', pair: { v: 'list', bg: 'card' },
    pd: { v: 'left', bg: 'base', stock: true, sizes: true, note: true },
    tabSpecs: 'Add specifications in the Catalog tab — material, origin, weight, or anything else worth listing.',
    tabGuide: 'Add sizing notes here — how this fits, and tips for choosing between sizes.',
    tabShip: '2–4 days inside Dhaka, 4–7 days nationwide. Cash on delivery everywhere. Easy 7-day exchange if it doesn’t fit — just reach out.',
    also: { src: 'rule', rule: 'best', count: 4, picks: [], prices: true, bg: 'base' },
  },
};

// spY() — the same density-scaled vertical padding every normal section uses
// (theme.js baseStyles), applied here so template sections' SPACING control
// (Cozy/Normal/Roomy) has a real, consistent effect.
function spY(spKey, ctx) {
  return Math.round((SPM[spKey] || SPM.normal)[ctx.mob ? 'm' : 'd'] * (ctx.denM || 1));
}

export const sysProps = (sys, k) => ({ ...SYS_DEFAULTS[k], ...((sys || {})[k] || {}) });
// The same, with the starter words in the site's language — the merchant's own words still win.
// (The tab* starter copy stays English: productTabs.js recognises it as a placeholder.)
const SYS_TEXT = { shop: { head: 'shop.head' }, col: { sub: 'shop.colSub' }, prod: { btn: 'product.btn', note: 'product.note', alsoHead: 'product.alsoHead', pairHead: 'product.pairHead', pairBtn: 'product.pairBtn' } };
const sysPropsT = (sys, k, tx) => ({ ...SYS_DEFAULTS[k], ...Object.fromEntries(Object.entries(SYS_TEXT[k] || {}).map(([f, key]) => [f, tx(key)])), ...((sys || {})[k] || {}) });

// The tab list is resolved per product — see ../productTabs.js.

export const sizeList = (p) => String(p?.sizes || '').split(',').map((x) => x.trim()).filter(Boolean);

const PRICE_BUCKETS = [
  { k: 'u1', n: 'Under ৳1,000', lo: 0, hi: 1000 },
  { k: 'u3', n: '৳1,000 – 3,000', lo: 1000, hi: 3000 },
  { k: 'u6', n: '৳3,000 – 6,000', lo: 3000, hi: 6000 },
  { k: 'o6', n: 'Over ৳6,000', lo: 6000, hi: Infinity },
];
// Labels come from siteText: shop.price.<k> and shop.sort.<k>.
const SORTS = [
  { k: 'feat', n: 'Featured' },
  { k: 'plo', n: 'Price: low to high' },
  { k: 'phi', n: 'Price: high to low' },
  { k: 'new', n: 'Newest first' },
];

// Template pill + selection wrapper — canvas edit mode only
// `labelRight`: the selected label sits top right (a small part whose title is top left).
function Part({ id, label, edit, children, style, labelRight }) {
  const sel = edit && edit.sel === id;
  return (
    <div
      onClick={edit ? (e) => { e.stopPropagation(); edit.onSel(id); } : undefined}
      style={{
        position: 'relative',
        ...(edit ? { cursor: 'pointer' } : {}),
        ...(sel ? { outline: '3px solid #C6F035', outlineOffset: -3, boxShadow: '0 0 0 1px rgba(26,29,18,0.35) inset', zIndex: 2 } : {}),
        ...(style || {}),
      }}
      className={edit && !sel ? 'st-sec' : undefined}
    >
      {sel && (
        <div style={{ position: 'absolute', top: 8, ...(labelRight ? { right: 8 } : { left: 8 }), zIndex: 22, padding: '4px 10px', borderRadius: 99, background: '#1A1D12', color: '#C6F035', fontFamily: "'Hanken Grotesk',sans-serif", fontSize: 10.5, fontWeight: 800, letterSpacing: '0.6px' }}>
          {label}
        </div>
      )}
      {children}
    </div>
  );
}

// Shared filterable product grid — the heart of /shop and the collection template
const GR_SPP = { compact: { d: 44, m: 28 }, normal: { d: 64, m: 40 }, roomy: { d: 94, m: 56 } };

function FilterGrid({ ctx, sys, products, lockedCol, q, edit, partPrefix, label }) {
  const { P, F, C, mob, padX, cat } = ctx;
  const c = co('base', P);
  const tx = siteText(ctx.theme?.lang);
  // Shop and collection grids are template-independent — each reads/writes
  // its own scope (sys.shop.gr vs sys.col.gr) rather than sharing shop's.
  const scope = partPrefix === 'col' ? 'col' : 'shop';
  const sp = sysProps(sys, scope);
  const grDefaults = scope === 'col'
    ? { bg: 'base', sp: 'normal', filters: false }
    : { bg: 'base', sp: 'normal', fCol: true, fPr: true, fSz: true, fStock: true, sort: true };
  const gr = { ...grDefaults, ...(sp.gr || {}) };
  const cG = co(gr.bg || 'base', P);
  const padY = Math.round((GR_SPP[gr.sp] || GR_SPP.normal)[mob ? 'm' : 'd'] * (ctx.denM || 1));
  const [fCol, setFCol] = useState(null);
  const [fPr, setFPr] = useState(null);
  const [fSz, setFSz] = useState(null);
  const [fStock, setFStock] = useState(false);
  const [sort, setSort] = useState('feat');
  const [sortOpen, setSortOpen] = useState(false);
  const interactive = ctx.preview; // preview + public; edit mode selects instead

  const allSizes = useMemo(() => {
    const s = new Set();
    products.forEach((p) => sizeList(p).forEach((z) => s.add(z)));
    return [...s].slice(0, 8);
  }, [products]);

  let list = products.filter((p) => !p.arch);
  // A category's grid includes its subcategories' products (menuTree.js).
  if (lockedCol) { const ids = colDescIds(cat.collections, lockedCol); list = list.filter((p) => ids.has(p.col)); }
  if (fCol) { const ids = colDescIds(cat.collections, fCol); list = list.filter((p) => ids.has(p.col)); }
  if (q) list = list.filter((p) => p.n.toLowerCase().includes(String(q).toLowerCase()));
  if (fPr) { const b = PRICE_BUCKETS.find((x) => x.k === fPr); if (b) list = list.filter((p) => p.pr >= b.lo && p.pr < b.hi); }
  if (fSz) list = list.filter((p) => sizeList(p).includes(fSz));
  if (fStock) list = list.filter((p) => p.stock > 0);
  if (sort === 'plo') list = [...list].sort((a, b) => a.pr - b.pr);
  else if (sort === 'phi') list = [...list].sort((a, b) => b.pr - a.pr);
  else if (sort === 'new') list = [...list].sort((a, b) => (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0));
  else list = [...list].sort((a, b) => (a.rank || 999) - (b.rank || 999));

  const anyFilter = fCol || fPr || fSz || fStock;

  // Tracking (public store only — ctx.trackList is absent in the canvas)
  const trackListInfo = lockedCol
    ? { id: 'collection_' + lockedCol, name: (cat.collections.find((x) => x.id === lockedCol) || {}).n || 'Collection' }
    : (q ? { id: 'search_results', name: 'Search results' } : { id: 'shop', name: 'Shop all' });
  const hasList = list.length > 0;
  useEffect(() => {
    if (ctx.trackList && hasList) ctx.trackList(trackListInfo, list);
  }, [hasList]); // eslint-disable-line react-hooks/exhaustive-deps
  const onCard = (pr) => {
    if (ctx.trackSelect) ctx.trackSelect(trackListInfo, pr, list.indexOf(pr));
    if (ctx.onProduct) ctx.onProduct(pr);
  };
  const clearAll = () => { setFCol(null); setFPr(null); setFSz(null); setFStock(false); };

  const fCap = 'font-family:' + F.b + '; font-size:10.5px; font-weight:800; letter-spacing:1.2px; color:' + c.sub + ';';
  const fRow = (act) => 'display:flex; align-items:center; gap:8px; padding:7px 4px; font-family:' + F.b + '; font-size:13px; cursor:pointer; color:' + (act ? c.fg : c.sub) + ';' + (act ? ' font-weight:700;' : '');
  const szChip = (act) => 'min-width:38px; padding:8px 0; text-align:center; border-radius:' + Math.min(C.rs, 10) + 'px; border:1.5px solid ' + (act ? c.fg : c.line) + '; font-family:' + F.b + '; font-size:12.5px; font-weight:700; cursor:pointer;' + (act ? ' background:' + c.fg + '; color:' + c.bg + ';' : '');
  const clearSt = 'margin-top:14px; font-family:' + F.b + '; font-size:12.5px; font-weight:700; text-decoration:underline; text-underline-offset:3px; cursor:pointer; color:' + c.fg + ';';
  const gridCols = mob ? 2 : (sp.cols || (scope === 'col' ? 3 : 4));

  // Collection grid bundles price/size/stock behind one "Quick filters"
  // toggle (no per-collection picker — the page is already locked to one).
  const showCol = scope === 'shop' && gr.fCol !== false && !lockedCol;
  const showPr = scope === 'col' ? gr.filters !== false : gr.fPr !== false;
  const showSz = (scope === 'col' ? gr.filters !== false : gr.fSz !== false) && allSizes.length > 0;
  const showStock = scope === 'col' ? gr.filters !== false : gr.fStock !== false;
  const showSort = scope === 'col' ? true : gr.sort !== false;
  const showSidebar = showCol || showPr || showSz || showStock;

  return (
    <Part id={partPrefix + '-grid'} label={label} edit={edit}>
      <div style={sx('padding:' + Math.round(padY * 0.55) + 'px max(' + padX + 'px, calc((100% - 1120px)/2)) ' + padY + 'px; background:' + cG.bg + '; color:' + cG.fg + ';')}>
        {showSort && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
            <div style={{ flex: 1 }} />
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <div
                onClick={interactive ? (e) => { e.stopPropagation(); setSortOpen((v) => !v); } : undefined}
                style={sx('display:flex; align-items:center; gap:7px; padding:9px 14px; border-radius:' + C.btn + '; border:1.5px solid ' + c.line + '; font-family:' + F.b + '; font-size:12.5px; font-weight:700; cursor:pointer; background:' + c.card + ';')}
              >
                {tx('shop.sort.' + SORTS.find((s) => s.k === sort).k)}
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
              </div>
              {sortOpen && (
                <div onClick={(e) => e.stopPropagation()} style={{ position: 'absolute', right: 0, top: 42, zIndex: 30, width: 200, borderRadius: 14, background: c.card, border: '1px solid ' + c.line, boxShadow: '0 18px 50px rgba(20,22,14,0.25)', padding: 6 }}>
                  {SORTS.map((s) => (
                    <div key={s.k} onClick={() => { setSort(s.k); setSortOpen(false); }} style={sx('padding:9px 11px; border-radius:9px; font-family:' + F.b + '; font-size:12.5px; cursor:pointer;' + (sort === s.k ? ' font-weight:800;' : ''))}>{tx('shop.sort.' + s.k)}</div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        <div style={{ display: mob ? 'block' : 'grid', gridTemplateColumns: showSidebar ? '190px 1fr' : '1fr', gap: 34 }}>
          {!mob && showSidebar && (
            <div style={{ minWidth: 0 }}>
              {showCol && (
                <>
                  <div style={sx(fCap)}>{tx('shop.collection')}</div>
                  <div style={{ margin: '8px 0 20px' }}>
                    {cat.collections.map((c2) => (
                      <div key={c2.id} onClick={interactive ? () => setFCol(fCol === c2.id ? null : c2.id) : undefined} style={sx(fRow(fCol === c2.id))}>
                        <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c2.n}</span>
                        <span style={{ fontSize: 11, opacity: 0.7 }}>{colCount(cat, c2.id)}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
              {showPr && (
                <>
                  <div style={sx(fCap)}>{tx('shop.price')}</div>
                  <div style={{ margin: '8px 0 20px' }}>
                    {PRICE_BUCKETS.map((b) => (
                      <div key={b.k} onClick={interactive ? () => setFPr(fPr === b.k ? null : b.k) : undefined} style={sx(fRow(fPr === b.k))}>{tx('shop.price.' + b.k)}</div>
                    ))}
                  </div>
                </>
              )}
              {showSz && (
                <>
                  <div style={sx(fCap)}>{tx('product.size')}</div>
                  <div style={{ margin: '8px 0 20px', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {allSizes.map((z) => (
                      <div key={z} onClick={interactive ? () => setFSz(fSz === z ? null : z) : undefined} style={sx(szChip(fSz === z))}>{z}</div>
                    ))}
                  </div>
                </>
              )}
              {showStock && (
                <div onClick={interactive ? () => setFStock((v) => !v) : undefined} style={sx(fRow(fStock))}>
                  <div style={sx('width:17px; height:17px; border-radius:5px; border:1.5px solid ' + (fStock ? c.fg : c.line) + '; display:flex; align-items:center; justify-content:center;' + (fStock ? ' background:' + c.fg + '; color:' + c.bg + ';' : ''))}>{fStock ? '✓' : ''}</div>
                  {tx('shop.inStock')}
                </div>
              )}
              {anyFilter && interactive && <div onClick={clearAll} style={sx(clearSt)}>{tx('shop.clear')}</div>}
            </div>
          )}
          <div style={{ minWidth: 0 }}>
            {list.length === 0 && (
              <div style={sx('padding:60px 20px; text-align:center; font-family:' + F.b + '; font-size:14px; color:' + c.sub + ';')}>
                {tx('shop.none')}
                {interactive && <div onClick={clearAll} style={sx(clearSt + ' display:inline-block; margin-left:12px;')}>{tx('shop.clear')}</div>}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + gridCols + ',1fr)', gap: mob ? '18px 14px' : '30px 20px' }}>
              {list.map((pr) => <ProductCard key={pr.id} pr={pr} ctx={ctx} c={c} onClick={ctx.onProduct ? onCard : undefined} />)}
            </div>
          </div>
        </div>
      </div>
    </Part>
  );
}

// ── /shop ────────────────────────────────────────────────────────────────────
export function ShopPage({ ctx, sys, q, edit }) {
  const { P, F, mob, padX, cat } = ctx;
  const c = co('base', P);
  const tx = siteText(ctx.theme?.lang);
  const sp = sysPropsT(sys, 'shop', tx);
  const hd = { v: 'left', bg: 'base', count: true, ...(sp.hd || {}) };
  const cH = co(hd.bg || 'base', P);
  const live = liveProds(cat);
  const headFont = 'font-family:' + F.h + '; font-weight:' + F.hw + '; letter-spacing:' + F.ls + ';';
  const centered = hd.v === 'center';
  useEffect(() => { if (q && ctx.trackSearch) ctx.trackSearch(q); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <Part id="shop-head" label="SHOP HEADER — TEMPLATE" edit={edit}>
        <div style={sx('padding:' + (mob ? 30 : 44) + 'px max(' + padX + 'px, calc((100% - 1120px)/2)) ' + (mob ? 18 : 26) + 'px; background:' + cH.bg + '; color:' + cH.fg + ';' + (centered ? ' text-align:center; display:flex; flex-direction:column; align-items:center;' : ''))}>
          <Editable secId="__sys:shop" k="head" value={sp.head} style={headFont + 'font-size:' + (mob ? 30 : 44) + 'px; line-height:1.06;'} preview={ctx.preview} />
          {hd.count !== false && (
            <div style={sx('font-family:' + F.b + '; font-size:13px; color:' + cH.sub + '; margin-top:8px;')}>{tx(live.length === 1 ? 'shop.pieces1' : 'shop.piecesN', { n: live.length })}</div>
          )}
          {q ? (
            <div style={{ marginTop: 12 }}>
              <div style={sx('display:inline-flex; align-items:center; padding:8px 14px; border-radius:99px; background:' + c.card + '; border:1.5px solid ' + c.line + '; font-family:' + F.b + '; font-size:12.5px; font-weight:700;')}>
                {tx('shop.results', { q })}
                {ctx.preview && ctx.onClearQ && <span onClick={(e) => { e.stopPropagation(); ctx.onClearQ(); }} style={{ cursor: 'pointer', fontWeight: 800, marginLeft: 9 }}>✕</span>}
              </div>
            </div>
          ) : null}
        </div>
      </Part>
      <FilterGrid ctx={ctx} products={cat.products} q={q} edit={edit} partPrefix="shop" label="GRID & FILTERS — TEMPLATE" cols={sp.cols} bg="base" spKey="normal" />
    </>
  );
}

// ── Collection template (/shop/<collection>) ────────────────────────────────
export function CollectionPage({ ctx, sys, col, edit }) {
  const { P, F, C, mob, padX, cat } = ctx;
  const tx = siteText(ctx.theme?.lang);
  const cp = sysPropsT(sys, 'col', tx);
  const c = co(cp.bg || 'tint', P);
  const cnt = colCount(cat, col.id);
  const headFont = 'font-family:' + F.h + '; font-weight:' + F.hw + '; letter-spacing:' + F.ls + ';';
  const crumb = 'font-family:' + F.b + '; font-size:11.5px; font-weight:800; letter-spacing:1.6px; text-transform:uppercase; color:' + c.sub + '; cursor:pointer;';
  const banner = cp.v === 'banner';
  const centered = cp.v === 'center';
  const cHero = co(cp.bg || 'base', P);
  const heroPadY = Math.round((GR_SPP[cp.sp] || GR_SPP.normal)[mob ? 'm' : 'd'] * (ctx.denM || 1));
  // A subcategory's crumb names its parent category, a link back to it.
  const parent = col.pid ? cat.collections.find((x) => x.id === col.pid) : null;
  const parentCrumb = (op) => (parent ? (
    <>
      <span onClick={ctx.preview && ctx.onCollection ? (e) => { e.stopPropagation(); ctx.onCollection(parent); } : undefined} style={{ cursor: 'pointer' }}>{parent.n}</span>
      {' '}<span style={{ opacity: op }}>/</span>{' '}
    </>
  ) : null);

  return (
    <>
      <Part id="col-hero" label="COLLECTION HERO — TEMPLATE" edit={edit}>
        {!banner ? (
          <div style={sx('padding:' + Math.round(heroPadY * 0.55) + 'px max(' + padX + 'px, calc((100% - 1120px)/2)) ' + heroPadY + 'px; background:' + cHero.bg + '; color:' + cHero.fg + ';' + (centered ? ' text-align:center; display:flex; flex-direction:column; align-items:center;' : ''))}>
            <div style={sx(crumb.replace('cursor:pointer;', ''))}><span onClick={ctx.preview && ctx.onShop ? (e) => { e.stopPropagation(); ctx.onShop(); } : undefined} style={{ cursor: 'pointer' }}>{tx('shop.crumb')}</span> <span style={{ opacity: 0.5 }}>/</span> {parentCrumb(0.5)}{col.n}</div>
            <div style={sx(headFont + 'font-size:' + (mob ? 30 : 44) + 'px; line-height:1.06; margin-top:10px;')}>{col.n}</div>
            <Editable secId="__sys:col" k="sub" value={cp.sub} style={'font-family:' + F.b + '; font-size:' + (mob ? 13.5 : 15) + 'px; color:' + cHero.sub + '; margin-top:10px; max-width:520px;'} multiline preview={ctx.preview} />
            <div style={sx('font-family:' + F.b + '; font-size:13px; color:' + cHero.sub + '; margin-top:10px;')}>{tx(cnt === 1 ? 'shop.pieces1' : 'shop.piecesN', { n: cnt })}</div>
          </div>
        ) : (
          <div style={sx('position:relative; height:' + (mob ? 260 : 340) + 'px; overflow:hidden; background:' + c.card + ';')}>
            <div style={{ position: 'absolute', inset: 0 }}>
              <ImageSlot slotId={'st-col-' + col.id} assets={colTileAssets(ctx.assets, col.id, col)} fit="cover" placeholder="Collection banner — shared with your collection tiles" preview={ctx.preview} toolsTop hint={'Wide landscape, at least 1800px wide, ~' + (mob ? '260' : '340') + 'px tall. Keep the subject centered — very wide or narrow screens crop the sides.'} />
            </div>
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(10,11,8,0.68), rgba(10,11,8,0.08) 60%)', pointerEvents: 'none' }} />
            <div style={sx('position:absolute; left:' + padX + 'px; right:' + padX + 'px; bottom:' + (mob ? 24 : 34) + 'px; z-index:2;')}>
              <div style={sx(crumb.replace('cursor:pointer;', '') + 'color:rgba(255,255,255,0.8);')}><span onClick={ctx.preview && ctx.onShop ? (e) => { e.stopPropagation(); ctx.onShop(); } : undefined} style={{ cursor: 'pointer' }}>{tx('shop.crumb')}</span> <span style={{ opacity: 0.55 }}>/</span> {parentCrumb(0.55)}{col.n}</div>
              <div style={sx(headFont + 'font-size:' + (mob ? 30 : 44) + 'px; line-height:1.06; margin-top:8px; color:#FFFFFF;')}>{col.n}</div>
              <Editable secId="__sys:col" k="sub" value={cp.sub} style={'font-family:' + F.b + '; font-size:' + (mob ? 13 : 14.5) + 'px; color:rgba(255,255,255,0.85); margin-top:8px; max-width:520px;'} multiline preview={ctx.preview} />
              <div style={sx('font-family:' + F.b + '; font-size:12.5px; color:rgba(255,255,255,0.75); margin-top:8px;')}>{tx(cnt === 1 ? 'shop.pieces1' : 'shop.piecesN', { n: cnt })}</div>
            </div>
          </div>
        )}
      </Part>
      <FilterGrid ctx={ctx} products={cat.products} lockedCol={col.id} edit={edit} partPrefix="col" label="COLLECTION GRID — TEMPLATE" cols={cp.gridCols} bg={cp.gridBg} spKey={cp.gridSp} />
    </>
  );
}

const ALSO_LIST = { id: 'related', name: 'You may also like' };
// productTabs.js default tab names (siteText product.tab.<k>)
const TAB_NAMES = { desc: 'Description', specs: 'Specifications', guide: 'Size Guide', ship: 'Shipping & Returns', more: 'More' };

// Resolve the "You may also like" list from the also-config — rule-based
// (relative to the product being viewed) or hand-picked.
function pickAlso(also, bp, cat) {
  if ((also.src || 'rule') === 'manual') {
    return (also.picks || [])
      .map((id) => cat.products.find((q) => q.id === id))
      .filter((x) => x && !x.arch && x.id !== bp.id);
  }
  let list = liveProds(cat).filter((p) => p.id !== bp.id);
  const r = also.rule || 'best';
  if (r === 'best') list = list.slice().sort((a, b) => (a.rank || 999) - (b.rank || 999));
  else if (r === 'new') list = list.slice().sort((a, b) => ((b.isNew ? 1 : 0) - (a.isNew ? 1 : 0)) || ((a.rank || 999) - (b.rank || 999)));
  else if (r === 'sale') list = list.filter((x) => x.was);
  else if (r === 'samecol') list = list.filter((x) => x.col === bp.col);
  return list.slice(0, Math.max(2, Math.min(8, also.count || 4)));
}

// ── Goes well with: the merchant's add-ons, right under the buy button ──────
// (2026-11-14, owner: "put the add-ons close to add to cart … customer never
// miss"). Each add-on is a tick row. Before this product is in the bag a tick
// only marks it, and the buy button then adds this product and every ticked
// add-on in one press, showing their total. Once this product (at this size)
// is in the bag a tick adds the add-on at once, and unticking one that is in
// the bag takes it out. An add-on is its own bag line (`addOnOf` = this
// product), priced by the server's rule (../addOns.js). Nothing is ticked for
// the buyer.
// Looks (sys.prod.pair.v, 2026-11-14): 'list' rows with photo and reason (the
// default), 'compact' slim rows, 'tiles' photo tiles side by side, 'pills'
// chips with no photos. Box colour (sys.prod.pair.bg): 'card', 'tint' (the
// brand colour, faint) or 'base' (the page). Every look ticks the same way.
export const PAIR_LOOKS = ['list', 'compact', 'tiles', 'pills'];
const PAIR_BGS = ['card', 'tint', 'base'];

function Tick({ on, c, onPhoto }) {
  return (
    <div aria-hidden="true" style={sx('width:20px; height:20px; flex-shrink:0; border-radius:6px; border:1.5px solid ' + (on ? c.fg : (onPhoto ? c.bg : c.sub)) + '; background:' + (on ? c.fg : (onPhoto ? c.bg : 'transparent')) + '; color:' + c.bg + '; display:flex; align-items:center; justify-content:center;' + (onPhoto ? ' box-shadow:0 1px 4px rgba(0,0,0,0.18);' : ''))}>
      {on && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>}
    </div>
  );
}

function SizeChips({ ctx, a, c, cur, onSize, small }) {
  const { F, C } = ctx;
  const sizes = sizeList(a.p);
  if (!sizes.length) return null;
  return (
    <div style={{ display: 'flex', gap: small ? 5 : 6, marginTop: small ? 6 : 8, flexWrap: 'wrap' }}>
      {sizes.map((z) => (
        <div key={z} onClick={ctx.preview && sizeInStock(a.p, z) ? (e) => { e.stopPropagation(); onSize(a, z); } : undefined} style={sx('min-width:' + (small ? 28 : 32) + 'px; padding:' + (small ? '3px 6px' : '4px 8px') + '; text-align:center; border-radius:' + Math.min(C.rs, 8) + 'px; border:1.5px solid ' + (z === cur ? c.fg : c.line) + '; font-family:' + F.b + '; font-size:' + (small ? 11 : 11.5) + 'px; font-weight:700; cursor:pointer;' + (z === cur ? ' background:' + c.fg + '; color:' + c.bg + ';' : '') + (sizeInStock(a.p, z) ? '' : soldOutSize))}>{z}</div>
      ))}
    </div>
  );
}

function PairItem({ ctx, bp, a, c, on, line, cur, onSize, onToggle, look }) {
  const { F, C } = ctx;
  const tx = siteText(ctx.theme?.lang);
  const normal = priceFor(a.p, cur);
  const unit = togetherUnit(a, normal);
  const deal = unit < normal;
  const live = !!ctx.preview;
  const toggle = (e) => { e.stopPropagation(); onToggle(a); };
  const box = {
    role: 'checkbox', 'aria-checked': on, 'aria-label': a.p.n, tabIndex: live ? 0 : undefined,
    onClick: live ? toggle : undefined,
    onKeyDown: live ? (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } } : undefined,
  };
  const photo = (w, h, r) => (
    <div style={sx('width:' + w + '; height:' + h + '; flex-shrink:0; border-radius:' + r + 'px; overflow:hidden; background:' + c.bg + ';' + (h === 'auto' ? ' aspect-ratio:1/1;' : ''))}>
      {a.p.img ? <img src={ctx.optImg ? ctx.optImg(a.p.img, 360) : a.p.img} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : null}
    </div>
  );
  const font = (size, weight) => 'font-family:' + F.b + '; font-size:' + size + 'px; font-weight:' + weight + ';';
  const price = (size) => (
    <>
      <span style={sx(font(size, 800) + ' font-variant-numeric:tabular-nums;')}>{fmtPr(unit)}</span>
      {deal ? <span style={sx(font(size - 1.5, 500) + ' color:' + c.sub + '; text-decoration:line-through; font-variant-numeric:tabular-nums;')}>{fmtPr(normal)}</span> : null}
    </>
  );
  const inCart = line ? <span style={sx(font(11.5, 700) + ' color:' + c.fg + ';')}>{tx('product.inCart') + (line.size ? ' · ' + line.size : '')}</span> : null;

  if (look === 'pills') {
    return (
      <div {...box} style={sx('display:inline-flex; align-items:center; gap:7px; max-width:100%; padding:8px 13px; border-radius:' + C.btn + '; border:1.5px solid ' + (on ? c.fg : c.line) + '; background:' + (on ? c.fg : 'transparent') + '; color:' + (on ? c.bg : c.fg) + '; cursor:pointer;' + font(12.5, 700))}>
        {on
          ? <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M20 6L9 17l-5-5" /></svg>
          : <span aria-hidden="true" style={{ fontSize: 15, lineHeight: 1, marginTop: -1 }}>+</span>}
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{a.p.n}{line && line.size ? ' · ' + line.size : ''}</span>
        <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fmtPr(unit)}</span>
        {deal ? <span style={{ fontWeight: 500, fontSize: 11, opacity: 0.6, textDecoration: 'line-through', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{fmtPr(normal)}</span> : null}
      </div>
    );
  }
  if (look === 'tiles') {
    return (
      <div {...box} style={sx('position:relative; min-width:0; padding:8px; border-radius:' + Math.min(C.r, 12) + 'px; border:1.5px solid ' + (on ? c.fg : c.line) + '; cursor:pointer;')}>
        {photo('100%', 'auto', Math.min(C.rs, 8))}
        <div style={{ position: 'absolute', top: 14, left: 14 }}><Tick on={on} c={c} onPhoto /></div>
        <div style={sx(font(12.5, 700) + ' margin-top:8px; line-height:1.3; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;')}>{a.p.n}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>{price(12.5)}</div>
        {line ? <div style={{ marginTop: 4 }}>{inCart}</div> : <SizeChips ctx={ctx} a={a} c={c} cur={cur} onSize={onSize} small />}
      </div>
    );
  }
  if (look === 'compact') {
    return (
      <div {...box} style={sx('display:flex; gap:10px; align-items:center; padding:9px 14px; border-top:1px solid ' + c.line + '; cursor:pointer;')}>
        <Tick on={on} c={c} />
        {photo('34px', '34px', Math.min(C.rs, 6))}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={sx(font(13, 600) + ' flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;')}>{a.p.n}</span>
            {price(13)}
          </div>
          {line ? <div style={{ marginTop: 2 }}>{inCart}</div> : <SizeChips ctx={ctx} a={a} c={c} cur={cur} onSize={onSize} small />}
        </div>
      </div>
    );
  }
  return (
    <div {...box} style={sx('display:flex; gap:12px; align-items:center; padding:12px 14px; border-top:1px solid ' + c.line + '; cursor:pointer;')}>
      <Tick on={on} c={c} />
      {photo('48px', '60px', Math.min(C.rs, 8))}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={sx(font(13.5, 700) + ' overflow:hidden; text-overflow:ellipsis; white-space:nowrap;')}>{a.p.n}</div>
        {a.reason ? <div style={sx(font(12, 400) + ' color:' + c.sub + '; margin-top:2px; line-height:1.4;')}>{a.reason}</div> : null}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
          {price(13.5)}
          {deal ? <span style={sx(font(11.5, 400) + ' color:' + c.sub + ';')}>{tx('product.withThis', { name: bp.n.length > 22 ? tx('product.item') : bp.n })}</span> : null}
          {inCart}
        </div>
        {!line && <SizeChips ctx={ctx} a={a} c={c} cur={cur} onSize={onSize} />}
      </div>
    </div>
  );
}

// The block itself: heading, then the add-ons in the chosen look and box colour.
function PairBox({ ctx, pp, bp, pairs, cPd, look, bgKey, item }) {
  const { P, F, C, mob } = ctx;
  const c = bgKey === 'tint' ? co('tint', P) : cPd;
  const fill = bgKey === 'tint' ? c.bg : bgKey === 'base' ? 'transparent' : cPd.card;
  const cols = Math.max(1, Math.min(pairs.length, mob ? 2 : 3));
  // Chips have no room for sizes: a ticked chip that has sizes gets a size line under the chips.
  const sizeRows = look === 'pills' ? pairs.filter((a) => sizeList(a.p).length > 0 && item(a).on && !item(a).line) : [];
  return (
    <div style={sx('border:1px solid ' + c.line + '; border-radius:' + Math.min(C.r, 14) + 'px; background:' + fill + '; color:' + c.fg + '; overflow:hidden;')}>
      <div style={{ padding: '11px 14px 10px' }}>
        <Editable secId="__sys:prod" k="pairHead" value={pp.pairHead} style={'font-family:' + F.b + '; font-size:13.5px; font-weight:800;'} preview={ctx.preview} />
      </div>
      {pairs.length === 0 ? (
        <div style={sx('padding:0 14px 13px; font-family:' + F.b + '; font-size:12.5px; line-height:1.55; color:' + c.sub + ';')}>
          Your add-ons for this product show here, right under the button: buyers tick the ones they want and they go into the bag with it. Pair them on the product in your dashboard (Goes well with). Nothing paired yet, so buyers don’t see this.
        </div>
      ) : look === 'tiles' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + cols + ', minmax(0, 1fr))', gap: 10, padding: '0 14px 14px' }}>
          {pairs.map((a) => <PairItem key={a.id} ctx={ctx} bp={bp} a={a} c={c} look={look} {...item(a)} />)}
        </div>
      ) : look === 'pills' ? (
        <div style={{ padding: '0 14px 13px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {pairs.map((a) => <PairItem key={a.id} ctx={ctx} bp={bp} a={a} c={c} look={look} {...item(a)} />)}
          </div>
          {sizeRows.map((a) => (
            <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <span style={sx('font-family:' + F.b + '; font-size:12px; font-weight:700; color:' + c.sub + ';')}>{a.p.n}</span>
              <div style={{ marginTop: -6 }}><SizeChips ctx={ctx} a={a} c={c} cur={item(a).cur} onSize={item(a).onSize} small /></div>
            </div>
          ))}
        </div>
      ) : (
        pairs.map((a) => <PairItem key={a.id} ctx={ctx} bp={bp} a={a} c={c} look={look} {...item(a)} />)
      )}
    </div>
  );
}

// ── Product template (/p/<slug>) ────────────────────────────────────────────
/* Customer reviews (review after delivery): only what the merchant approved,
 * a short name, and "Verified purchase" — every one came from a real order.
 * Three levels, not stars: Loved it / Liked it (a "Problem" is never shown). */
const REVIEW_BADGE = { 3: 'product.review.3', 2: 'product.review.2' };
function ReviewsBlock({ reviews, ctx, c, headFont }) {
  const { F, C, mob } = ctx;
  const tx = siteText(ctx.theme?.lang);
  const loved = reviews.filter((r) => r.rating === 3).length;
  return (
    <div style={sx('border-top:1px solid ' + c.line + '; padding:' + (mob ? '28px 0 34px' : '40px 0 48px') + ';')}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <div style={sx(headFont + 'font-size:' + (mob ? 20 : 24) + 'px; line-height:1.15; color:' + c.fg + ';')}>{tx('product.reviewsHead')}</div>
        <div style={sx('font-family:' + F.b + '; font-size:13px; color:' + c.sub + ';')}>
          {tx(reviews.length === 1 ? 'product.reviews1' : 'product.reviewsN', { n: reviews.length })}{loved ? ' · ' + tx('product.loved', { n: loved }) : ''}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: mob ? '1fr' : 'repeat(2, 1fr)', gap: mob ? 12 : 16, marginTop: mob ? 16 : 22 }}>
        {reviews.map((r) => (
          <div key={r.id} style={sx('display:flex; gap:12px; padding:16px; border:1px solid ' + c.line + '; border-radius:' + Math.min(C.rs, 14) + 'px; background:' + (c.card || 'transparent') + ';')}>
            {r.photoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={ctx.optImg ? ctx.optImg(r.photoUrl, 160) : r.photoUrl} alt="" loading="lazy" decoding="async" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: Math.min(C.rs, 10), flexShrink: 0 }} />
            )}
            <div style={{ minWidth: 0 }}>
              <div style={sx('font-family:' + F.b + '; font-size:12px; font-weight:700; color:' + c.fg + ';')}>{tx(REVIEW_BADGE[r.rating] || REVIEW_BADGE[3])}</div>
              {r.text && <div style={sx('font-family:' + F.b + '; font-size:13.5px; line-height:1.6; color:' + c.fg + '; margin-top:6px; overflow-wrap:anywhere;')}>{r.text}</div>}
              <div style={sx('font-family:' + F.b + '; font-size:11.5px; color:' + c.sub + '; margin-top:8px;')}>
                {(r.name ? r.name + ' · ' : '') + tx('product.verified')}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Back in stock (dakio-api lib/restockWaits.js): where the buy button would
// be on a sold-out product, or after a tap on a sold-out size, the shopper
// leaves a mobile number and is told once when it is back (ctx.restockWait →
// POST /store/:slug/restock-waits). In the builder it shows as the shopper
// sees it, without sending.
function RestockAsk({ ctx, bp, size, cPd, tx, inputRef }) {
  const { F, C, mob } = ctx;
  const B = btnColors('base', ctx.P);
  const live = ctx.preview && typeof ctx.restockWait === 'function';
  const [phone, setPhone] = useState('');
  const [hp, setHp] = useState('');
  const [st, setSt] = useState({ busy: false, done: null, err: null });
  useEffect(() => { setSt({ busy: false, done: null, err: null }); }, [bp && bp.id, size]);
  const v = size ? variantFor(bp, size) : null;
  const head = size ? tx('restock.sizeOut', { size }) : tx('restock.allOut');
  const send = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!live || st.busy) return;
    if (!phone.trim()) return setSt({ busy: false, done: null, err: tx('restock.errPhone') });
    setSt({ busy: true, done: null, err: null });
    const r = await ctx.restockWait({ productId: bp.id, variantId: v ? v.id : null, phone, website: hp });
    if (r.ok) return setSt({ busy: false, done: r.already ? 'already' : 'done', err: null });
    setSt({ busy: false, done: null, err: r.field === 'phone' ? tx('restock.errPhone') : r.code === 'in_stock' ? tx('restock.inStock') : tx('restock.err') });
  };
  const box = 'margin-top:24px; padding:' + (mob ? '16px' : '18px 20px') + '; border-radius:' + Math.min(C.r || 14, 16) + 'px; border:1.5px solid ' + cPd.line + '; background:' + cPd.card + ';';
  const bell = <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>;
  if (st.done) {
    return (
      <div data-restock-done style={sx(box + 'display:flex; gap:10px; align-items:flex-start; font-family:' + F.b + '; font-size:14px; line-height:1.5; color:' + cPd.fg + ';')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }}><path d="M20 6L9 17l-5-5" /></svg>
        <span>{st.done === 'already' ? tx('restock.already') : tx('restock.done', { phone: phone.trim() })}</span>
      </div>
    );
  }
  return (
    <form data-restock onSubmit={send} noValidate onClick={(e) => e.stopPropagation()} style={sx(box)}>
      <div style={sx('display:flex; align-items:center; gap:8px; font-family:' + F.b + '; font-size:14px; font-weight:700; color:' + cPd.fg + ';')}>{bell}{head}</div>
      <div style={sx('font-family:' + F.b + '; font-size:12.5px; line-height:1.5; color:' + cPd.sub + '; margin-top:4px;')}>{tx('restock.note')}</div>
      <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
        <input ref={inputRef} value={phone} onChange={(e) => setPhone(e.target.value)} disabled={!live} inputMode="tel" autoComplete="tel" placeholder={tx('restock.phone')} aria-label={tx('restock.phone')}
          style={sx('flex:1 1 180px; min-width:0; padding:13px 16px; border-radius:' + C.btn + '; border:1.5px solid ' + cPd.line + '; background:' + cPd.bg + '; color:' + cPd.fg + '; font-family:' + F.b + '; font-size:14.5px; outline:none; box-sizing:border-box;')} />
        <input name="website" value={hp} onChange={(e) => setHp(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }} />
        <button type="submit" disabled={st.busy}
          style={sx('flex:1 1 180px; padding:14px 18px; border:none; border-radius:' + C.btn + '; background:' + B.bg + '; color:' + B.fg + '; font-family:' + F.b + '; font-weight:700; font-size:14px; line-height:1.25; cursor:' + (live ? 'pointer' : 'default') + ';' + (st.busy ? ' opacity:0.7;' : ''))}>
          {st.busy ? tx('form.sending') : tx('restock.btn')}
        </button>
      </div>
      {st.err ? <div role="alert" style={sx('font-family:' + F.b + '; font-size:13px; color:#B03A2E; margin-top:8px;')}>{st.err}</div> : null}
    </form>
  );
}

export function ProductPage({ ctx, sys, product, edit }) {
  const { P, F, C, mob, padX, cat } = ctx;
  const c = co('base', P);
  const B = btnColors('base', P);
  const tx = siteText(ctx.theme?.lang);
  const pp = sysPropsT(sys, 'prod', tx);
  const bp = product || liveProds(cat)[0] || cat.products[0];
  const [activeThumb, setActiveThumb] = useState(null);
  const [qty, setQtyN] = useState(1);
  const [selSize, setSelSize] = useState(null);
  // A sold-out size the shopper tapped: the buy button gives way to "Tell me when it's back" for it.
  const [wantSize, setWantSize] = useState(null);
  const restockRef = useRef(null);
  const [stickyOn, setStickyOn] = useState(false);
  const [activeTab, setActiveTab] = useState('desc');
  const [, setBagTick] = useState(0);
  // Goes well with: the add-ons ticked to go in with the next press of the
  // buy button, and the size picked on each add-on row (by add-on id).
  const [picked, setPicked] = useState({});
  const [pairSize, setPairSize] = useState({});
  const purchaseRef = useRef(null);
  const sizes = sizeList(bp);
  useEffect(() => { setActiveThumb(null); setQtyN(1); setSelSize(bp ? firstInStockSize(bp, sizeList(bp)) : null); setWantSize(null); setStickyOn(false); setPicked({}); setPairSize({}); }, [bp && bp.id]);
  // view_item at the preselected size's price, then the "You may also like" list.
  useEffect(() => {
    if (!bp || !ctx.trackItem) return;
    ctx.trackItem(bp, firstInStockSize(bp, sizeList(bp)));
    const also0 = { src: 'rule', rule: 'best', count: 4, picks: [], prices: true, bg: 'base', ...(pp.also || {}) };
    if (pp.alsoOn && ctx.trackList) ctx.trackList(ALSO_LIST, pickAlso(also0, bp, cat).filter((x) => x && !x.gone));
  }, [bp && bp.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Sticky add-to-cart bar: shows once the size/qty/buy controls scroll out of view.
  useEffect(() => {
    const node = purchaseRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([entry]) => setStickyOn(!entry.isIntersecting), { threshold: 0, rootMargin: '0px 0px -8px 0px' });
    io.observe(node);
    return () => io.disconnect();
  }, [bp && bp.id]);
  // While the sticky bar is up on the live site, the page's floating bubbles
  // (contact bubbles, Website chat) rise above it: they read --dk-bottom-bar.
  const stickyRef = useRef(null);
  useEffect(() => {
    if (!ctx.isPublic || typeof document === 'undefined') return undefined;
    const root = document.documentElement.style;
    root.setProperty('--dk-bottom-bar', stickyOn && stickyRef.current ? stickyRef.current.offsetHeight + 'px' : '0px');
    return () => root.removeProperty('--dk-bottom-bar');
  }, [stickyOn, ctx.isPublic]);
  // Re-render when the bag changes (e.g. this item added elsewhere) so the
  // buy button / sticky bar can reflect "already in cart".
  useEffect(() => {
    if (!ctx.storeSlug) return undefined;
    return onCartChange(() => setBagTick((t) => t + 1));
  }, [ctx.storeSlug]);
  // The gallery's big photos, fetched once the page has loaded so a tap on a
  // thumbnail shows its photo at once (gallery.js).
  const bigUrls = bp ? productPhotos(bp).map((u, i) => (ctx.assets || {})[photoSlotId('st-prod-' + bp.id, bp.id, i)] || (ctx.optImg ? ctx.optImg(u, 1200) : u)) : [];
  usePreload(bigUrls.length > 1 ? bigUrls : []);
  if (!bp) return null;
  const pd = { v: 'left', bg: 'base', stock: true, sizes: true, note: true, thumbs: true, thumbPos: 'bottom', ...(pp.pd || {}) };
  const cPd = co(pd.bg || 'base', P);
  const rightGallery = pd.v === 'right';
  const also = { src: 'rule', rule: 'best', count: 4, picks: [], prices: true, bg: 'base', ...(pp.also || {}) };
  const cAlso = co(also.bg || 'base', P);
  // Never preselect (or keep) a sold-out size — it would fail at checkout.
  const curSize = (selSize && sizeInStock(bp, selSize) ? selSize : null) || firstInStockSize(bp, sizes);
  const cartLine = ctx.storeSlug ? getCart(ctx.storeSlug).find((x) => x.pid === bp.id && !x.addOnOf && (x.size || null) === (curSize || null)) : null;
  const pairs = livePairs(bp);
  const col2 = cat.collections.find((x) => x.id === bp.col);
  const headFont = 'font-family:' + F.h + '; font-weight:' + F.hw + '; letter-spacing:' + F.ls + ';';
  const alsoList = pickAlso(also, bp, cat);
  // Tabs under the description — product content, store defaults, custom tabs.
  // Public page: only tabs with something to show. Builder: all, with hints.
  const tabs = resolveProductTabs(bp, pp, { builder: !ctx.preview });
  const shownTab = tabs.some((t) => t.key === activeTab) ? activeTab : (tabs[0] && tabs[0].key);
  const shown = tabs.find((t) => t.key === shownTab);
  // A tab still on its default name (productTabs.js) shows it in the site's language.
  const tabTitle = (t) => {
    const k = String(t.key).startsWith('c_') ? 'more' : t.key;
    return TAB_NAMES[k] && TAB_NAMES[k] === t.title ? tx('product.tab.' + k) : t.title;
  };
  const lbl = 'font-family:' + F.b + '; font-size:10.5px; font-weight:800; letter-spacing:1.4px; color:' + cPd.sub + '; margin-top:24px;';
  const buyable = bp.stock > 0 && !bp.arch && (sizes.length === 0 || !!curSize);
  // Back in stock: the whole product sold out, or a sold-out size picked.
  const wanted = wantSize && sizes.includes(wantSize) && !sizeInStock(bp, wantSize) ? wantSize : null;
  const askBack = !bp.arch && (bp.stock <= 0 || !!wanted);
  const shownSize = wanted || curSize;
  // Goes well with, under the buy button (PairBox). The block shows on the live
  // page only while this product can be bought; the builder always shows it.
  const bag = ctx.storeSlug ? getCart(ctx.storeSlug) : [];
  const pairLine = (a) => bag.find((l) => l.pid === a.id && l.addOnOf === bp.id) || null;
  const pairCur = (a) => {
    const z = pairSize[a.id];
    return (z && sizeInStock(a.p, z) ? z : null) || firstInStockSize(a.p, sizeList(a.p));
  };
  const pairOk = (a) => sizeList(a.p).length === 0 || !!pairCur(a);
  const pairsOn = !!pp.pairOn && (edit ? true : pairs.length > 0 && bp.stock > 0 && !bp.arch);
  const pairLook = { v: 'list', bg: 'card', ...(pp.pair || {}) };
  if (!PAIR_LOOKS.includes(pairLook.v)) pairLook.v = 'list';
  if (!PAIR_BGS.includes(pairLook.bg)) pairLook.bg = 'card';
  const pairItem = (a) => {
    const line = pairLine(a);
    return { line, on: !!line || (!cartLine && !!picked[a.id]), cur: line ? line.size : pairCur(a), onSize: sizePair, onToggle: togglePair };
  };
  const goWith = pairsOn && !cartLine ? pairs.filter((a) => picked[a.id] && !pairLine(a) && pairOk(a)) : [];
  const togglePair = (a) => {
    const line = pairLine(a);
    if (line) { if (ctx.setLineQty) ctx.setLineQty({ ...line, p: a.p }, 0); return; }
    if (cartLine && ctx.addToBag) { if (pairOk(a)) ctx.addToBag(a.p, 1, pairCur(a), bp.id); return; }
    setPicked((m) => ({ ...m, [a.id]: !m[a.id] }));
  };
  // Picking a size says "this one": before the product is in the bag it ticks the row too.
  const sizePair = (a, z) => {
    setPairSize((m) => ({ ...m, [a.id]: z }));
    if (!cartLine && !pairLine(a)) setPicked((m) => ({ ...m, [a.id]: true }));
  };
  // With add-ons ticked the button says how many go in and what they cost
  // together; the merchant's own button words stay, with the total after them.
  const buyWords = goWith.length
    ? (pp.btn === tx('product.btn') || pp.btn === SYS_DEFAULTS.prod.btn ? tx('product.addN', { n: qty + goWith.length }) : pp.btn)
      + ' · ' + fmtPr(buyTotal(priceFor(bp, curSize), qty, goWith.map((a) => togetherUnit(a, priceFor(a.p, pairCur(a))))))
    : null;
  const doBuy = () => {
    if (cartLine) { ctx.onCart ? ctx.onCart() : null; return; }
    if (ctx.addToBag) {
      ctx.addToBag(bp, qty, curSize);
      goWith.forEach((a) => ctx.addToBag(a.p, 1, pairCur(a), bp.id));
      setPicked({});
    } else if (ctx.onCart) ctx.onCart();
  };

  const mainSlotId = 'st-prod-' + bp.id;
  const thumbsLeft = pd.thumbPos === 'left' && !mob;
  const thumbBox = (on) => sx((thumbsLeft ? '' : 'flex:0 0 calc((100% - 24px) / 4); ') + 'aspect-ratio:1/1; border-radius:' + Math.min(C.rs, 10) + 'px; overflow:hidden; position:relative; background:' + cPd.card + '; cursor:pointer;' + (on ? ' outline:2px solid ' + cPd.fg + '; outline-offset:-2px;' : ''));

  // The product's own photos are the gallery when it has more than one
  // (productPhotos.js). Each photo keeps a slot of its own, so Studio can still
  // swap or crop it; the live site serves Cloudinary photos sized for the frame.
  const photos = productPhotos(bp);
  const ownGallery = photos.length > 1;
  const photoAt = Math.min(activeThumb || 0, photos.length - 1);
  const pimg = (u, w) => (ctx.optImg ? ctx.optImg(u, w) : u);
  const photoAssets = (w) => photos.reduce((m, u, i) => {
    const id = photoSlotId(mainSlotId, bp.id, i);
    m[id] = (ctx.assets || {})[id] || pimg(u, w);
    return m;
  }, { ...(ctx.assets || {}) });

  const bigAssets = ownGallery ? photoAssets(1200) : null;
  const smallAssets = ownGallery ? photoAssets(360) : null;
  const thumbSlotIds = [0, 1, 2].map((i) => 'st-pdpt-' + i);
  const altShown = !ownGallery && activeThumb !== null;
  const shownSlotId = ownGallery ? photoSlotId(mainSlotId, bp.id, photoAt) : (altShown ? thumbSlotIds[activeThumb] : mainSlotId);
  const shownAssets = ownGallery
    ? bigAssets
    : altShown
      ? (ctx.assets || {})
      : { ...(ctx.assets || {}), [mainSlotId]: (ctx.assets || {})[mainSlotId] || bp.img };

  // One tile per photo. A tap shows it in the big frame, on the live site and
  // in the builder alike (the builder still selects the page around it).
  // A mouse picks on press, not on release; a finger on tap (so a swipe along
  // the row never picks). Resting the pointer on a tile starts its big photo.
  const ownThumbsEl = ownGallery && pd.thumbs !== false && (
    <div style={{ display: 'flex', flexDirection: thumbsLeft ? 'column' : 'row', gap: 8, ...(thumbsLeft ? { width: 76, flexShrink: 0 } : { marginTop: 10, overflowX: 'auto' }) }}>
      {photos.map((u, i) => {
        const slot = photoSlotId(mainSlotId, bp.id, i);
        return (
          <div key={u + i} className="dk-gal-thumb" role="button" aria-label={(bp.n || '') + ' ' + (i + 1)} aria-pressed={photoAt === i}
            onPointerEnter={() => warm(bigAssets[slot])}
            onPointerDown={(e) => { if (e.pointerType === 'mouse' && e.button === 0) setActiveThumb(i); }}
            onClick={(e) => { if (ctx.preview) e.stopPropagation(); setActiveThumb(i); }}
            style={thumbBox(photoAt === i)}>
            <ImageSlot slotId={slot} assets={smallAssets} fit="contain" preview />
          </div>
        );
      })}
    </div>
  );

  // One photo or none: the template's shared alt-view slots. Preview/public
  // shows only the tiles that have a photo; an empty "upload here" placeholder
  // isn't something a customer can act on.
  const thumbIs = ownGallery ? [] : [0, 1, 2].filter((i) => !ctx.preview || !!(ctx.assets || {})['st-pdpt-' + i]);
  const thumbsEl = ownThumbsEl || (pd.thumbs !== false && thumbIs.length > 0 && (
    <div style={{ display: 'flex', flexDirection: thumbsLeft ? 'column' : 'row', gap: 8, ...(thumbsLeft ? { width: 76, flexShrink: 0 } : { marginTop: 10 }) }}>
      {thumbIs.map((i) => (
        <div
          key={i}
          onClick={ctx.preview ? (e) => { e.stopPropagation(); setActiveThumb(i); } : undefined}
          style={sx((thumbsLeft ? '' : 'flex:1; ') + 'aspect-ratio:1/1; border-radius:' + Math.min(C.rs, 10) + 'px; overflow:hidden; position:relative; background:' + cPd.card + ';' + (ctx.preview ? ' cursor:pointer;' : '') + (activeThumb === i ? ' outline:2px solid ' + cPd.fg + '; outline-offset:-2px;' : ''))}
        >
          <ImageSlot slotId={'st-pdpt-' + i} assets={ctx.assets || {}} fit="contain" placeholder="Alt view" preview={ctx.preview} hint="Any shape — the whole photo shows." />
        </div>
      ))}
    </div>
   ));

  const mainEl = (
    // A fixed 4:5 frame; the whole photo shows inside it, never cropped or zoomed (owner, 2026-12-14).
    <div style={sx('aspect-ratio:4/5; border-radius:' + C.r + 'px; overflow:hidden; position:relative; background:' + cPd.card + ';' + (ctx.shCard || '') + (thumbsLeft ? ' flex:1; min-width:0;' : ''))}>
      {ownGallery ? (
        // A new layer per photo: the small copy paints at once underneath and
        // the big one covers it when it arrives (gallery.js).
        <div key={shownSlotId} className="dk-gal-in" style={{ position: 'absolute', inset: 0, ...underlay(smallAssets[shownSlotId]) }}>
          <ImageSlot slotId={shownSlotId} assets={shownAssets} fit="contain" placeholder="Main product photo" preview={ctx.preview} aspect="4/5" hint="Any shape — the whole photo shows inside the 4:5 frame." />
        </div>
      ) : (
      <ImageSlot slotId={shownSlotId} assets={shownAssets} fit="contain" placeholder={altShown ? 'Alt view' : 'Main product photo'} preview={ctx.preview} aspect={altShown ? '1/1' : '4/5'} hint="Any shape — the whole photo shows inside the frame." />
      )}
    </div>
  );

  const galleryBlock = (
    <div key="gallery" style={{ minWidth: 0 }}>
      {ownGallery && <style>{GALLERY_CSS}</style>}
      {thumbsLeft ? (
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          {thumbsEl}
          {mainEl}
        </div>
      ) : (
        <>
          {mainEl}
          {thumbsEl}
        </>
      )}
    </div>
  );

  const detailsBlock = (
    <div key="details" style={{ minWidth: 0 }}>
      <RichContentStyles />
      <Editable secId={'__cat:' + bp.id} k="n" value={bp.n} style={headFont + 'font-size:' + (mob ? 30 : 40) + 'px; line-height:1.08; min-width:0; overflow-wrap:break-word;'} preview={ctx.preview} />
      {bp.sku && (
        <div style={sx('font-family:' + F.b + '; font-size:11.5px; color:' + cPd.sub + '; margin-top:6px;')}>{tx('product.sku', { sku: bp.sku })}</div>
      )}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginTop: 12 }}>
        <Editable secId={'__cat:' + bp.id} k="pr" value={fmtPr(ctx.isPublic ? priceFor(bp, curSize) : bp.pr)} style={'font-family:' + F.b + '; font-size:' + (mob ? 20 : 23) + 'px; font-weight:800; font-variant-numeric:tabular-nums;'} preview={ctx.preview} tag="span" />
        {bp.was ? <div style={sx('font-family:' + F.b + '; font-size:' + (mob ? 14 : 15) + 'px; color:' + cPd.sub + '; text-decoration:line-through; font-variant-numeric:tabular-nums;')}>{fmtPr(bp.was)}</div> : null}
      </div>
      {/* "Only N left" is the whole product (every size added up), as the
          Products list counts it; each size's own count sits under its chip. */}
      {pd.stock !== false && (bp.arch || bp.stock <= 3) && (
        <div style={sx('margin-top:12px; font-family:' + F.b + '; font-size:12px; font-weight:700; color:' + ((bp.arch || bp.stock === 0) ? '#B03A2E' : '#B07A2A') + ';')}>
          {/* The builder's hints are for the merchant; a shopper reads "Sold out" in the site's language. */}
          {bp.arch ? 'Hidden from your store — unhide it in Catalog' : bp.stock <= 0 ? (ctx.preview ? tx('product.soldOut') : 'Sold out — restock in Catalog to sell') : tx('product.onlyLeft', { n: bp.stock })}
        </div>
      )}
      {/* Warranty (dakio-api lib/warranty.js): how long and what kind, from delivery, and what it covers. */}
      {bp.warranty && (
        <div style={sx('display:flex; align-items:flex-start; gap:8px; margin-top:12px; font-family:' + F.b + '; font-size:' + (mob ? 12.5 : 13) + 'px; line-height:1.45; color:' + cPd.fg + ';')}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="M9 12l2 2 4-4" /></svg>
          <div>
            <span style={{ fontWeight: 700 }}>{tx('product.warranty.' + bp.warranty.type, { len: tx('product.warranty.' + bp.warranty.unit, { n: bp.warranty.value }) })}</span>
            <span style={sx('color:' + cPd.sub + ';')}>{' · ' + tx('product.warranty.from')}</span>
            {bp.warranty.note ? <div style={sx('color:' + cPd.sub + '; font-size:' + (mob ? 12 : 12.5) + 'px; margin-top:2px;')}>{bp.warranty.note}</div> : null}
          </div>
        </div>
      )}
      {/* Teaser beside the price: the rich short description, else the first
          words of the description. The hint shows only in the builder. */}
      {bp.shortDesc || shortDesc(bp.desc)
        ? <div style={sx('font-size:' + (mob ? 13.5 : 14.5) + 'px; margin-top:16px;')}>
            <RichContent html={bp.shortDesc || shortDesc(bp.desc)} ctx={ctx} c={cPd} compact />
          </div>
        : !ctx.preview && <div style={sx('font-family:' + F.b + '; font-size:' + (mob ? 13.5 : 14.5) + 'px; line-height:1.7; color:' + cPd.sub + '; margin-top:16px; opacity:0.6;')}>Add a description in the product editor — fabric, fit, care.</div>}
      {pd.sizes !== false && sizes.length > 0 && (
        <>
          <div style={sx(lbl)}>{tx('product.size')}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            {sizes.map((z) => {
              const chip = <div key={z} title={sizeInStock(bp, z) ? undefined : tx('product.soldOut')} onClick={ctx.preview ? (e) => { e.stopPropagation(); if (sizeInStock(bp, z)) { setSelSize(z); setWantSize(null); } else if (ctx.restockWait) setWantSize(z); } : undefined} style={sx('min-width:44px; padding:10px 0; text-align:center; border-radius:' + Math.min(C.rs, 12) + 'px; border:1.5px ' + (z === wanted ? 'dashed' : 'solid') + ' ' + (z === shownSize ? cPd.fg : cPd.line) + '; font-family:' + F.b + '; font-size:13px; font-weight:700; cursor:pointer;' + (z === shownSize && z !== wanted ? ' background:' + cPd.fg + '; color:' + cPd.bg + ';' : '') + (sizeInStock(bp, z) ? '' : soldOutSize + (ctx.restockWait ? ' cursor:pointer;' : '') + (z === wanted ? ' opacity:0.8;' : '')))}>{z}</div>;
              // "Stock by size" (off by default): each size's own count under its
              // chip. Only a size with a variant row has a count of its own.
              const v = pd.sizeStock === true ? variantFor(bp, z) : null;
              if (!v) return chip;
              return (
                <div key={z} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                  {chip}
                  <div style={sx('font-family:' + F.b + '; font-size:11px; font-weight:600; font-variant-numeric:tabular-nums; color:' + (v.stock > 0 ? cPd.sub : '#B03A2E') + ';')}>
                    {v.stock > 0 ? tx('product.sizeLeft', { n: v.stock }) : tx('product.soldOut')}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
      <div ref={purchaseRef}>
      {askBack ? <RestockAsk ctx={ctx} bp={bp} size={wanted} cPd={cPd} tx={tx} inputRef={restockRef} /> : (
      <div style={{ display: 'flex', gap: 10, marginTop: 24, alignItems: 'stretch' }}>
        <div style={sx('display:flex; align-items:center; gap:14px; padding:0 16px; border-radius:' + C.btn + '; border:1.5px solid ' + cPd.line + '; font-family:' + F.b + '; font-size:14px; user-select:none;')}>
          <span onClick={ctx.preview ? (e) => { e.stopPropagation(); setQtyN((n) => Math.max(1, n - 1)); } : undefined} style={{ cursor: 'pointer' }}>−</span>
          <span style={{ fontWeight: 800 }}>{qty}</span>
          <span onClick={ctx.preview ? (e) => { e.stopPropagation(); setQtyN((n) => n + 1); } : undefined} style={{ cursor: 'pointer' }}>+</span>
        </div>
        <div
          onClick={ctx.preview && buyable ? (ev) => { ev.stopPropagation(); doBuy(); } : ctx.preview && ctx.onCart && bp.stock > 0 ? (ev) => { ev.stopPropagation(); ctx.onCart(); } : undefined}
          style={sx('flex:1; display:flex; align-items:center; justify-content:center; padding:15px 20px; border-radius:' + C.btn + '; background:' + B.bg + '; color:' + B.fg + '; font-family:' + F.b + '; font-weight:700; font-size:14.5px; cursor:pointer; white-space:nowrap;' + ((bp.stock === 0 || bp.arch) ? ' opacity:0.45;' : ''))}
        >
          {cartLine
            ? <span>{tx('product.viewCart')}{cartLine.qty > 1 ? ' (' + cartLine.qty + ')' : ''}</span>
            : buyWords
              ? <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.25 }}>{buyWords}</span>
              : <Editable secId="__sys:prod" k="btn" value={pp.btn} style={''} preview={ctx.preview} tag="span" />}
        </div>
      </div>
      )}
      </div>
      {pairsOn && (
        <Part id="prod-pair" label="GOES WELL WITH · TEMPLATE" edit={edit} style={{ marginTop: 14 }} labelRight>
          <PairBox ctx={ctx} pp={pp} bp={bp} pairs={pairs} cPd={cPd} look={pairLook.v} bgKey={pairLook.bg} item={pairItem} />
        </Part>
      )}
      {!pp.pairOn && edit && (
        <div
          onClick={(e) => { e.stopPropagation(); edit.onSysProp && edit.onSysProp('prod', 'pairOn', true); }}
          style={{ marginTop: 14, padding: '9px 14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, border: '1.5px dashed rgba(128,128,128,0.3)', borderRadius: 10, opacity: 0.55, cursor: 'pointer', fontSize: 12, fontWeight: 600, fontFamily: "'Hanken Grotesk',sans-serif" }}
        >
          Goes well with is hidden · click to show
        </div>
      )}
      {pd.note !== false && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 20px', marginTop: 14 }}>
          <div style={sx('display:flex; align-items:center; gap:8px; font-family:' + F.b + '; font-size:12.5px; color:' + cPd.sub + ';')}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M20 6L9 17l-5-5" /></svg>
            <Editable secId="__sys:prod" k="note" value={pp.note} style={''} preview={ctx.preview} tag="span" />
          </div>
          <div style={sx('display:flex; align-items:center; gap:8px; font-family:' + F.b + '; font-size:12.5px; color:' + cPd.sub + ';')}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M20 6L9 17l-5-5" /></svg>
            {tx('product.returns')}
          </div>
          <div style={sx('display:flex; align-items:center; gap:8px; font-family:' + F.b + '; font-size:12.5px; color:' + cPd.sub + ';')}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M20 6L9 17l-5-5" /></svg>
            {tx('product.payLine')}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      <Part id="prod-main" label="PRODUCT DETAIL — TEMPLATE" edit={edit}>
        <div style={sx('padding:' + (mob ? 26 : 44) + 'px max(' + padX + 'px, calc((100% - 1120px)/2)) ' + (mob ? 40 : 64) + 'px; background:' + cPd.bg + '; color:' + cPd.fg + ';')}>
          <div style={sx('font-family:' + F.b + '; font-size:12px; color:' + cPd.sub + '; margin-bottom:' + (mob ? 16 : 24) + 'px; display:flex; gap:7px; flex-wrap:wrap;')}>
            <span onClick={ctx.preview && ctx.onShop ? (e) => { e.stopPropagation(); ctx.onShop(); } : undefined} style={{ cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 }}>{tx('shop.crumb')}</span>
            <span style={{ opacity: 0.5 }}>/</span>
            {col2 && (
              <>
                <span onClick={ctx.preview && ctx.onCollection ? (e) => { e.stopPropagation(); ctx.onCollection(col2); } : undefined} style={{ cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 }}>{col2.n}</span>
                <span style={{ opacity: 0.5 }}>/</span>
              </>
            )}
            <span>{bp.n}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: mob ? '1fr' : (rightGallery ? '0.98fr 1.02fr' : '1.02fr 0.98fr'), gap: mob ? 26 : 64, alignItems: 'start' }}>
            {!mob && rightGallery ? [detailsBlock, galleryBlock] : [galleryBlock, detailsBlock]}
          </div>
          {tabs.length > 0 && (
          <div style={sx('margin-top:' + (mob ? 34 : 50) + 'px; border-top:1px solid ' + cPd.line + ';')}>
            <div style={{ display: 'flex', gap: mob ? 14 : 28, flexWrap: 'wrap', marginTop: mob ? 18 : 24 }}>
              {tabs.map((t) => (
                <div
                  key={t.key}
                  onClick={(e) => { e.stopPropagation(); setActiveTab(t.key); }}
                  style={sx('padding-bottom:10px; font-family:' + F.b + '; font-size:' + (mob ? 12.5 : 13.5) + 'px; font-weight:700; cursor:pointer; white-space:nowrap;' + (shownTab === t.key ? ' color:' + cPd.fg + '; border-bottom:2px solid ' + cPd.fg + ';' : ' color:' + cPd.sub + '; border-bottom:2px solid transparent;') + (t.source === 'none' ? ' opacity:0.5;' : ''))}
                >
                  {tabTitle(t)}
                </div>
              ))}
            </div>
            <div style={sx('max-width:760px; margin-top:' + (mob ? 18 : 24) + 'px; padding-bottom:' + (mob ? 30 : 44) + 'px; font-size:' + (mob ? 13 : 13.5) + 'px;')}>
              {shown && shown.source !== 'none'
                ? <RichContent html={shown.html} ctx={ctx} c={cPd} />
                : shown && (
                  <div style={sx('font-family:' + F.b + '; line-height:1.75; color:' + cPd.sub + '; opacity:0.6;')}>
                    {shown.key === 'desc'
                      ? 'Empty on this product — write the description in the product editor.'
                      : 'Empty on this product — add it in the product editor, or set a store default in this template (Product detail → Product tabs).'}
                  </div>
                )}
            </div>
          </div>
          )}
          {Array.isArray(bp.reviews) && bp.reviews.length > 0 && <ReviewsBlock reviews={bp.reviews} ctx={ctx} c={cPd} headFont={headFont} />}
        </div>
      </Part>
      {!pp.alsoOn && edit && (
        <div
          onClick={(e) => { e.stopPropagation(); edit.onSysProp && edit.onSysProp('prod', 'alsoOn', true); }}
          style={{ padding: '10px 20px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, borderTop: '1.5px dashed rgba(128,128,128,0.3)', borderBottom: '1.5px dashed rgba(128,128,128,0.3)', opacity: 0.55, cursor: 'pointer', fontSize: 12, fontWeight: 600, fontFamily: "'Hanken Grotesk',sans-serif" }}
        >
          You may also like is hidden — click to show
        </div>
      )}
      {pp.alsoOn && alsoList.length > 0 && (
        <Part id="prod-also" label="YOU MAY ALSO LIKE — TEMPLATE" edit={edit}>
          <div style={sx('padding:' + (mob ? 36 : 56) + 'px max(' + padX + 'px, calc((100% - 1120px)/2)); background:' + cAlso.bg + '; color:' + cAlso.fg + '; border-top:1px solid ' + cAlso.line + ';')}>
            <Editable secId="__sys:prod" k="alsoHead" value={pp.alsoHead} style={headFont + 'font-size:' + (mob ? 22 : 28) + 'px; line-height:1.12;'} preview={ctx.preview} />
            <div style={{ marginTop: 26, display: 'grid', gridTemplateColumns: 'repeat(' + (mob ? 2 : 4) + ',1fr)', gap: mob ? '18px 14px' : '30px 20px' }}>
              {alsoList.map((pr, i) => <ProductCard key={pr.id} pr={pr} ctx={ctx} c={cAlso} showPrice={also.prices !== false} onClick={ctx.onProduct ? (p2) => { if (ctx.trackSelect) ctx.trackSelect(ALSO_LIST, p2, i); ctx.onProduct(p2); } : undefined} />)}
            </div>
          </div>
        </Part>
      )}
      {ctx.preview && (
        <div
          ref={stickyRef}
          style={sx('position:fixed; left:0; right:0; bottom:0; z-index:60; transform:translateY(' + (stickyOn ? '0' : '110%') + '); transition:transform .28s cubic-bezier(.16,1,.3,1); background:' + cPd.card + '; border-top:1px solid ' + cPd.line + '; box-shadow:0 -12px 30px rgba(15,16,10,0.14);')}
          aria-hidden={!stickyOn}
        >
          <div style={sx('display:flex; align-items:center; gap:14px; padding:' + (mob ? '10px 16px' : '12px max(' + padX + 'px, calc((100% - 1120px)/2))') + ';')}>
            {!mob && (
              <div style={sx('width:44px; height:54px; flex-shrink:0; border-radius:' + Math.min(C.rs, 10) + 'px; overflow:hidden; position:relative; background:' + cPd.bg + ';')}>
                <ImageSlot slotId={mainSlotId} assets={{ ...(ctx.assets || {}), [mainSlotId]: (ctx.assets || {})[mainSlotId] || bp.img }} fit="cover" placeholder="" preview />
              </div>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={sx('font-family:' + F.b + '; font-size:13.5px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;')}>{bp.n}</div>
              <div style={sx('font-family:' + F.b + '; font-size:12px; color:' + cPd.sub + '; margin-top:2px;')}>
                {fmtPr(bp.pr)}{shownSize ? ' · ' + shownSize : ''}{askBack ? ' · ' + tx('product.soldOut') : cartLine ? ' · ' + tx('product.inCart') : ''}
              </div>
            </div>
            <div
              onClick={askBack ? (ev) => { ev.stopPropagation(); if (purchaseRef.current) purchaseRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => restockRef.current && restockRef.current.focus(), 350); } : buyable ? (ev) => { ev.stopPropagation(); doBuy(); } : undefined}
              style={sx('flex-shrink:0; display:flex; align-items:center; gap:8px; padding:' + (mob ? '11px 18px' : '13px 24px') + '; border-radius:' + C.btn + '; background:' + B.bg + '; color:' + B.fg + '; font-family:' + F.b + '; font-weight:700; font-size:13.5px; cursor:pointer; white-space:nowrap;' + (!buyable && !askBack ? ' opacity:0.45;' : ''))}
            >
              {askBack ? tx('restock.btn') : cartLine ? tx('product.viewCart') + (cartLine.qty > 1 ? ' (' + cartLine.qty + ')' : '') : (buyWords || pp.btn)}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
