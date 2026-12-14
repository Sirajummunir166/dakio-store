'use client';
import { useEffect, useId, useRef, useState } from 'react';

// The header's right side and the phone menu (DAKIO_SERVICES_WEBSITE_PLAN.md W0).
// Shared by the public site (PublicSite) and the editor canvas (StudioCanvas),
// so what the owner edits is what visitors get.
//
// `doc.menus.bar` (optional) sets the header's mode:
//   { mode: 'shop' | 'service', cta: { label, link } | null, wa: bool, call: bool }
// 'shop' (the default, and every site made before W0) keeps search, cart and
// account. 'service' shows the business's main button plus WhatsApp and call.

const WORDS = {
  en: { menu: 'Menu', close: 'Close menu', contact: 'Contact us', book: 'Book now', call: 'Call', whatsapp: 'WhatsApp', viewAll: 'View all', subOf: (l) => `${l}: subcategories` },
  bn: { menu: 'মেনু', close: 'মেনু বন্ধ করুন', contact: 'যোগাযোগ করুন', book: 'বুক করুন', call: 'কল করুন', whatsapp: 'হোয়াটসঅ্যাপ', viewAll: 'সব দেখুন', subOf: (l) => `${l}: সাব-ক্যাটাগরি` },
};
export const headerWords = (lang) => WORDS[lang === 'bn' ? 'bn' : 'en'];

/** The header settings, safe whatever the doc holds. */
export function barOf(doc) {
  const b = doc?.menus?.bar && typeof doc.menus.bar === 'object' ? doc.menus.bar : {};
  const cta = b.cta && typeof b.cta === 'object' && typeof b.cta.label === 'string' && b.cta.label.trim() ? { label: b.cta.label.trim().slice(0, 40), link: b.cta.link || null } : null;
  return { mode: b.mode === 'service' ? 'service' : 'shop', cta, wa: b.wa !== false, call: b.call === true };
}

/** The first Contact section's phone, as digits with the country code (8801…), or null. */
export function contactDigits(doc) {
  for (const pg of doc?.pages || []) {
    const s = (pg.sections || []).find((x) => x.type === 'contact');
    if (s && s.props && s.props.phone) {
      const d = String(s.props.phone).replace(/\D/g, '');
      if (d) return d.startsWith('0') ? '88' + d : d;
    }
  }
  return null;
}

/**
 * The link the main button follows: the owner's, else the booking page when
 * the business takes bookings online (W2), else WhatsApp, else the first
 * Contact section. `business` is the store's summary from the API.
 */
export function ctaLinkOf(doc, bar, business = null) {
  if (bar.cta?.link) return bar.cta.link;
  if (business?.booking?.on) return { t: 'book', ref: 'any' };
  if (contactDigits(doc)) return { t: 'wa', ref: 'chat' };
  for (const pg of doc?.pages || []) {
    const s = (pg.sections || []).find((x) => x.type === 'contact' && !x.hidden);
    if (s) return { t: 'sec', ref: pg.id, sec: s.id };
  }
  return null;
}

/** The main button's words: the owner's, else "Book now" when it books, else "Contact us". */
export function ctaLabelOf(bar, words, business = null) {
  if (bar.cta?.label) return bar.cta.label;
  return business?.booking?.on && !bar.cta?.link ? words.book : words.contact;
}

const ico = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' };
export const WaIcon = () => <svg {...ico}><path d="M21 15a4 4 0 01-4 4H8l-5 3V6a4 4 0 014-4h10a4 4 0 014 4v9z" /></svg>;
export const CallIcon = () => <svg {...ico}><path d="M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1.9.4 1.8.7 2.7a2 2 0 01-.5 2.1L8 9.8a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.5c.9.3 1.8.6 2.7.7a2 2 0 011.7 2z" /></svg>;
export const MenuIcon = () => <svg {...ico}><path d="M4 7h16M4 12h16M4 17h16" /></svg>;
const CloseIcon = () => <svg {...ico}><path d="M6 6l12 12M18 6L6 18" /></svg>;
const Chevron = ({ size = 10, open = false }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    style={{ display: 'block', transition: 'transform .18s', transform: open ? 'rotate(180deg)' : 'none' }}><path d="M6 9l6 6 6-6" /></svg>
);

