'use client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { send } from './bridge';
import { canvasCopy } from './canvasCopy';
import { optImg, optSrcSet } from './imageDelivery';
import { zoomOutLayout } from './cropLayout.js';
import { ActionBar, FloatingBar } from './CanvasActionBar';

// Shared image-slot context: crops (slotId → {x,y,z}) applied everywhere the
// slot renders, plus the crop-editor wiring (canvas edit mode only).
// x/y = object-position percentages (0–100), z = zoom (1–4).
// siteAssets: the site's own photos (a photo that only falls back to a
// category's has nothing to remove); bgBusy: slotId → true while its
// background is being cut.
export const ImgCtx = createContext({ crops: {}, cropTarget: null, setCropTarget: null, onCrop: null, uiLang: 'en', siteAssets: null, bgBusy: null });

// Fit: the zoom that shows the whole photo inside a cover frame (the photo's
// and the frame's shapes), or null when they are already about the same.
// Photos that are set elsewhere and get no icons on the canvas.
export const NO_TOOLS = ['st-brand-logo', 'st-brand-logo-dark'];

// A photo this small gets its icons only on hover, under it, outside it (the
// five icons need about 130px). An empty one's single + always fits inside.
export function isSmallBox(box) {
  return !!box && (box.w < 130 || box.h < 70);
}

export function wholeZoom(nat, box) {
  if (!nat || !box || !nat.w || !nat.h || !box.w || !box.h) return null;
  const rImg = nat.w / nat.h;
  const rBox = box.w / box.h;
  const z = Math.min(rImg, rBox) / Math.max(rImg, rBox);
  return z > 0.97 ? null : Math.max(ZOOM_MIN, Math.round(z * 100) / 100);
}

// Zoom range for a crop: under 1 the photo shrinks inside its frame (the
// whole photo, as small as the owner wants), over 1 it grows (owner,
// 2026-12-14). dakio-api studioValidation checks the same range.
export const ZOOM_MIN = 0.2;
export const ZOOM_MAX = 6;

export function cropStyle(crop, fit) {
  const c = crop || {};
  const x = typeof c.x === 'number' ? c.x : 50;
  const y = typeof c.y === 'number' ? c.y : 50;
  const z = typeof c.z === 'number' && c.z > 0 ? c.z : 1;
  return {
    width: '100%', height: '100%', objectFit: fit, display: 'block',
    objectPosition: x + '% ' + y + '%',
    ...(z !== 1 ? { transform: 'scale(' + z + ')', transformOrigin: x + '% ' + y + '%' } : {}),
  };
}

// The photo's style: under 100% the whole photo, sized and placed in the
// frame; otherwise object-fit + scale (cropStyle).
export function photoStyle(crop, fit, nat, box) {
  const lay = zoomOutLayout(crop, fit, nat, box);
  if (!lay) return cropStyle(crop, fit);
  return { position: 'absolute', display: 'block', maxWidth: 'none', width: lay.w + '%', height: lay.h + '%', left: lay.left + '%', top: lay.top + '%' };
}

// 'w/h' → numeric ratio, e.g. '4/5' → 0.8. Powers the size-guide badge and the
// upload-mismatch nudge below — null for anything unparseable (banner/logo
// slots pass a hint string only, no aspect, since their real box isn't a fixed ratio).
function ratioNum(aspect) {
  const parts = String(aspect || '').split('/');
  if (parts.length !== 2) return null;
  const w = parseFloat(parts[0]);
  const h = parseFloat(parts[1]);
  return w && h ? w / h : null;
}

