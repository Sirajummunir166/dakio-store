'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { linkTargetOf } from './linkTarget.js';
import { canvasCopy } from './canvasCopy';
// Styles: barCss.js (the canvas page loads them once).

// The builder's small icon bars (owner, 2026-12-15: "compact, premium, icons
// only, never in the way of the design"): 22px tall, 12px icons, the name in
// a small tip on hover. Always shown in the builder, never on the live site:
//  - ActionBar inside every photo, bottom left (change, crop, fit, remove
//    background, remove; an empty photo: add);
//  - LinkMarks: one link icon under every button that has a link to pick,
//    green when it has one, red when not.

export const ICONS = {
  photo: 'M15 8h.01M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM3 16l5-5c.93-.9 2.07-.9 3 0l5 5M14 14l1-1c.93-.9 2.07-.9 3 0l3 3',
  crop: 'M8 5v10a1 1 0 0 0 1 1h10M5 8h10a1 1 0 0 1 1 1v10',
  fill: 'M16 4h4v4M14 10l6-6M8 20H4v-4M4 20l6-6M16 20h4v-4M14 14l6 6M8 4H4v4M4 4l6 6',
  whole: 'M5 9h4V5M3 3l6 6M5 15h4v4M3 21l6-6M19 9h-4V5M15 9l6-6M19 15h-4v4M15 15l6 6',
  wand: 'M6 21 21 6l-3-3L3 18zM15 6l3 3M9 3a2 2 0 0 0 2 2 2 2 0 0 0-2 2 2 2 0 0 0-2-2 2 2 0 0 0 2-2M19 13a2 2 0 0 0 2 2 2 2 0 0 0-2 2 2 2 0 0 0-2-2 2 2 0 0 0 2-2',
  trash: 'M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3',
  link: 'M9 15l6-6M11 6l.46-.54a5 5 0 0 1 7.07 7.07l-.53.47M13 18l-.4.53a5.07 5.07 0 0 1-7.12 0 4.97 4.97 0 0 1 0-7.07L6 11',
  linkOff: 'M9 15l3-3m2-2 1-1M11 6l.46-.54a5 5 0 0 1 7.07 7.07l-.53.47M13 18l-.4.53a5.07 5.07 0 0 1-7.12 0 4.97 4.97 0 0 1 0-7.07L6 11M3 3l18 18',
  plus: 'M12 5v14M5 12h14',
  // A photo with a plus: an empty photo's "add a photo" (owner, 2026-12-15).
  photoPlus: 'M15 8h.01M12.5 21H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v6.5M3 16l5-5c.93-.9 2.07-.9 3 0l4 4M16 19h6M19 16v6',
  pencil: 'M4 20h4L18.5 9.5a2.83 2.83 0 0 0-4-4L4 16zM13.5 6.5l4 4',
  palette: 'M12 21a9 9 0 0 1 0-18c4.97 0 9 3.58 9 8a5 5 0 0 1-5 5h-2a2 2 0 0 0-1 3.75A1.3 1.3 0 0 1 12 21M7.5 10.5h.01M12 7.5h.01M16.5 10.5h.01',
};

function Icon({ d }) {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  );
}

const stop = (e) => e.stopPropagation();

// actions: [{ key, icon, tip, onClick, ok?, warn?, busy? } | 'sep']
// inline: inside a photo (tips open upwards); name: a label before the icons.
export function ActionBar({ actions, inline = false, name = null, className = '', style }) {
  return (
    <div
      className={'st-ab' + (inline ? ' st-ab-in' : '') + (className ? ' ' + className : '')}
      data-studio="action-bar"
      role="toolbar"
      style={style}
      onClick={stop}
      onDoubleClick={stop}
      onPointerDown={stop}
      // Keeps the caret where it is while an icon is clicked.
      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
    >
      {name ? <span className="st-ab-name">{name}</span> : null}
      {name ? <i /> : null}
      {actions.map((a, i) => (a === 'sep' ? <i key={'s' + i} /> : (
        <button
          key={a.key}
          type="button"
          data-act={a.key}
          data-tip={a.tip}
          aria-label={a.tip}
          {...(a.ok ? { 'data-ok': '' } : {})}
          {...(a.warn ? { 'data-warn': '' } : {})}
          {...(a.busy ? { 'data-busy': '' } : {})}
          onClick={(e) => { e.stopPropagation(); if (!a.busy) a.onClick(); }}
        >
          <Icon d={ICONS[a.icon]} />
        </button>
      )))}
    </div>
  );
}

