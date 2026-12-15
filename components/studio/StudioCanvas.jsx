'use client';
import { useEffect, useRef, useState } from 'react';
import { send, listen } from './bridge';
import { co, sx, resolveTheme } from './theme';
import { SEC_NAMES, DEMO_CATALOG, colCount, liveProds, fmtPr } from './catalog';
import Editable from './Editable';
import ImageSlot, { ImgCtx } from './ImageSlot';
import { SECTION_COMPONENTS } from './sections';
import { annFor, annEnded } from './annBar';
import { ShopPage, CollectionPage, ProductPage } from './system/SystemPages';
import { CartPage, CheckoutPage, AccountPage, sys10, checkoutPays } from './system/CommercePages';
import { ServicesPage } from './system/ServicePages';
import { barOf, contactDigits, ctaLinkOf, ctaLabelOf, headerWords, ServiceActions, MobileMenu, MenuIcon, NavDropdown } from './SiteHeaderParts';
import { headerMenuTree } from './menuTree';
import { ActionBar, LinkMarks } from './CanvasActionBar';
import { canvasCopy } from './canvasCopy';
import { logoSlotFor } from './brandLogo';
import { brandFontHref, wordmarkCss } from './brandFont';

const I = {
  up: 'M12 19V5m-6 6l6-6 6 6',
  down: 'M12 5v14m6-6l-6 6-6-6',
  dup: 'M5 15V5a2 2 0 012-2h10',
  trash: 'M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2m3 0l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6',
  eyeOff: 'M3 3l18 18M10.6 10.7a3 3 0 004.2 4.2M9.9 4.7A10 10 0 0122 12c-.6 1.2-1.5 2.5-2.6 3.6M6.2 6.2A10.6 10.6 0 002 12s3.5 7 10 7c1.4 0 2.7-.3 3.8-.8',
  plus: 'M12 5v14M5 12h14',
};

// Store system pages (Phase 8) — the dark strip above the canvas that tells an
// editor which data-bound template they're looking at. Edit mode only.
const SYS_BANNER_TXT = {
  services: 'Store page · /services — your live Services list. Prices and times come from the Services page.',
  shop: 'Store page · /shop — data-bound to your catalog. Filters and search work right here.',
  col: 'Collection template — every collection renders through this one page.',
  prod: 'Product template — edit it once, every product follows.',
  cart: 'System page · /cart — themed by your tokens. The bag works right here; try the flow in Preview.',
  checkout: 'System page · /checkout — a fixed layout where money moves. Settings live in the inspector →',
  account: 'System page · /account — order lookup by phone + OTP. No passwords, ever.',
};

function Icon({ d, size = 13, sw = 2, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" style={style}>
      <path d={d} />
    </svg>
  );
}

function ToolBtn({ d, sw = 2, title, onClick, disabled, danger }) {
  return (
    <div
      onClick={(e) => { e.stopPropagation(); if (!disabled) onClick(e); }}
      className={danger ? 'st-tbtn-danger' : 'st-tbtn'}
      style={{
        width: 26, height: 26, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: danger ? '#ff9d92' : '#f4f6ec', cursor: 'pointer',
        ...(disabled ? { opacity: 0.3, pointerEvents: 'none' } : {}),
      }}
      title={title}
    >
      <Icon d={d} sw={sw} />
    </div>
  );
}

