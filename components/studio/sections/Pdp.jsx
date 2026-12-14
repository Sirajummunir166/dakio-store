'use client';
import { useEffect, useState } from 'react';
import { baseStyles, sx } from '../theme';
import Editable from '../Editable';
import ImageSlot from '../ImageSlot';
import { fmtPr } from '../catalog';
import { sizeList } from '../system/SystemPages';
import { sizeInStock, firstInStockSize, priceFor, soldOutSize, variantFor } from '../variants';
import { siteText } from '../siteText';
import { productPhotos, photoSlotId } from '../productPhotos';
import { usePreload, warm, underlay, GALLERY_CSS } from '../gallery';

// Product detail — bound to ONE real catalog product (props.pid). Name, price
// and compare-at render from the catalog; editing them on the canvas edits the
// actual product (Editable secId "__cat:{pid}" routes to a catalog write in the
// chrome). Sold-out / low-stock / hidden states show honest inline hints.
export default function Pdp({ sec, ctx }) {
  const s = baseStyles(sec, ctx);
  const { c, B } = s;
  const { F, C, mob, preview, assets, cat, isPublic } = ctx;
  const p = sec.props;
  const tx = siteText(ctx.theme?.lang);

  const bp = cat.products.find((x) => x.id === p.pid) || cat.products[0];
  const [sel, setSel] = useState(null);
  const [open, setOpen] = useState({});
  const [activeThumb, setActiveThumb] = useState(null);
  const [mainShape, setMainShape] = useState(null); // the main photo's width / height
  useEffect(() => { setActiveThumb(null); }, [bp && bp.id]);
  // The gallery's big photos, fetched once the page has loaded (gallery.js).
  const bigUrls = bp ? productPhotos(bp).map((u, i) => (assets || {})[photoSlotId('st-pdp-' + bp.id, bp.id, i)] || (ctx.optImg ? ctx.optImg(u, 1200) : u)) : [];
  usePreload(bigUrls.length > 1 ? bigUrls : []);
  if (!bp) return null; // empty catalog — nothing honest to render

  const soldOrHidden = bp.stock === 0 || bp.arch;

  const pdpGrid = 'display:grid; grid-template-columns:' + (mob ? '1fr' : '1.02fr 0.98fr') + '; gap:' + (mob ? 26 : 64) + 'px; align-items:start;';
  // The main photo in its own shape, whole (owner, 2026-12-14). Square until it loads.
  const pdpMain = 'aspect-ratio:' + (mainShape || 1) + '; border-radius:' + C.r + 'px; overflow:hidden; position:relative; background:' + c.card + ';';
  const pdpThumb = (on) => 'aspect-ratio:1/1; border-radius:' + C.rs + 'px; overflow:hidden; position:relative; background:' + c.card + '; cursor:pointer;' + (on ? ' outline:2px solid ' + c.fg + '; outline-offset:-2px;' : '');
  const pdpName = s.headFont + 'font-size:' + (mob ? 30 : 40) + 'px; line-height:1.08; min-width:0; overflow-wrap:break-word;';
  const pdpPrice = 'font-family:' + F.b + '; font-size:' + (mob ? 20 : 23) + 'px; font-weight:800; font-variant-numeric:tabular-nums;';
  const pdpWas = 'font-family:' + F.b + '; font-size:' + (mob ? 14 : 15) + 'px; color:' + c.sub + '; text-decoration:line-through; font-variant-numeric:tabular-nums;';
  const pdpStock = 'margin-top:12px; font-family:' + F.b + '; font-size:12px; font-weight:700; color:' + (soldOrHidden ? '#B03A2E' : '#B07A2A') + ';';
  const pdpDesc = 'font-family:' + F.b + '; font-size:' + (mob ? 13.5 : 14.5) + 'px; line-height:1.7; color:' + c.sub + '; margin-top:16px; white-space:pre-wrap;';
  const pdpLbl = 'font-family:' + F.b + '; font-size:10.5px; font-weight:800; letter-spacing:1.4px; color:' + c.sub + '; margin-top:24px;';
  const sizes = sizeList(bp);
  // Never preselect (or keep) a sold-out size — it would fail at checkout.
  const curSize = (sel && sizeInStock(bp, sel) ? sel : null) || firstInStockSize(bp, sizes);
  // "Only N left" is the whole product (every size added up), as the Products
  // list counts it; each size's own count sits under its chip.
  const stockOn = !isPublic && (!!bp.arch || bp.stock <= 3);
  const stockTxt = bp.arch
    ? 'Hidden from your store — unhide it in Catalog'
    : (bp.stock === 0 ? 'Sold out — restock in Catalog to sell' : 'Only ' + bp.stock + ' left in stock');
  const pubStockOn = isPublic && bp.stock > 0 && bp.stock <= 3;
  const sizeStyle = (on) => 'min-width:44px; padding:10px 0; text-align:center; border-radius:' + Math.min(C.rs, 12) + 'px; border:1.5px solid ' + (on ? c.fg : c.line) + '; font-family:' + F.b + '; font-size:13px; font-weight:700; cursor:pointer;' + (on ? ' background:' + c.fg + '; color:' + c.bg + ';' : '');
  const qtyBox = 'display:flex; align-items:center; gap:14px; padding:0 16px; border-radius:' + C.btn + '; border:1.5px solid ' + c.line + '; font-family:' + F.b + '; font-size:14px; user-select:none; cursor:pointer;';
  const pdpBtn = 'flex:1; display:flex; align-items:center; justify-content:center; padding:15px 20px; border-radius:' + C.btn + '; background:' + B.bg + '; color:' + B.fg + '; font-family:' + F.b + '; font-weight:700; font-size:14.5px; cursor:pointer; white-space:nowrap;' + (soldOrHidden ? ' opacity:0.45;' : '');
  const pdpNote = 'margin-top:14px; display:flex; align-items:center; gap:8px; font-family:' + F.b + '; font-size:12.5px; color:' + c.sub + ';';
  const pdpRows = 'margin-top:26px; border-top:1px solid ' + c.line + ';';
  const pdpRow = 'padding:15px 2px; border-bottom:1px solid ' + c.line + '; display:flex; align-items:center; justify-content:space-between; font-family:' + F.b + '; font-size:13.5px; font-weight:700; cursor:pointer;';
  const pdpRowBody = 'padding:0 2px 16px; font-family:' + F.b + '; font-size:13px; line-height:1.65; color:' + c.sub + '; white-space:pre-wrap;';
  const chevStyle = (on) => 'display:flex; color:' + c.sub + '; transition:transform .2s ease; transform:rotate(' + (on ? 180 : 0) + 'deg); flex-shrink:0;';

  const catId = '__cat:' + bp.id;
  const mainSlot = 'st-pdp-' + bp.id;
  const thumbSlots = [0, 1, 2].map((ti) => 'st-pdpt-' + ti);
  // A removed alt view falls back to the main photo instead of an empty frame.
  const altOn = activeThumb !== null && !!assets[thumbSlots[activeThumb]];
  const shownSlot = altOn ? thumbSlots[activeThumb] : mainSlot;
  const thumbsLeft = p.thumbPos === 'left' && !mob;

  const chev = (on) => (
    <div style={sx(chevStyle(on))}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
    </div>
  );

  const buy = preview && ctx.addToBag && !soldOrHidden && (sizes.length === 0 || curSize)
    ? (e) => { e.stopPropagation(); ctx.addToBag(bp, 1, curSize); }
    : preview && ctx.onCart && !soldOrHidden
      ? (e) => { e.stopPropagation(); ctx.onCart(); }
      : undefined;

  return (
    <div style={sx(s.pad)}>
      <div style={sx(pdpGrid)}>
        <div style={{ minWidth: 0 }}>
          {(() => {
            // The product's own photos are the gallery when it has more than one
            // (productPhotos.js); the shared alt-view slots are the fallback.
            const photos = productPhotos(bp);
            if (photos.length > 1) {
              const at = Math.min(activeThumb || 0, photos.length - 1);
              const pa = (w) => photos.reduce((m, u, i) => {
                const id = photoSlotId(mainSlot, bp.id, i);
                m[id] = assets[id] || (ctx.optImg ? ctx.optImg(u, w) : u);
                return m;
              }, { ...assets });
              const bigA = pa(1200);
              const small = pa(360);
              const shown = photoSlotId(mainSlot, bp.id, at);
              // A new layer per photo: the small copy paints at once, the big
              // one covers it when it arrives (gallery.js).
              const big = (
                <div style={sx(pdpMain + (thumbsLeft ? ' flex:1; min-width:0;' : ''))}>
                  <div key={shown} className="dk-gal-in" style={{ position: 'absolute', inset: 0, ...underlay(small[shown]) }}>
                    <ImageSlot slotId={shown} assets={bigA} placeholder="Main product photo" fit="contain" preview={preview} hint="Any shape — the whole photo shows." onShape={setMainShape} />
                  </div>
                </div>
              );
              const row = (
                <div style={{ display: 'flex', flexDirection: thumbsLeft ? 'column' : 'row', gap: 10, ...(thumbsLeft ? { width: 76, flexShrink: 0 } : { marginTop: 10, overflowX: 'auto' }) }}>
                  {photos.map((u, i) => {
                    const slot = photoSlotId(mainSlot, bp.id, i);
                    return (
                      <div key={u + i} className="dk-gal-thumb" role="button" aria-label={(bp.n || '') + ' ' + (i + 1)} aria-pressed={at === i}
                        onPointerEnter={() => warm(bigA[slot])}
                        onPointerDown={(e) => { if (e.pointerType === 'mouse' && e.button === 0) setActiveThumb(i); }}
                        onClick={(e) => { if (preview) e.stopPropagation(); setActiveThumb(i); }}
                        style={sx((thumbsLeft ? '' : 'flex:0 0 calc((100% - 30px) / 4); ') + pdpThumb(at === i))}>
                        <ImageSlot slotId={slot} assets={small} fit="contain" preview />
                      </div>
                    );
                  })}
                </div>
              );
              return (
                <>
                  <style>{GALLERY_CSS}</style>
                  {thumbsLeft
                    ? <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>{row}{big}</div>
                    : <>{big}{row}</>}
                </>
              );
            }
            const mainImg = (
              <div style={sx(pdpMain + (thumbsLeft ? ' flex:1; min-width:0;' : ''))}>
                {!altOn && !assets[mainSlot] && bp.img
                  ? <img src={ctx.optImg ? ctx.optImg(bp.img) : bp.img} alt={bp.n} loading={ctx.lazyImgs ? 'lazy' : undefined} onLoad={(e) => setMainShape(e.target.naturalWidth / e.target.naturalHeight)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
                  : <ImageSlot slotId={shownSlot} assets={assets} placeholder={altOn ? 'Alt view' : 'Main product photo'} fit="contain" preview={preview} hint={altOn ? 'Alt view' : 'Any shape — the whole photo shows.'} onShape={setMainShape} />}
              </div>
            );
            // In preview/public, an empty alt-view slot has nothing for a customer to
            // click "upload" on — only show tiles that actually have a photo. In the
            // builder's edit mode, keep all 3 visible so the merchant can add one.
            const thumbTi = [0, 1, 2].filter((ti) => !preview || !!assets['st-pdpt-' + ti]);
            const thumbs = thumbTi.length > 0 && (
              <div style={{ display: 'flex', flexDirection: thumbsLeft ? 'column' : 'row', gap: 10, ...(thumbsLeft ? { width: 76, flexShrink: 0 } : { marginTop: 10 }) }}>
                {thumbTi.map((ti) => (
                  <div key={ti} onClick={preview ? (e) => { e.stopPropagation(); setActiveThumb(ti); } : undefined} style={sx((thumbsLeft ? '' : 'flex:0 0 calc((100% - 20px) / 3); min-width:0; ') + pdpThumb(altOn && activeThumb === ti))}>
                    {/* contain: the whole photo shows, never cropped, whatever its shape */}
                    <ImageSlot slotId={'st-pdpt-' + ti} assets={assets} placeholder="Alt view" fit="contain" preview={preview} aspect="1/1" hint="Any shape — the full photo shows." removable />
                  </div>
                ))}
              </div>
            );
            return thumbsLeft
              ? <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>{thumbs}{mainImg}</div>
              : <>{mainImg}{thumbs}</>;
          })()}
        </div>
        <div style={{ minWidth: 0 }}>
          <Editable secId={catId} k="n" value={bp.n} style={pdpName} preview={preview} />
          <div style={sx('display:flex; align-items:baseline; gap:12px; margin-top:12px;')}>
            <Editable secId={catId} k="pr" value={fmtPr(isPublic ? priceFor(bp, curSize) : bp.pr)} style={pdpPrice} preview={preview} />
            <Editable secId={catId} k="was" value={bp.was ? fmtPr(bp.was) : ''} style={pdpWas} preview={preview} />
          </div>
          {(stockOn || pubStockOn) && <div style={sx(pdpStock)}>{isPublic ? tx('product.onlyLeft', { n: bp.stock }) : stockTxt}</div>}
          <Editable secId={sec.id} k="desc" value={p.desc} style={pdpDesc} multiline preview={preview} />
          {sizes.length > 0 && (
            <>
              <div style={sx(pdpLbl)}>{tx('product.size')}</div>
              <div style={sx('display:flex; gap:8px; margin-top:10px; flex-wrap:wrap;')}>
                {sizes.map((z) => {
                  const chip = <div key={z} title={sizeInStock(bp, z) ? undefined : tx('product.soldOut')} onClick={preview && sizeInStock(bp, z) ? (e) => { e.stopPropagation(); setSel(z); } : undefined} style={sx(sizeStyle(z === curSize) + (sizeInStock(bp, z) ? '' : soldOutSize))}>{z}</div>;
                  // "Stock by size", as on the product page (the template's switch, ctx.sizeStock).
                  const v = ctx.sizeStock ? variantFor(bp, z) : null;
                  if (!v) return chip;
                  return (
                    <div key={z} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                      {chip}
                      <div style={sx('font-family:' + F.b + '; font-size:11px; font-weight:600; font-variant-numeric:tabular-nums; color:' + (v.stock > 0 ? c.sub : '#B03A2E') + ';')}>
                        {v.stock > 0 ? tx('product.sizeLeft', { n: v.stock }) : tx('product.soldOut')}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
          <div style={sx('display:flex; gap:10px; margin-top:24px; align-items:stretch;')}>
            <div style={sx(qtyBox)}><span>−</span><span style={{ fontWeight: 800 }}>1</span><span>+</span></div>
            <div onClick={buy} style={sx(pdpBtn)}>
              <Editable secId={sec.id} k="btn" value={isPublic && bp.stock === 0 ? tx('product.soldOut') : p.btn} style={''} tag="span" preview={preview} />
            </div>
          </div>
          <div style={sx(pdpNote)}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M1 5h13v11H1zM14 9h4l3 3v4h-7zM6 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z" /></svg>
            <Editable secId={sec.id} k="note" value={p.note} style={''} tag="span" preview={preview} />
          </div>
          <div style={sx(pdpRows)}>
            <div onClick={(e) => { e.stopPropagation(); setOpen((o) => ({ ...o, care: !o.care })); }} style={sx(pdpRow)}>{tx('product.care')}{chev(!!open.care)}</div>
            {open.care && <Editable secId={sec.id} k="care" value={p.care || 'Add fabric & care notes — wash, iron, fabric blend.'} style={pdpRowBody} multiline preview={preview} />}
            <div onClick={(e) => { e.stopPropagation(); setOpen((o) => ({ ...o, delivery: !o.delivery })); }} style={sx(pdpRow)}>{tx('product.deliveryRow')}{chev(!!open.delivery)}</div>
            {open.delivery && <Editable secId={sec.id} k="delivery" value={p.delivery || 'Add delivery & returns copy — timelines, exchange policy.'} style={pdpRowBody} multiline preview={preview} />}
          </div>
        </div>
      </div>
    </div>
  );
}