// A small photo's bar: drawn just under the photo (outside it) while the
// photo is hovered, on the canvas body so the frame's overflow never clips it.
export function FloatingBar({ anchor, actions, onEnter, onLeave, children = null }) {
  const [pos, setPos] = useState(null);
  useEffect(() => {
    if (!anchor) { setPos(null); return undefined; }
    let raf = 0;
    const tick = () => {
      const r = anchor.getBoundingClientRect();
      const next = { left: Math.round(r.left + window.scrollX), top: Math.round(r.bottom + window.scrollY + 4) };
      setPos((p) => (p && p.left === next.left && p.top === next.top ? p : next));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [anchor]);
  if (!anchor || !pos || typeof document === 'undefined') return null;
  return createPortal(
    <div className="st-ab-at" style={{ left: pos.left, top: pos.top, paddingTop: 0, display: 'flex', alignItems: 'center', gap: 6 }} onMouseEnter={onEnter} onMouseLeave={onLeave}>
      <ActionBar actions={actions} />
      {children}
    </div>,
    document.body,
  );
}

// A text is out of sight when an ancestor hides it inline (a hero slide not
// in view is opacity 0).
function hiddenUp(el, root) {
  for (let n = el; n && n !== root; n = n.parentElement) {
    const s = n.style;
    if (s && (s.opacity === '0' || s.visibility === 'hidden' || s.display === 'none')) return true;
  }
  return false;
}

// Every button text on the canvas (Editable marks it with data-sid / data-k)
// that has a link to pick gets an icon: under its button, or beside a text
// link (the announcement bar's). Read each frame, redrawn only on change.
export function LinkMarks({ rootRef, find, uiLang, onPick }) {
  const [marks, setMarks] = useState([]);
  const findRef = useRef(find);
  findRef.current = find;
  useEffect(() => {
    let raf = 0;
    let last = '';
    const tick = () => {
      const root = rootRef.current;
      const out = [];
      if (root) {
        const sx = window.scrollX;
        const sy = window.scrollY;
        root.querySelectorAll('[data-sid][data-k]').forEach((el) => {
          const sec = findRef.current(el.dataset.sid);
          const t = sec ? linkTargetOf(sec, el.dataset.k) : null;
          if (!t || hiddenUp(el, root)) return;
          const par = el.parentElement;
          const host = par && par.childElementCount === 1 && par.tagName === 'DIV' ? par : null;
          const r = (host || el).getBoundingClientRect();
          if (!r.width || !r.height) return;
          out.push({
            key: el.dataset.sid + '|' + el.dataset.k, sid: el.dataset.sid, kind: t.kind, slide: t.slide || 0, unset: t.unset, side: !host,
            left: Math.round(host ? r.left + r.width / 2 + sx : r.right + 6 + sx),
            top: Math.round(host ? r.bottom + 6 + sy : r.top + r.height / 2 + sy),
          });
        });
      }
      const key = JSON.stringify(out);
      if (key !== last) { last = key; setMarks(out); }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [rootRef]);
  if (typeof document === 'undefined' || !marks.length) return null;
  return createPortal(
    <>
      {marks.map((m) => (
        <ActionBar
          key={m.key}
          className="st-ab-at"
          style={{ left: m.left, top: m.top, transform: m.side ? 'translateY(-50%)' : 'translateX(-50%)' }}
          actions={[{
            key: 'link', icon: m.unset ? 'linkOff' : 'link', ok: !m.unset, warn: m.unset,
            tip: canvasCopy(m.unset ? 'Add link' : 'Change link', uiLang),
            onClick: () => onPick(m),
          }]}
        />
      ))}
    </>,
    document.body,
  );
}