// Image slot — stable slotId keyed into doc.assets (shared ids stay in sync, e.g. st-brand-logo).
// In the builder its icons (bottom left, always shown; under it on hover with
// toolsBelow, where the frame's own words sit on it: category tiles and banner) add, change, crop, fit,
// cut the background or remove the photo; a click on the photo itself selects
// its section. A new photo travels to the chrome as a data URL and comes back
// through the doc. Double-click a filled slot to set its focus & crop:
// drag to recompose, scroll to zoom, Esc (or Done) to finish. Absolute-fills its parent.
//
// aspect ('w/h', e.g. '4/5') + hint (short recommended-shape copy) are the size-guide: shown
// on the empty placeholder so merchants know what to shoot BEFORE they upload, and used to
// flag a photo whose native shape doesn't match this frame so they can recenter before
// publishing rather than discover the crop on the live site.
// removable: kept for callers; since 2026-12-15 every site photo can be
// removed from its icons, so the old × is gone.
// sizes / priority (live store only): how wide the slot is on screen, so the
// browser downloads the right size from the srcset (imageDelivery.js), and
// whether it is above the fold (the hero loads at once; everything else lazily).
// backdrop: behind the photo, a soft blurred copy of it fills the frame (the
// full-bleed hero's "Match image shape", where a contained photo can leave side
// bars) — the same URL as the photo, so the browser downloads it once.
// onNat(w, h): the photo's natural size, once it is known (the hero reads the
// photo's shape from it).
export default function ImageSlot({ slotId, assets, placeholder = '', fit = 'cover', preview = false, aspect = null, hint = '', removable = false, sizes = '100vw', priority = false, backdrop = false, onNat = null, toolsBelow = false }) {
  const inputRef = useRef(null);
  const boxRef = useRef(null);
  const img = useContext(ImgCtx);
  const src = assets && assets[slotId];
  const crop = (img.crops || {})[slotId];
  const cropping = !preview && img.cropTarget === slotId && !!src;
  // The builder (not the live site, not preview): the photo's icons show,
  // always, inside it at the bottom left.
  // The logo comes from the brand settings: it gets no photo icons (owner).
  const tools = !preview && !cropping && !!img.setCropTarget && !NO_TOOLS.includes(slotId);
  const [draft, setDraft] = useState(null);
  const [nat, setNat] = useState(null);
  const dragRef = useRef(null);

  const imgRef = useRef(null);
  const [box, setBox] = useState(null);
  const [hov, setHov] = useState(false);
  const hovT = useRef(0);
  const hoverOn = () => { clearTimeout(hovT.current); setHov(true); };
  const hoverOff = () => { clearTimeout(hovT.current); hovT.current = setTimeout(() => setHov(false), 220); };

  useEffect(() => { setNat(null); }, [src]);
  const onNatRef = useRef(onNat);
  onNatRef.current = onNat;
  useEffect(() => { if (nat && onNatRef.current) onNatRef.current(nat.w, nat.h); }, [nat]);
  // A photo that loaded before React hydrated never fires onLoad: read it here.
  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth) setNat({ w: el.naturalWidth, h: el.naturalHeight });
  }, [src]);
  // The frame's size, for a zoom under 100% (zoomOutLayout).
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const read = () => setBox((b) => (b && b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const targetRatio = ratioNum(aspect);
  const mismatch = !preview && fit === 'cover' && !!targetRatio && !!nat && !crop
    && Math.abs((nat.w / nat.h) / targetRatio - 1) > 0.15;

  // Enter/leave crop mode: seed the draft from the saved crop
  useEffect(() => {
    if (cropping) setDraft({ x: crop?.x ?? 50, y: crop?.y ?? 50, z: crop?.z ?? 1.15 });
    else setDraft(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cropping]);

  // Esc finishes cropping (commits the draft)
  useEffect(() => {
    if (!cropping) return;
    const kd = (ev) => { if (ev.key === 'Escape') finish(); };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cropping, draft]);

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const finish = () => {
    if (draft && img.onCrop) img.onCrop(slotId, { x: Math.round(draft.x), y: Math.round(draft.y), z: Math.round(draft.z * 100) / 100 });
    img.setCropTarget && img.setCropTarget(null);
  };

  // A click on a photo selects its section (the side panel opens), like a
  // click anywhere in a section; the photo's own actions are its icons.
  const pick = () => { if (inputRef.current) inputRef.current.click(); };

  const onFile = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => send('img', { slotId, dataUrl: reader.result });
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const onDblClick = (e) => {
    if (preview || !src || !img.setCropTarget) return;
    e.stopPropagation();
    img.setCropTarget(slotId);
  };

  const onPointerDown = (e) => {
    if (!cropping) return;
    e.stopPropagation();
    e.preventDefault();
    dragRef.current = { x: e.clientX, y: e.clientY, d: { ...draft } };
    const move = (ev) => {
      const d0 = dragRef.current;
      if (!d0 || !boxRef.current) return;
      const r = boxRef.current.getBoundingClientRect();
      // Zoomed out, a drag moves the photo at the pointer's pace, not faster.
      const z = Math.max(1, d0.d.z || 1);
      // Where the photo is smaller than the frame it follows the pointer;
      // where it is bigger, the frame moves over it (object-position).
      const lay = zoomOutLayout(d0.d, fit, nat, { w: r.width, h: r.height });
      const sx = lay && lay.w < 100 ? 1 : -1;
      const sy = lay && lay.h < 100 ? 1 : -1;
      setDraft({
        ...d0.d,
        x: clamp(d0.d.x + sx * ((ev.clientX - d0.x) / Math.max(1, r.width)) * (120 / z), 0, 100),
        y: clamp(d0.d.y + sy * ((ev.clientY - d0.y) / Math.max(1, r.height)) * (120 / z), 0, 100),
      });
    };
    const up = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // Wheel-zoom needs preventDefault, and React wheel listeners are passive —
  // attach natively while cropping.
  useEffect(() => {
    if (!cropping || !boxRef.current) return;
    const el = boxRef.current;
    const onWheel = (e) => {
      e.stopPropagation();
      e.preventDefault();
      setDraft((d) => (d ? { ...d, z: clamp(d.z - e.deltaY * 0.0015 * Math.max(0.5, d.z), ZOOM_MIN, ZOOM_MAX) } : d));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [cropping]);

  const raw = cropping && draft ? draft : crop;
  // The hero's "Match image shape" (backdrop): the frame already has the
  // photo's shape, so a zoom under 100% would only show the blurred fill as an
  // edge around it (owner, 2026-12-15). It draws at 100% there.
  const active = backdrop && raw && typeof raw.z === 'number' && raw.z < 1 ? { ...raw, z: 1 } : raw;
  // Builder guidance in the merchant's UI language (SST-27)
  const tx = (s) => canvasCopy(s, img.uiLang);

  // A small photo shows them only while hovered, under it, so they never cover it.
  // So does a photo with its own words on it (toolsBelow: category tiles and
  // the category banner, owner 2026-12-15), so the words stay readable.
  const small = !!src && (toolsBelow || isSmallBox(box));

  // The photo's icons (ActionBar): change, crop, fit, remove
  // background, remove. Fit shows only where the photo's shape differs from a
  // cover frame; Remove only for the site's own photo (not a category's).
  const barActions = () => {
    if (!src) return [{ key: 'add', icon: 'photoPlus', tip: tx('Add a photo'), onClick: pick }];
    const zWhole = fit === 'cover' ? wholeZoom(nat, box) : null;
    const whole = !!crop && typeof crop.z === 'number' && crop.z < 1;
    const own = !!(img.siteAssets && img.siteAssets[slotId]);
    const busy = !!(img.bgBusy && img.bgBusy[slotId]);
    return [
      { key: 'change', icon: 'photo', tip: tx('Change photo'), onClick: pick },
      { key: 'crop', icon: 'crop', tip: tx('Crop and zoom'), onClick: () => img.setCropTarget(slotId) },
      ...((zWhole || whole) && img.onCrop ? [{
        key: 'fit', icon: whole ? 'fill' : 'whole', tip: tx(whole ? 'Fill the frame' : 'Show the whole photo'),
        onClick: () => img.onCrop(slotId, whole ? { x: 50, y: 50, z: 1 } : { x: 50, y: 50, z: zWhole }),
      }] : []),
      { key: 'bg', icon: 'wand', tip: tx(busy ? 'Removing background…' : 'Remove background (free)'), busy, onClick: () => send('imgBg', { slotId, src }) },
      ...(own ? ['sep', { key: 'remove', icon: 'trash', tip: tx('Remove photo'), onClick: () => send('imgDel', { slotId }) }] : []),
    ];
  };

  // The photo's shape differs from its frame: a note that opens the crop.
  const recenter = mismatch ? (
    <div
      onClick={(e) => { e.stopPropagation(); img.setCropTarget(slotId); }}
      onPointerDown={(e) => e.stopPropagation()}
      title={tx("This photo's shape doesn't match this frame — click to recenter")}
      style={{ padding: '4px 9px', borderRadius: 99, background: '#B07A2A', color: '#fff', fontFamily: "'Hanken Grotesk',sans-serif", fontSize: 10, fontWeight: 800, letterSpacing: '0.3px', cursor: 'pointer', whiteSpace: 'nowrap', boxShadow: '0 6px 16px rgba(20,22,14,0.3)' }}
    >
      {tx('⚠ Recenter photo')}
    </div>
  ) : null;

  return (
    <div
      ref={boxRef}
      className={tools ? 'st-pbox' : undefined}
      onMouseEnter={tools && small ? hoverOn : undefined}
      onMouseLeave={tools && small ? hoverOff : undefined}
      onClick={cropping ? (e) => e.stopPropagation() : undefined}
      onDoubleClick={onDblClick}
      onPointerDown={onPointerDown}
      style={{
        position: 'absolute', inset: 0, overflow: 'hidden',
        // On the live site the photo takes its card's cursor: a pointer on a
        // product card, tile or linked banner, the plain arrow elsewhere
        // (owner, 2026-12-15: no pointer over product photos).
        cursor: cropping ? 'grab' : preview ? 'inherit' : 'pointer',
        ...(cropping ? { touchAction: 'none' } : {}),
      }}
      title={preview || cropping || !src ? undefined : tx('Double-click to crop')}
    >
      {src && backdrop && (
        <img
          aria-hidden="true"
          data-hero-backdrop=""
          src={img.seo ? optImg(src, img.seo, 1280) : src}
          srcSet={img.seo ? optSrcSet(src, img.seo) : undefined}
          sizes={img.seo ? sizes : undefined}
          decoding="async"
          alt="" draggable={false}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block', filter: 'blur(28px) saturate(1.05)', transform: 'scale(1.15)', opacity: 0.85, pointerEvents: 'none' }}
        />
      )}
      {src ? (
        <img
          // The live store (PublicSite/FunnelSite pass `seo`) asks Cloudinary
          // for the size this spot needs; the builder shows the file as is.
          src={img.seo ? optImg(src, img.seo, 1280) : src}
          srcSet={img.seo ? optSrcSet(src, img.seo) : undefined}
          sizes={img.seo ? sizes : undefined}
          loading={img.seo && img.lazy && !priority ? 'lazy' : undefined}
          fetchPriority={img.seo && priority ? 'high' : undefined}
          decoding="async"
          ref={imgRef}
          alt="" draggable={false} onLoad={(e) => setNat({ w: e.target.naturalWidth, h: e.target.naturalHeight })} style={backdrop ? { position: 'relative', ...photoStyle(active, fit, nat, box) } : photoStyle(active, fit, nat, box)} />
      ) : preview ? (
        // Live store / preview: an empty slot is a quiet block — the builder's
        // "Hero image — your best product shot" guidance never reaches shoppers (SST-46).
        <div data-empty-slot style={{ position: 'absolute', inset: 0, background: 'rgba(128,128,128,0.06)' }} />
      ) : (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6,
          padding: '0 18px', textAlign: 'center', fontFamily: "'Hanken Grotesk',sans-serif",
          fontSize: 11.5, fontWeight: 600, letterSpacing: '0.2px', color: 'currentColor', opacity: 0.45,
          backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(128,128,128,0.06) 10px, rgba(128,128,128,0.06) 20px)',
        }}>
          {aspect && <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.5px', padding: '2px 8px', borderRadius: 99, border: '1px solid currentColor' }}>{String(aspect).replace('/', ':')}</div>}
          <div>{tx(hint || placeholder)}</div>
        </div>
      )}
      {tools && small && hov && <FloatingBar anchor={boxRef.current} actions={barActions()} onEnter={hoverOn} onLeave={hoverOff}>{recenter}</FloatingBar>}
      {tools && !small && (
        <div data-studio-tools="" style={{ position: 'absolute', left: 8, ...(toolsBelow ? { top: 8 } : { bottom: 8 }), zIndex: 3, display: 'flex', alignItems: 'center', gap: 6, maxWidth: 'calc(100% - 16px)' }}>
          {/* At the top of the frame its tips open downwards, inside the frame. */}
          <ActionBar inline className={toolsBelow ? 'st-ab-down' : ''} actions={barActions()} />
          {recenter}
        </div>
      )}
      {cropping && (
        <>
          <div style={{ position: 'absolute', inset: 0, outline: '3px solid #C6F035', outlineOffset: -3, pointerEvents: 'none', zIndex: 2 }} />
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 2, backgroundImage: 'linear-gradient(rgba(255,255,255,0.25) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.25) 1px, transparent 1px)', backgroundSize: '33.34% 33.34%' }} />
          <div style={{ position: 'absolute', top: 10, left: 10, zIndex: 3, padding: '5px 11px', borderRadius: 99, background: '#1A1D12', color: '#f4f6ec', fontFamily: "'Hanken Grotesk',sans-serif", fontSize: 10.5, fontWeight: 800, letterSpacing: '0.4px', pointerEvents: 'none' }}>
            {tx('DRAG TO REFRAME · SCROLL TO ZOOM')}{aspect ? ' · ' + String(aspect).replace('/', ':') : ''}
          </div>
          {/* Zoom out / in by button too, with the size shown: smaller than the
              frame down to 20%, bigger up to 600%. */}
          <div
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            style={{ position: 'absolute', bottom: 10, left: 10, zIndex: 3, display: 'flex', alignItems: 'center', gap: 4, padding: 4, borderRadius: 99, background: '#1A1D12', color: '#f4f6ec', fontFamily: "'Hanken Grotesk',sans-serif", fontSize: 11.5, fontWeight: 800, boxShadow: '0 8px 22px rgba(26,29,18,0.35)' }}
          >
            {[['−', -1], [null, 0], ['+', 1]].map(([label, dir]) => (dir ? (
              <button key={dir} type="button" aria-label={tx(dir < 0 ? 'Zoom out' : 'Zoom in')}
                onClick={() => setDraft((d) => (d ? { ...d, z: clamp(Math.round((d.z * (dir < 0 ? 1 / 1.15 : 1.15)) * 100) / 100, ZOOM_MIN, ZOOM_MAX) } : d))}
                style={{ width: 28, height: 28, borderRadius: 99, border: 'none', cursor: 'pointer', background: '#C6F035', color: '#1A1D12', fontSize: 16, fontWeight: 800, lineHeight: 1, fontFamily: 'inherit' }}>{label}</button>
            ) : (
              <button key="fit" type="button" title={tx('Back to 100%')} onClick={() => setDraft((d) => (d ? { ...d, z: 1 } : d))}
                style={{ minWidth: 46, background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: 11.5, fontWeight: 800, fontFamily: 'inherit' }}>{Math.round((draft?.z || 1) * 100)}%</button>
            )))}
          </div>
          <div
            onClick={(e) => { e.stopPropagation(); finish(); }}
            onPointerDown={(e) => e.stopPropagation()}
            style={{ position: 'absolute', bottom: 10, right: 10, zIndex: 3, padding: '7px 16px', borderRadius: 99, background: '#C6F035', color: '#1A1D12', fontFamily: "'Hanken Grotesk',sans-serif", fontSize: 11.5, fontWeight: 800, cursor: 'pointer', boxShadow: '0 8px 22px rgba(26,29,18,0.35)' }}
          >
            {tx('Done')}
          </div>
        </>
      )}
      {!preview && (
        <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }} onChange={onFile} onClick={(e) => e.stopPropagation()} />
      )}
    </div>
  );
}