export default function StudioCanvas() {
  const [st, setSt] = useState(null); // {doc, curPage, device, preview, sel, building}
  const [cropTarget, setCropTarget] = useState(null);
  const [bgBusy, setBgBusy] = useState({}); // slotId → true while its background is cut
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [revealed, setRevealed] = useState({}); // secId → true once scrolled into view (preview)
  const [vaOpen, setVaOpen] = useState(false); // "Viewing as" picker (collection/product templates)
  const els = useRef({});
  const rootRef = useRef(null);
  const stR = useRef(null);

  useEffect(() => {
    const off = listen((m) => {
      if (m.t === 'state') setSt({ doc: m.doc, catalog: m.catalog, curPage: m.curPage, device: m.device, preview: m.preview, sel: m.sel, building: m.building, cmts: m.cmts || [], cmtOpen: m.cmtOpen || null, sysCol: m.sysCol || null, sysPid: m.sysPid || null, sysQ: m.sysQ || null, uiLang: m.uiLang === 'bn' ? 'bn' : 'en', heroSlide: m.heroSlide || null });
      if (m.t === 'scrollToSec') {
        const el = els.current[m.id];
        if (el) send('secOffset', { id: m.id, top: el.offsetTop });
      }
      // Chrome asks a specific slot to enter focus & crop mode
      if (m.t === 'cropSlot') setCropTarget(m.slotId || null);
      // The chrome cuts a photo's background (free, on this device): the bar shows it busy.
      if (m.t === 'bgBusy') setBgBusy((b) => ({ ...b, [m.slotId]: !!m.on }));
      // Parent owns the scroll (auto-height iframe) — it streams its viewport so
      // reveal-on-scroll can fire as sections come into view during preview.
      if (m.t === 'viewport') {
        const cur = stR.current;
        if (!cur || !cur.preview) return;
        const bottom = (m.top || 0) + (m.h || 0);
        setRevealed((r) => {
          let next = null;
          for (const [id, el] of Object.entries(els.current)) {
            if (r[id] || !el || !el.isConnected) continue;
            if (el.offsetTop < bottom - 40) { next = next || { ...r }; next[id] = true; }
          }
          return next || r;
        });
      }
    });
    send('ready');
    return off;
  }, []);

  stR.current = st;

  // Leaving preview resets reveals so the animations replay next time
  useEffect(() => {
    if (st && !st.preview) setRevealed({});
  }, [st && st.preview]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Viewing as" picker closes on page/selection change — Part sections stop
  // click propagation for their own selection, so the root deselect handler
  // never sees those clicks to close it itself.
  useEffect(() => {
    setVaOpen(false);
  }, [st && st.curPage, st && st.sel]); // eslint-disable-line react-hooks/exhaustive-deps

  // Crop mode ends when preview starts (a slot whose photo is gone stops
  // cropping by itself; a category photo with no site photo can be cropped).
  useEffect(() => {
    if (!cropTarget || !st) return;
    if (st.preview) setCropTarget(null);
  }, [cropTarget, st]);


  // Report content height so the parent can size the iframe and own the scroll
  useEffect(() => {
    if (!rootRef.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      send('height', { px: rootRef.current ? rootRef.current.offsetHeight : 0 });
    });
    ro.observe(rootRef.current);
    return () => ro.disconnect();
  }, [st !== null]);

  // Forward undo/redo keystrokes to the chrome
  useEffect(() => {
    const kd = (ev) => {
      if (ev.target && (ev.target.isContentEditable || /INPUT|TEXTAREA/.test(ev.target.tagName))) return;
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        send(ev.shiftKey ? 'redo' : 'undo');
      }
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
  }, []);

  if (!st || !st.doc) return null;

  const { doc, catalog, curPage, device, preview, sel, building, cmts, cmtOpen } = st;
  const theme = doc.theme;
  const { P, F, C, tsM, denM, shCard } = resolveTheme(theme);
  const mob = device === 'mobile';
  const padX = mob ? 20 : 48;
  // Store system pages (Phase 8): sys-shop / sys-col / sys-prod render the
  // data-bound templates instead of the page's section list.
  const sysKind = String(curPage || '').startsWith('sys-') ? curPage.slice(4) : null;
  // Funnels (Phase 9): chrome-free ad pages — their own section stack, no nav.
  const fn = String(curPage || '').startsWith('fn-') ? (doc.funnels || []).find((f2) => f2.id === curPage.slice(3)) : null;
  const page = doc.pages.find((p) => p.id === curPage) || doc.pages[0];
  const sections = fn ? fn.sections : sysKind ? [] : page.sections;
  // The site-wide announcement bar (annBar.js): this page's, or null; annGone
  // = it would show here but its end time has passed.
  const annWhere = { home: !fn && !sysKind && page.id === 'home', checkout: sysKind === 'checkout' };
  const annBar = annFor(doc, { ...annWhere, now: Date.now() });
  // The link icon under every button (LinkMarks): which section a text is in.
  const findSec = (id) => sections.find((x) => x.id === id) || (annBar && annBar.id === id ? annBar : null);
  const annGone = !annBar && !!annFor(doc, annWhere) && annEnded(doc.ann, Date.now());
  const base = co('base', P);
  const brandText = (theme.brandMode ?? 'text') !== 'image';
  const brandName = theme.brandName ?? 'Shahrqee';

  // Services (W1) come from the store even when the products fall back to the demo catalog.
  const cat = { ...(catalog && Array.isArray(catalog.products) && catalog.products.length ? catalog : DEMO_CATALOG), services: (catalog && catalog.services) || [] };

  const ctxFor = (sec) => ({
    P, F, C, tsM, denM, shCard, mob, padX, preview, theme,
    menus: doc.menus, assets: doc.assets || {},
    payMethods: checkoutPays(sys10(doc.sys, 'checkout')),
    sizeStock: doc.sys?.prod?.pd?.sizeStock === true,
    cat,
    isSel: !preview && sel === (sec && sec.id),
    // The builder's own words (hints only the merchant sees) follow the app's language.
    uiLang: st.uiLang,
    // The hero slider's slide picked in the Inspector (heroSlides.js): secId → index.
    slideAt: st.heroSlide || null,
    onGoPage: (id) => send('goPage', { id }),
    // Preview link clicks route to the chrome, which owns navigation + scrolling
    onLink: (link) => send('navLink', { link }),
    // System-page navigation (preview): shop / collection / product jumps
    onShop: () => send('sysNav', { page: 'sys-shop' }),
    onCollection: (c2) => send('sysNav', { page: 'sys-col', colId: c2.id }),
    onProduct: (pr) => send('sysNav', { page: 'sys-prod', pid: pr.id }),
    onClearQ: () => send('sysNav', { page: 'sys-shop' }),
    // Services (W1): a service opens the Services page with it in view; the list is a system page.
    onService: (sv) => send('navLink', { link: { t: 'svc', ref: sv.id } }),
    onServices: () => send('sysNav', { page: 'sys-services' }),
    onServiceAction: (sv) => send('navLink', { link: { t: 'svc', ref: sv.id } }),
    // W3: the business summary (live hours) and its main action for section buttons with no link.
    business: (catalog && catalog.business) || null,
    onMainAction: () => { const l = ctaLinkOf(doc, barOf(doc), (catalog && catalog.business) || null); if (l) send('navLink', { link: l }); },
    // Funnels: the one product this page sells + scroll-to-form
    fnPid: fn ? fn.pid : null,
    onOrderForm: fn ? () => {
      const q = fn.sections.find((s2) => s2.type === 'qform');
      const el = q && els.current[q.id];
      if (el) send('secOffset', { id: q.id, top: el.offsetTop });
    } : undefined,
  });

  // glob: 'footer' or 'ann' for the two site-wide sections (no insert zone,
  // no move, duplicate or delete), false for a page's own sections.
  const renderSection = (sec, i, last, glob) => {
    const isFooter = !!glob;
    const Comp = SECTION_COMPONENTS[sec.type];
    if (!Comp) return null;
    const isSel = !preview && sel === sec.id;
    // The section's move, duplicate, hide and delete icons: on the selected
    // section always, on any other while hovered (className st-htag).
    const secTools = (className) => (
      <div className={className} style={{ position: 'absolute', top: 8, right: 8, zIndex: 22, display: 'flex', gap: 2, padding: 3, borderRadius: 11, background: '#1A1D12', boxShadow: '0 8px 22px rgba(26,29,18,0.35)' }}>
        <ToolBtn d={I.up} sw={2.2} title="Move up" disabled={isFooter || i === 0} onClick={() => send('act', { a: 'up', id: sec.id })} />
        <ToolBtn d={I.down} sw={2.2} title="Move down" disabled={isFooter || i === last} onClick={() => send('act', { a: 'down', id: sec.id })} />
        {!isFooter && <ToolBtn d={I.dup} title="Duplicate" onClick={() => send('act', { a: 'dup', id: sec.id })} />}
        <ToolBtn d={I.eyeOff} sw={1.9} title="Hide" onClick={() => send('act', { a: 'hide', id: sec.id })} />
        {!isFooter && <ToolBtn d={I.trash} title="Delete" danger onClick={() => send('act', { a: 'del', id: sec.id })} />}
      </div>
    );
    const hid = !!sec.hidden && !preview;
    const name = SEC_NAMES[sec.type] || 'Section';
    // Per-device control: hidden on phones (desktop keeps it)
    const mobOff = mob && !!sec.props.hideMob && !sec.hidden;
    // Reveal on scroll — plays in preview as the section enters the viewport
    const anim = sec.props.anim && sec.props.anim !== 'none' ? sec.props.anim : null;
    const animStyle = preview && anim
      ? (revealed[sec.id] ? { animation: 'rv' + anim + ' .7s cubic-bezier(.16,1,.3,1) both' } : { opacity: 0 })
      : { animation: 'popIn .35s ease both' };

    return (
      <div key={sec.id}>
        {/* insert-between zone */}
        {!preview && !isFooter && (
          <div className="st-zone" onClick={(e) => { e.stopPropagation(); send('lib', { at: i }); }}
            style={{ height: 0, position: 'relative', zIndex: 24, cursor: 'pointer' }}>
            <div style={{ position: 'absolute', left: 0, right: 0, top: -1, height: 2, background: '#C6F035' }} />
            <div style={{ position: 'absolute', left: '50%', top: -13, transform: 'translateX(-50%)', width: 26, height: 26, borderRadius: 99, background: '#1A1D12', color: '#C6F035', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 16px rgba(26,29,18,0.35)' }}>
              <Icon d={I.plus} sw={2.6} />
            </div>
          </div>
        )}

        {/* A hidden site-wide bar sits where people click (top of every page):
            its strip opens its settings, it never comes back on one stray click. */}
        {hid && (
          <div onClick={(e) => { if (glob === 'ann') { e.stopPropagation(); send('sel', { id: sec.id }); } else send('act', { a: 'show', id: sec.id }); }}
            style={{ padding: '10px 20px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, borderTop: '1.5px dashed rgba(128,128,128,0.3)', borderBottom: '1.5px dashed rgba(128,128,128,0.3)', opacity: 0.55, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
            <Icon d={I.eyeOff} sw={1.8} size={12} />
            {glob === 'ann' ? 'Announcement bar is hidden on every page · click for its settings' : name + ' is hidden · click to show'}
          </div>
        )}

        {mobOff && !preview && (
          <div onClick={() => send('act', { a: 'mobShow', id: sec.id })}
            style={{ padding: '10px 20px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, borderTop: '1.5px dashed rgba(128,128,128,0.3)', borderBottom: '1.5px dashed rgba(128,128,128,0.3)', opacity: 0.55, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M4 4l16 16" /></svg>
            {name} is hidden on phones · click to show it here too
          </div>
        )}

        {!sec.hidden && !mobOff && (
          <div
            ref={(el) => { if (el) els.current[sec.id] = el; }}
            onClick={(e) => { e.stopPropagation(); if (!preview) send('sel', { id: sec.id }); }}
            className={!preview && !isSel ? 'st-sec' : undefined}
            data-section-type={sec.type}
            style={{
              position: 'relative', background: co(sec.props.bg, P).bg, color: co(sec.props.bg, P).fg,
              ...animStyle,
              ...(preview ? {} : { cursor: 'pointer' }),
              ...(isSel ? { outline: '3px solid #C6F035', outlineOffset: -3, boxShadow: '0 0 0 1px rgba(26,29,18,0.35) inset', zIndex: 2 } : {}),
            }}
          >
            {!preview && (cmts || []).some((c) => c.secId === sec.id && !c.done) && (() => {
              const scs = cmts.filter((c) => c.secId === sec.id && !c.done);
              const open = cmtOpen === sec.id;
              return (
                <>
                  <div
                    onClick={(e) => { e.stopPropagation(); send('cmtToggle', { id: sec.id }); }}
                    title="Comments"
                    style={{ position: 'absolute', bottom: 12, right: 12, zIndex: 21, display: 'flex', alignItems: 'center', gap: 6, padding: '4px 10px 4px 4px', borderRadius: 99, background: '#1A1D12', color: '#f4f6ec', cursor: 'pointer', boxShadow: '0 8px 22px rgba(26,29,18,0.35)', fontFamily: "'Hanken Grotesk',sans-serif", fontSize: 11, fontWeight: 800 }}
                  >
                    <div style={{ width: 22, height: 22, borderRadius: 99, background: '#4C7A3F', color: '#F2F6E9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 800 }}>
                      {(scs[0].author || 'V')[0].toUpperCase()}
                    </div>
                    {scs.length}
                  </div>
                  {open && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      style={{ position: 'absolute', bottom: 56, right: 12, zIndex: 30, width: 272, borderRadius: 14, background: '#f6f7f0', border: '1px solid rgba(27,30,21,0.12)', boxShadow: '0 18px 50px rgba(20,22,14,0.3)', padding: 12, cursor: 'default', textAlign: 'left', fontFamily: "'Hanken Grotesk',sans-serif", color: '#1b1e15' }}
                    >
                      {scs.map((c) => (
                        <div key={c.id} style={{ marginBottom: 10 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <div style={{ width: 22, height: 22, borderRadius: 99, background: '#4C7A3F', color: '#F2F6E9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 800, flexShrink: 0 }}>{(c.author || 'V')[0].toUpperCase()}</div>
                            <div style={{ flex: 1, minWidth: 0, fontSize: 11, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {c.author} <span style={{ color: '#9a9e8c', fontWeight: 600 }}>· {c.role}</span>
                            </div>
                            <div onClick={() => send('cmtResolve', { id: c.id })} style={{ fontSize: 10, fontWeight: 800, color: '#3E7A45', cursor: 'pointer', flexShrink: 0 }}>Resolve</div>
                          </div>
                          <div style={{ marginTop: 5, fontSize: 12, lineHeight: 1.5 }}>{c.txt}</div>
                          {(Array.isArray(c.replies) ? c.replies : []).map((rp, ri) => (
                            <div key={ri} style={{ marginTop: 6, padding: '7px 9px', borderRadius: 9, background: '#eef0e6', fontSize: 11.5, lineHeight: 1.45 }}><b>{rp.author || 'You'}</b> — {rp.txt}</div>
                          ))}
                        </div>
                      ))}
                      <input
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const t = (e.target.value || '').trim();
                            if (t) { send('cmtReply', { secId: sec.id, txt: t }); e.target.value = ''; }
                          }
                        }}
                        placeholder="Reply… (Enter to send)"
                        style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 9, border: '1.5px solid rgba(27,30,21,0.12)', background: '#fbfcf7', fontSize: 11.5, fontFamily: "'Hanken Grotesk',sans-serif", outline: 'none' }}
                      />
                    </div>
                  )}
                </>
              );
            })()}
            {/* Hover: the section's name and two icons that open the side panel
                on Content or Style (a click on its empty space opens Content),
                and its move, hide and delete icons (owner, 2026-12-15). */}
            {!preview && !isSel && secTools('st-htag')}
            {!preview && !isSel && (
              <ActionBar
                className="st-htag"
                name={glob === 'ann' ? 'Announcement bar' : glob ? 'Footer' : name}
                style={{ position: 'absolute', top: 8, left: 8, zIndex: 22 }}
                actions={[
                  { key: 'content', icon: 'pencil', tip: canvasCopy('Edit content', st.uiLang), onClick: () => send('sel', { id: sec.id, tab: 'content' }) },
                  { key: 'style', icon: 'palette', tip: canvasCopy('Edit style', st.uiLang), onClick: () => send('sel', { id: sec.id, tab: 'style' }) },
                ]}
              />
            )}
            {isSel && (
              <>
                <div style={{ position: 'absolute', top: 8, left: 8, zIndex: 22, padding: '4px 10px', borderRadius: 99, background: '#1A1D12', color: '#C6F035', fontFamily: "'Hanken Grotesk',sans-serif", fontSize: 10.5, fontWeight: 800, letterSpacing: '0.6px', display: 'flex', alignItems: 'center', gap: 6 }}>
                  {glob === 'ann' ? (sec.props.where === 'home' ? 'ANNOUNCEMENT BAR · HOME PAGE ONLY' : 'ANNOUNCEMENT BAR · ALL PAGES') : glob ? 'FOOTER · ALL PAGES' : name.toUpperCase()}
                </div>
                {secTools()}
              </>
            )}
            <Comp sec={sec} ctx={ctxFor(sec)} />
          </div>
        )}
      </div>
    );
  };

  // Every header link, as on the live store (SST-57).
  // Category links carry their subcategories (menuTree.js), as on the live store.
  const navItems = headerMenuTree(doc.menus.header || [], cat.collections);
  // Checkout has no site header and no footer, as on the live site (PublicSite): its logo sits inside it.
  const bareHeader = sysKind === 'checkout';
  // The header's mode (W0) — the same parts the public site renders. In edit
  // mode a click opens the Menus panel; in preview it follows the link.
  const bar = barOf(doc);
  const words = headerWords(theme.lang);
  const svc = bar.mode === 'service';
  const digits = contactDigits(doc);
  const business = (catalog && catalog.business) || null;
  const ctaLink = ctaLinkOf(doc, bar, business);
  const ctaLabel = ctaLabelOf(bar, words, business);
  const go = (link) => (e) => { e?.stopPropagation?.(); e?.preventDefault?.(); if (preview) { if (link) send('navLink', { link }); } else send('navMenus', { bar: true }); };

  return (
    <ImgCtx.Provider value={{
      crops: doc.crops || {},
      cropTarget,
      setCropTarget: preview ? null : setCropTarget,
      onCrop: (slotId, val) => send('crop', { slotId, val }),
      uiLang: st.uiLang || 'en',
      siteAssets: doc.assets || {},
      bgBusy,
    }}>
      <div
        ref={rootRef}
        {...(theme.lang === 'bn' ? { 'data-bn-site': '' } : {})}
        onClick={() => { setVaOpen(false); if (!preview) send('sel', { id: null }); }}
        style={{ background: P.bg, color: P.ink, fontFamily: F.b, overflow: 'hidden', minHeight: 400 }}
      >
        {/* Bangla letters join into one shape: tracking pulls them apart (same rule as the live site). */}
        {theme.lang === 'bn' ? <style>{'[data-bn-site] *, [data-bn-site] *::before, [data-bn-site] *::after { letter-spacing: 0 !important; }'}</style> : null}
        {/* The wordmark's own font, when the brand kit names one (brandFont.js). */}
        {brandFontHref(theme) ? <link href={brandFontHref(theme)} rel="stylesheet" /> : null}
        {/* Funnel chrome-free banner (edit mode): no nav, no menus, no leaks */}
        {fn && !preview && (
          <div onClick={(e) => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 16px', background: '#1A1D12', color: '#f4f6ec', fontFamily: "'Hanken Grotesk',sans-serif", fontSize: 11.5, fontWeight: 600 }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="#C6F035" style={{ flexShrink: 0 }}><path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z" /></svg>
            <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Chrome-free ad page — no header, footer or menus to leak clicks. Hidden from search engines.
            </span>
            <div onClick={() => send('fnSettings', { id: fn.id })} style={{ flexShrink: 0, padding: '5px 11px', borderRadius: 99, background: '#C6F035', color: '#1A1D12', fontSize: 10.5, fontWeight: 800, cursor: 'pointer' }}>Funnel settings</div>
          </div>
        )}

        {/* The site-wide announcement bar, above the header on every page it
            shows on. Hidden or past its end time it takes no room on the
            canvas (its row in Sections says so); a strip shows only while the
            bar is selected, so its place is visible as its settings change. */}
        {!fn && annBar && (!annBar.hidden || sel === annBar.id) && renderSection(annBar, 0, 0, 'ann')}
        {!fn && annGone && !preview && sel === doc.ann.id && (
          <div onClick={(e) => { e.stopPropagation(); send('sel', { id: doc.ann.id }); }}
            style={{ padding: '10px 20px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, borderBottom: '1.5px dashed rgba(128,128,128,0.3)', opacity: 0.55, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
            <Icon d={I.eyeOff} sw={1.8} size={12} />
            Announcement bar has ended · click to change its end time
          </div>
        )}

        {/* store nav (theme-owned) — funnels and checkout are chrome-free */}
        {!fn && !bareHeader && (
          <div
            onClick={(e) => { e.stopPropagation(); if (!preview) send('navMenus', {}); }}
            style={{ position: 'relative', zIndex: 40, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24, padding: mob ? '15px 20px' : `18px max(${padX}px, calc((100% - 1120px)/2))`, borderBottom: '1px solid ' + base.line, cursor: 'pointer' }}
          >
            {brandText ? (
              <Editable
                secId="__brand" k="brand" value={brandName} preview={preview} tag="div"
                style={theme.brandFont ? wordmarkCss(theme, F, Math.max(F.hw, 600)) + ' font-size:' + (mob ? 20 : 23) + 'px;' : 'font-family:' + F.h + '; font-weight:' + Math.max(F.hw, 600) + '; font-size:' + (mob ? 20 : 23) + 'px; letter-spacing:' + F.ls + ';'}
                onClick={(e) => { if (preview) { e.stopPropagation(); send('goPage', { id: 'home' }); } }}
              />
            ) : (
              <div
                onClick={(e) => { e.stopPropagation(); if (preview) send('goPage', { id: 'home' }); }}
                style={{ height: mob ? 26 : 32, width: mob ? 110 : 150, cursor: 'pointer', position: 'relative' }}
              >
                <ImageSlot slotId={logoSlotFor(doc.assets, base.bg)} assets={doc.assets || {}} fit="contain" placeholder="Logo" preview={preview} hint="Wide wordmark or icon, ~4:1 to 5:1, transparent PNG works best." />
              </div>
            )}
            {!mob && (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 26, rowGap: 8, minWidth: 0, fontSize: 13, fontWeight: 600, color: base.sub }}>
                {navItems.map((it) => {
                  const style = { cursor: 'pointer', whiteSpace: 'nowrap', ...(it.link.t === 'page' && it.link.ref === page.id ? { color: P.ink, textDecoration: 'underline', textUnderlineOffset: 5 } : {}) };
                  // Preview follows the link; edit mode opens the Menus panel.
                  const follow = (link) => () => { if (preview) send('navLink', { link }); else send('navMenus', { label: it.label }); };
                  if (it.children.length) {
                    return (
                      <span key={it.id} onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex' }}>
                        <NavDropdown item={{ label: it.label, onClick: follow(it.link), style: { ...style, color: 'inherit' } }}
                          rows={it.children.map((c2) => ({ id: c2.id, label: c2.n, onClick: follow({ t: 'col', ref: c2.id }) }))}
                          viewAll={{ label: words.viewAll, onClick: follow(it.link) }} P={P} C={C} base={base} words={words} />
                      </span>
                    );
                  }
                  return (
                    <span
                      key={it.id}
                      style={style}
                      onClick={(e) => { e.stopPropagation(); follow(it.link)(); }}
                    >
                      {it.label}
                    </span>
                  );
                })}
              </div>
            )}
            {svc ? (
              <div style={{ display: 'flex', gap: 12, alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
                <ServiceActions bar={bar} label={ctaLabel} P={P} C={C} mob={mob} words={words}
                  hasWa={!!digits} hasCall={!!digits}
                  on={{ cta: go(ctaLink), wa: go({ t: 'wa', ref: 'chat' }), call: go(null) }} />
                {mob && navItems.length > 0 ? <span onClick={(e) => { e.stopPropagation(); if (preview) setMenuOpen(true); else send('navMenus', {}); }} style={{ display: 'flex', cursor: 'pointer' }} title={words.menu}><MenuIcon /></span> : null}
              </div>
            ) : (
            <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
              {searchOpen && preview && (
                <input
                  autoFocus
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') { send('sysNav', { page: 'sys-shop', q: (e.target.value || '').trim() || null }); setSearchOpen(false); }
                    if (e.key === 'Escape') setSearchOpen(false);
                  }}
                  placeholder="Search products…"
                  style={{ width: 170, padding: '8px 12px', borderRadius: 99, border: '1.5px solid ' + base.line, background: base.card, color: base.fg, fontFamily: "'Hanken Grotesk',sans-serif", fontSize: 12.5, outline: 'none' }}
                />
              )}
              <svg
                onClick={(e) => { e.stopPropagation(); if (preview) setSearchOpen((v) => !v); else send('sysNav', { page: 'sys-shop' }); }}
                width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" style={{ cursor: 'pointer' }} title="Search — /shop?q="
              ><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
              <div style={{ position: 'relative', cursor: 'pointer' }} title="Cart — /cart" onClick={(e) => { e.stopPropagation(); send('sysNav', { page: 'sys-cart' }); }}>
                {/* No count badge: the canvas has no bag, and a made-up "2" read as one (SST-51) */}
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M6 7h12l1 14H5L6 7zM9 10V6a3 3 0 016 0v4" /></svg>
              </div>
              {mob && navItems.length > 0 ? <span onClick={(e) => { e.stopPropagation(); if (preview) setMenuOpen(true); else send('navMenus', {}); }} style={{ display: 'flex', cursor: 'pointer' }} title={words.menu}><MenuIcon /></span> : null}
            </div>
            )}
          </div>
        )}
        <MobileMenu open={menuOpen && preview && mob} onClose={() => setMenuOpen(false)} P={P} F={F} C={C} base={base} words={words}
          items={navItems.map((it) => ({
            id: it.id, label: it.label, active: it.link.t === 'page' && it.link.ref === page.id, onClick: () => send('navLink', { link: it.link }),
            children: it.children.map((c2) => ({ id: c2.id, label: c2.n, onClick: () => send('navLink', { link: { t: 'col', ref: c2.id } }) })),
            viewAll: it.children.length ? { label: words.viewAll, onClick: () => send('navLink', { link: it.link }) } : null,
          }))}
          footer={svc ? <span onClick={() => { setMenuOpen(false); if (ctaLink) send('navLink', { link: ctaLink }); }} style={{ display: 'block', textAlign: 'center', padding: '13px 18px', borderRadius: C.btn, background: P.accent, color: P.accentInk, fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>{ctaLabel}</span> : null} />

        {sysKind && (() => {
          // Collection/product templates render one live record at a time —
          // this picker lets an editor preview the template against any of them.
          const curCol = cat.collections.find((c2) => c2.id === st.sysCol) || cat.collections[0];
          const curPr = cat.products.find((p) => p.id === st.sysPid) || liveProds(cat)[0] || cat.products[0];
          const vaKind = sysKind === 'col' ? 'col' : sysKind === 'prod' ? 'prod' : null;
          const vaRows = vaKind === 'col'
            ? cat.collections.map((c2) => ({ id: c2.id, n: c2.n, sub: colCount(cat, c2.id) + ' pieces', active: curCol && c2.id === curCol.id, on: () => { send('sysNav', { page: 'sys-col', colId: c2.id }); setVaOpen(false); } }))
            : vaKind === 'prod'
              ? liveProds(cat).map((p) => ({ id: p.id, n: p.n, sub: fmtPr(p.pr), active: curPr && p.id === curPr.id, on: () => { send('sysNav', { page: 'sys-prod', pid: p.id }); setVaOpen(false); } }))
              : [];

          return (
            <>
              {!preview && SYS_BANNER_TXT[sysKind] && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{ position: 'relative', zIndex: 5, display: 'flex', alignItems: 'center', gap: 10, padding: '9px 16px', background: '#1A1D12', color: '#f4f6ec', fontFamily: "'Hanken Grotesk',sans-serif", fontSize: 11.5, fontWeight: 600 }}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="#C6F035" style={{ flexShrink: 0 }}><path d="M12 2l1.9 6.1L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2z" /></svg>
                  <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{SYS_BANNER_TXT[sysKind]}</span>
                  {vaKind && (curCol || curPr) && (
                    <div style={{ position: 'relative', flexShrink: 0 }}>
                      <div
                        onClick={(e) => { e.stopPropagation(); setVaOpen((v) => !v); }}
                        style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 12px', borderRadius: 99, background: 'rgba(198,240,53,0.14)', color: '#C6F035', fontSize: 11, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                      >
                        Viewing as: <b>{vaKind === 'col' ? (curCol && curCol.n) : (curPr && curPr.n)}</b>
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
                      </div>
                      {vaOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{ position: 'absolute', top: 34, right: 0, zIndex: 40, width: 250, maxHeight: 280, overflowY: 'auto', borderRadius: 14, background: '#f6f7f0', color: '#1b1e15', border: '1px solid rgba(27,30,21,0.12)', boxShadow: '0 18px 50px rgba(20,22,14,0.35)', padding: 6, cursor: 'default' }}
                        >
                          {vaRows.map((r) => (
                            <div
                              key={r.id}
                              onClick={r.on}
                              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 9, cursor: 'pointer', fontSize: 12, fontWeight: 600, ...(r.active ? { background: '#e9ebe0' } : {}) }}
                            >
                              <div style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.n}</div>
                              <div style={{ fontSize: 11, color: '#9a9e8c', flexShrink: 0 }}>{r.sub}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {(() => {
                const sysCtx = ctxFor({ id: '__sys' });
                const edit = preview ? null : {
                  sel,
                  onSel: (id) => send('sel', { id }),
                  onSysProp: (scope, key, val) => send('prop', { id: '__sys:' + scope, key, val }),
                };
                const sys = doc.sys || {};
                if (sysKind === 'services') return <ServicesPage ctx={sysCtx} sys={sys} />;
                if (sysKind === 'shop') return <ShopPage ctx={sysCtx} sys={sys} q={st.sysQ} edit={edit} />;
                if (sysKind === 'col') return curCol ? <CollectionPage ctx={sysCtx} sys={sys} col={curCol} edit={edit} /> : null;
                if (sysKind === 'cart' || sysKind === 'checkout') {
                  // Canvas shows a believable demo bag from the live catalog
                  const live = cat.products.filter((p) => !p.arch && p.stock > 0);
                  const demoCtx = {
                    ...sysCtx,
                    demoBag: live.slice(0, 2).map((p, i) => ({ pid: p.id, qty: i + 1, size: null })),
                    onCart: () => send('sysNav', { page: 'sys-cart' }),
                    onCheckout: () => send('sysNav', { page: 'sys-checkout' }),
                    onAccount: () => send('sysNav', { page: 'sys-account' }),
                  };
                  return sysKind === 'cart' ? <CartPage ctx={demoCtx} sys={sys} edit={edit} /> : <CheckoutPage ctx={demoCtx} sys={sys} edit={edit} brand={{ name: brandName, logo: !brandText && (doc.assets || {})['st-brand-logo'] ? doc.assets['st-brand-logo'] : null }} />;
                }
                if (sysKind === 'account') return <AccountPage ctx={{ ...sysCtx, onAccount: () => { } }} sys={sys} edit={edit} />;
                return <ProductPage ctx={{ ...sysCtx, onCart: () => send('sysNav', { page: 'sys-cart' }) }} sys={sys} product={curPr} edit={edit} />;
              })()}
            </>
          );
        })()}

        {!sysKind && sections.length === 0 && !building && (
          <div style={{ padding: '90px 40px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
            <div style={{ fontSize: 15, fontWeight: 600, opacity: 0.55 }}>Your page is empty</div>
            <div onClick={(e) => { e.stopPropagation(); send('lib', { at: null }); }}
              style={{ marginTop: 14, padding: '11px 20px', borderRadius: 99, background: '#1A1D12', color: '#C6F035', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
              + Add your first section
            </div>
          </div>
        )}

        {sections.map((sec, i) => renderSection(sec, i, sections.length - 1, false))}
        {!fn && !bareHeader && doc.footer && renderSection(doc.footer, sections.length, sections.length, 'footer')}

        {/* Funnel sticky order bar — price + Order now pinned while scrolling */}
        {fn && fn.bar !== false && (() => {
          const bp = cat.products.find((x) => x.id === fn.pid) || cat.products[0];
          if (!bp) return null;
          return (
            <div
              onClick={(e) => e.stopPropagation()}
              title="Sticky order bar — toggle it in Funnel settings"
              style={{ position: 'sticky', bottom: 0, zIndex: 40, display: 'flex', alignItems: 'center', gap: 14, padding: mob ? '10px 16px' : '12px 28px', background: P.ink, color: P.bg, fontFamily: F.b, boxShadow: '0 -10px 30px rgba(10,11,8,0.25)' }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: mob ? 12.5 : 13.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{bp.n}</div>
                <div style={{ fontSize: mob ? 12 : 13, fontWeight: 800, fontVariantNumeric: 'tabular-nums', opacity: 0.85 }}>
                  ৳{Number(bp.pr || 0).toLocaleString('en-IN')}{bp.was ? <span style={{ textDecoration: 'line-through', opacity: 0.55, marginLeft: 8, fontWeight: 600 }}>৳{Number(bp.was).toLocaleString('en-IN')}</span> : null}
                </div>
              </div>
              <div
                onClick={() => {
                  const q = fn.sections.find((s2) => s2.type === 'qform');
                  const el = q && els.current[q.id];
                  if (el) send('secOffset', { id: q.id, top: el.offsetTop });
                }}
                style={{ flexShrink: 0, padding: mob ? '10px 20px' : '11px 26px', borderRadius: 99, background: P.accent, color: P.accentInk, fontSize: mob ? 12.5 : 13.5, fontWeight: 800, cursor: 'pointer' }}
              >
                Order now
              </div>
            </div>
          );
        })()}

        {!preview && !sysKind && sections.length > 0 && (
          <div className="st-endzone" onClick={(e) => { e.stopPropagation(); send('lib', { at: null }); }}
            style={{ padding: 16, display: 'flex', justifyContent: 'center', cursor: 'pointer' }}>
            <div style={{ padding: '8px 16px', borderRadius: 99, border: '1.5px dashed currentColor', fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7, fontFamily: "'Hanken Grotesk',sans-serif" }}>
              + Add section
            </div>
          </div>
        )}
      </div>
      {!preview && (
        <LinkMarks
          rootRef={rootRef}
          find={findSec}
          uiLang={st.uiLang}
          onPick={(m) => send('linkPick', { kind: m.kind, id: m.sid, slide: m.slide || 0 })}
        />
      )}
    </ImgCtx.Provider>
  );
}