// A link that is either a real href (public site) or a click handler (canvas).
// `ext`: another site, opened in a new tab (phone and email links never are).
const linkProps = (x) => ({
  href: x.href || '#',
  ...(x.ext ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
  onClick: (e) => { if (x.onClick) { e.preventDefault(); e.stopPropagation(); x.onClick(); } else if (!x.href) e.preventDefault(); },
});

/**
 * A header menu item with a dropdown of subcategories (menuTree.js). The label
 * still links to the parent category; the chevron button opens the list.
 * Opens on hover and on keyboard focus; Escape closes it (focus returns to
 * the chevron), ArrowDown/ArrowUp move through the rows, Tab out closes it.
 * The rows are always in the page (hidden when closed), so search engines
 * still see every subcategory link.
 *
 * `item`: { label, href, ext, onClick, style } — the parent link.
 * `rows`: [{ id, label, href, onClick }] — subcategories; `viewAll` (the
 * parent again, as a first row) is optional.
 */
export function NavDropdown({ item, rows, viewAll = null, P, C, base, words }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const btn = useRef(null);
  const timer = useRef(null);
  const skipFocus = useRef(false);
  const menuId = useId();
  useEffect(() => () => clearTimeout(timer.current), []);
  const show = () => { clearTimeout(timer.current); setOpen(true); };
  const hideSoon = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(false), 140); };
  const rowsEls = () => [...(wrap.current?.querySelectorAll('[data-dd-row]') || [])];
  const move = (d) => {
    const els = rowsEls();
    if (!els.length) return;
    const i = els.indexOf(document.activeElement);
    els[i < 0 ? (d > 0 ? 0 : els.length - 1) : (i + d + els.length) % els.length].focus();
  };
  const onKeyDown = (e) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault(); e.stopPropagation();
      setOpen(false);
      if (wrap.current?.contains(document.activeElement) && document.activeElement !== btn.current) { skipFocus.current = true; btn.current?.focus(); }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (open) move(1);
      else { setOpen(true); requestAnimationFrame(() => move(1)); }
    } else if (e.key === 'ArrowUp' && open) {
      e.preventDefault(); move(-1);
    }
  };
  const radius = Math.min(C?.rs ?? 12, 12);
  const hover = 'color-mix(in oklab, ' + P.ink + ' 7%, ' + P.bg + ')';
  const all = viewAll ? [{ ...viewAll, id: '__all', all: true }, ...rows] : rows;
  return (
    <div
      ref={wrap}
      data-nav-dropdown=""
      onMouseEnter={show}
      onMouseLeave={hideSoon}
      onFocus={() => { if (skipFocus.current) { skipFocus.current = false; return; } show(); }}
      onBlur={(e) => { if (!wrap.current?.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={onKeyDown}
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 4 }}
    >
      <a {...linkProps(item)} className="studio-nav-link" style={{ whiteSpace: 'nowrap', color: 'inherit', textDecoration: 'none', ...(item.style || {}) }}>{item.label}</a>
      <button
        ref={btn}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={words.subOf(item.label)}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); clearTimeout(timer.current); setOpen((v) => !v); }}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, padding: 0, margin: 0, border: 'none', background: 'none', color: 'inherit', cursor: 'pointer', borderRadius: 4 }}
      >
        <Chevron open={open} />
      </button>
      <div id={menuId} hidden={!open} style={{ position: 'absolute', top: '100%', left: -14, paddingTop: 12, zIndex: 60 }}>
        <style>{'[data-nav-dropdown] [data-dd-row]:hover,[data-nav-dropdown] [data-dd-row]:focus-visible{background:var(--dd-hover);outline:none}'}</style>
        <ul style={{ '--dd-hover': hover, listStyle: 'none', margin: 0, padding: 6, minWidth: 200, maxWidth: 300, maxHeight: '60vh', overflowY: 'auto', background: P.bg, color: P.ink, border: '1px solid ' + base.line, borderRadius: radius, boxShadow: '0 18px 50px rgba(20,22,14,0.18)', textAlign: 'left' }}>
          {all.map((r) => (
            <li key={r.id} style={r.all && rows.length ? { borderBottom: '1px solid ' + base.line, marginBottom: 4, paddingBottom: 4 } : undefined}>
              <a data-dd-row="" {...linkProps(r)} onClickCapture={() => setOpen(false)}
                style={{ display: 'block', padding: '9px 12px', borderRadius: Math.min(radius, 8), color: 'inherit', textDecoration: 'none', fontSize: 13, fontWeight: r.all ? 700 : 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {r.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * The business header's right side: the main button, then WhatsApp and call.
 * `on.cta / on.wa / on.call` are click handlers (the canvas routes them over
 * the bridge); `hrefs` are real links for the public site.
 */
export function ServiceActions({ bar, label, P, C, mob, hasWa, hasCall, hrefs = {}, on = {}, words }) {
  const btn = { display: 'inline-flex', alignItems: 'center', padding: mob ? '8px 14px' : '10px 20px', borderRadius: C?.btn ?? 99, background: P.accent, color: P.accentInk, fontSize: mob ? 12.5 : 13, fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap', cursor: 'pointer', border: 'none', fontFamily: 'inherit' };
  const iconLink = { display: 'flex', color: 'inherit', textDecoration: 'none', cursor: 'pointer' };
  const A = ({ href, onClick, style, title, children, ext }) => (href
    ? <a href={href} onClick={onClick} style={style} title={title} {...(ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{children}</a>
    : <span onClick={onClick} style={style} title={title}>{children}</span>);
  return (
    <div data-header-mode="service" style={{ display: 'flex', gap: mob ? 12 : 16, alignItems: 'center' }}>
      {bar.wa && hasWa && !mob ? <A href={hrefs.wa} ext onClick={on.wa} style={iconLink} title={words.whatsapp}><WaIcon /></A> : null}
      {bar.call && hasCall ? <A href={hrefs.call} onClick={on.call} style={iconLink} title={words.call}><CallIcon /></A> : null}
      <A href={hrefs.cta} ext={hrefs.ctaExt} onClick={on.cta} style={btn}>{label}</A>
    </div>
  );
}

/**
 * The phone menu: a drawer from the right with the header links, and — for a
 * business — the main button, WhatsApp and call. An item with `children`
 * (subcategories, menuTree.js) is an expandable group, tapped open; its
 * optional `viewAll` row opens the parent category. Closes on Escape, on the
 * backdrop, and when a link is followed.
 */
export function MobileMenu({ open, onClose, items, P, F, C, base, words, footer = null }) {
  // The one subcategory group open in the drawer (items[].children).
  const [openId, setOpenId] = useState(null);
  useEffect(() => {
    if (!open) return undefined;
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div data-mobile-menu role="dialog" aria-modal="true" aria-label={words.menu} style={{ position: 'fixed', inset: 0, zIndex: 2147483646 }}>
      <style>{'@keyframes shpFade{0%{opacity:0}100%{opacity:1}}@keyframes shpSlide{0%{transform:translateX(100%)}100%{transform:translateX(0)}}'}</style>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(10,11,8,0.45)', animation: 'shpFade .2s ease both' }} />
      <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 'min(84vw, 340px)', background: P.bg, color: P.ink, display: 'flex', flexDirection: 'column', animation: 'shpSlide .25s cubic-bezier(.16,1,.3,1) both', fontFamily: F.b }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '14px 16px' }}>
          <button type="button" onClick={onClose} aria-label={words.close} style={{ display: 'flex', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 6 }}><CloseIcon /></button>
        </div>
        <nav style={{ display: 'flex', flexDirection: 'column', padding: '0 8px', overflowY: 'auto', flex: 1 }}>
          {items.map((it) => {
            const kids = it.children || [];
            const rowStyle = { padding: '14px 12px', fontSize: 16, fontWeight: it.active ? 700 : 600, color: 'inherit', textDecoration: 'none', cursor: 'pointer' };
            const follow = (x) => (e) => { if (x.onClick) { e.preventDefault(); x.onClick(); } onClose(); };
            const link = (
              <a key={it.id} href={it.href || undefined} onClick={follow(it)} {...(it.ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                style={kids.length ? { ...rowStyle, flex: 1, minWidth: 0 } : { ...rowStyle, borderBottom: '1px solid ' + base.line }}>
                {it.label}
              </a>
            );
            if (!kids.length) return link;
            // A category with subcategories (menuTree.js): the label opens the
            // category, the chevron opens the group in place.
            const isOpen = openId === it.id;
            const groupId = 'mm-sub-' + it.id;
            const subRows = [...(it.viewAll ? [{ ...it.viewAll, id: '__all', all: true }] : []), ...kids];
            return (
              <div key={it.id} data-mobile-group="" style={{ borderBottom: '1px solid ' + base.line }}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  {link}
                  <button type="button" aria-expanded={isOpen} aria-controls={groupId} aria-label={words.subOf(it.label)}
                    onClick={() => setOpenId(isOpen ? null : it.id)}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, flexShrink: 0, border: 'none', background: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}>
                    <Chevron size={14} open={isOpen} />
                  </button>
                </div>
                <div id={groupId} hidden={!isOpen} style={{ padding: '0 0 10px 12px' }}>
                  {subRows.map((r) => (
                    <a key={r.id} href={r.href || undefined} onClick={follow(r)}
                      style={{ display: 'block', padding: '10px 12px', fontSize: 15, fontWeight: r.all ? 700 : 500, color: 'inherit', textDecoration: 'none', cursor: 'pointer', borderLeft: '2px solid ' + base.line }}>
                      {r.label}
                    </a>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>
        {footer ? <div style={{ padding: 16, borderTop: '1px solid ' + base.line, display: 'flex', flexDirection: 'column', gap: 10 }}>{footer}</div> : null}
      </div>
    </div>
  );
}
