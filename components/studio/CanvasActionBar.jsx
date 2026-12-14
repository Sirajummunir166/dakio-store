'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// The builder's small icon bars (owner, 2026-12-15: "compact, premium, icons
// only, never in the way of the design"): one under a clicked photo (change,
// crop, fit, remove background, remove) and one link icon under a clicked
// button. 22px tall, 12px icons, the name in a small tip on hover. Drawn on
// the canvas document's body, so a photo frame's overflow never clips it.

const ICONS = {
  photo: 'M15 8h.01M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM3 16l5-5c.93-.9 2.07-.9 3 0l5 5M14 14l1-1c.93-.9 2.07-.9 3 0l3 3',
  crop: 'M8 5v10a1 1 0 0 0 1 1h10M5 8h10a1 1 0 0 1 1 1v10',
  fill: 'M16 4h4v4M14 10l6-6M8 20H4v-4M4 20l6-6M16 20h4v-4M14 14l6 6M8 4H4v4M4 4l6 6',
  whole: 'M5 9h4V5M3 3l6 6M5 15h4v4M3 21l6-6M19 9h-4V5M15 9l6-6M19 15h-4v4M15 15l6 6',
  wand: 'M6 21 21 6l-3-3L3 18zM15 6l3 3M9 3a2 2 0 0 0 2 2 2 2 0 0 0-2 2 2 2 0 0 0-2-2 2 2 0 0 0 2-2M19 13a2 2 0 0 0 2 2 2 2 0 0 0-2 2 2 2 0 0 0-2-2 2 2 0 0 0 2-2',
  trash: 'M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3',
  link: 'M9 15l6-6M11 6l.46-.54a5 5 0 0 1 7.07 7.07l-.53.47M13 18l-.4.53a5.07 5.07 0 0 1-7.12 0 4.97 4.97 0 0 1 0-7.07L6 11',
  linkOff: 'M9 15l3-3m2-2 1-1M11 6l.46-.54a5 5 0 0 1 7.07 7.07l-.53.47M13 18l-.4.53a5.07 5.07 0 0 1-7.12 0 4.97 4.97 0 0 1 0-7.07L6 11M3 3l18 18',
};

const CSS = `
.st-ab{position:absolute;z-index:60;display:inline-flex;align-items:center;padding:2px;border-radius:99px;background:#1A1D12;box-shadow:0 6px 18px rgba(20,22,14,.28);transform:translateX(-50%);font-family:'Hanken Grotesk',sans-serif;}
.st-ab button{position:relative;width:18px;height:18px;padding:0;border:0;border-radius:99px;background:transparent;color:rgba(244,246,236,.82);display:flex;align-items:center;justify-content:center;cursor:pointer;}
.st-ab button:hover,.st-ab button:focus-visible{background:rgba(255,255,255,.14);color:#fff;outline:none;}
.st-ab button[data-warn]{color:#F09595;}
.st-ab button[data-busy]{opacity:.45;cursor:progress;}
.st-ab button::after{content:attr(data-tip);position:absolute;top:22px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:2px 6px;border-radius:5px;background:#1A1D12;color:#f4f6ec;font-size:11px;font-weight:600;line-height:1.4;pointer-events:none;opacity:0;transition:opacity .12s;}
.st-ab button:hover::after,.st-ab button:focus-visible::after{opacity:1;}
.st-ab i{width:1px;height:10px;margin:0 2px;background:rgba(255,255,255,.2);}
`;

function Icon({ d }) {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  );
}

// Where under `el` the bar sits, in the canvas document's coordinates; kept
// current with a frame loop while the bar shows (sections above can grow).
function useUnder(el) {
  const [pos, setPos] = useState(null);
  useEffect(() => {
    if (!el) { setPos(null); return undefined; }
    let raf = 0;
    const tick = () => {
      const r = el.getBoundingClientRect();
      const next = { left: Math.round(r.left + r.width / 2 + window.scrollX), top: Math.round(r.bottom + window.scrollY + 6) };
      setPos((p) => (p && p.left === next.left && p.top === next.top ? p : next));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [el]);
  return pos;
}

// actions: [{ key, icon, tip, onClick, warn?, busy? } | 'sep']
export default function CanvasActionBar({ anchor, actions, barRef }) {
  const pos = useUnder(anchor);
  const own = useRef(null);
  if (!anchor || !pos || typeof document === 'undefined') return null;
  const stop = (e) => e.stopPropagation();
  return createPortal(
    <div
      ref={(n) => { own.current = n; if (barRef) barRef.current = n; }}
      className="st-ab"
      data-studio="action-bar"
      role="toolbar"
      style={{ left: pos.left, top: pos.top }}
      onClick={stop}
      onDoubleClick={stop}
      onPointerDown={stop}
      // Keeps the caret in a button's text while its link icon is clicked.
      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
    >
      <style>{CSS}</style>
      {actions.map((a, i) => (a === 'sep' ? <i key={'s' + i} /> : (
        <button
          key={a.key}
          type="button"
          data-act={a.key}
          data-tip={a.tip}
          aria-label={a.tip}
          {...(a.warn ? { 'data-warn': '' } : {})}
          {...(a.busy ? { 'data-busy': '' } : {})}
          onClick={(e) => { e.stopPropagation(); if (!a.busy) a.onClick(); }}
        >
          <Icon d={ICONS[a.icon]} />
        </button>
      )))}
    </div>,
    document.body,
  );
}
