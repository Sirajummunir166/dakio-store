'use client';
import { useContext, useEffect, useRef, useState } from 'react';
import { send } from './bridge';
import { canvasCopy } from './canvasCopy';
import { ImgCtx } from './ImageSlot';
import { clampHeroHeight, heroHeightRange } from './heroHeight';

// Builder-only drag handle on the full-bleed hero's bottom edge. Dragging
// changes the height live (the hero draws `draft` while it is set); letting
// go commits ONE edit through the same path as inline text (editStart pushes
// one undo snapshot, prop writes the value), so one undo reverses one drag
// and autosave picks it up. Double-click resets to the default; arrow keys
// nudge by 10px. The computer and phone views each set their own height
// (h / hm, heroHeight.js).
//
// It sits a little above the edge, in the middle: clear of the next
// section's "+" insert button (on the edge itself), the toolbar (top right),
// and the crop controls (bottom left / right) — and it hides while cropping.
//
// "Match image shape" (heroFit.js): while it is on (`fitting`), `saved` is the
// height the banner is drawn at now. Dragging (or an arrow key) turns it off
// and starts the manual height from there, in the same ONE undo step: fit
// false, this device's height, and the other device's height at what it
// showed (`other`), so neither view jumps. The chrome shows a toast
// (heroManual). Double-click / Home reset only a manual height.
export default function HeroResize({ secId, imgId, mob, saved, draft, setDraft, sel, fitting = false, other = null }) {
  const img = useContext(ImgCtx);
  const dragRef = useRef(null);
  const timer = useRef(null);
  const [dragging, setDragging] = useState(false);
  const tx = (s) => canvasCopy(s, img.uiLang);
  const r = heroHeightRange(mob);
  const cur = draft ?? saved;
  useEffect(() => () => clearTimeout(timer.current), []);

  if (img.cropTarget === imgId) return null;

  const commit = (val) => {
    if (fitting && val == null) { setDraft(null); return; }
    const v = val == null ? null : clampHeroHeight(val, mob);
    if (!fitting && (v === saved || (v == null && saved === r.def))) { setDraft(null); return; }
    // Keep drawing the new height until the doc comes back with it (the
    // hero clears the draft when the saved value changes).
    setDraft(v == null ? r.def : v);
    send('editStart');
    if (fitting) {
      send('props', { id: secId, vals: { fit: false, [r.key]: v, ...(other ? { [other.key]: other.val } : {}) } });
      send('heroManual', { id: secId });
    } else send('prop', { id: secId, key: r.key, val: v });
    // Should the chrome never answer, stop showing a height that wasn't kept.
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { if (!dragRef.current) setDraft(null); }, 2500);
  };

  const onPointerDown = (e) => {
    if (e.button != null && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not every pointer can be captured */ }
    clearTimeout(timer.current);
    dragRef.current = { y: e.clientY, h: cur, moved: false };
    setDragging(true);
    setDraft(cur);
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 2) d.moved = true;
    setDraft(clampHeroHeight(d.h + dy, mob));
  };
  const end = (e) => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    setDragging(false);
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    if (!d.moved || e.type === 'pointercancel') { setDraft(null); return; }
    commit(clampHeroHeight(d.h + (e.clientY - d.y), mob));
  };
  const onKeyDown = (e) => {
    const step = e.shiftKey ? 50 : 10;
    if (e.key === 'ArrowUp') { e.preventDefault(); commit(cur - step); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); commit(cur + step); }
    else if (e.key === 'Home') { e.preventDefault(); commit(null); }
  };

  const label = fitting
    ? tx('Drag to set your own banner height (turns off Match image shape)')
    : tx('Drag to change the banner height · double-click to reset');

  return (
    <>
      {dragging && (
        // The edge being dragged, and the size it will be.
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 0, borderBottom: '2px dashed #C6F035', zIndex: 25, pointerEvents: 'none' }} />
      )}
      <div
        data-hero-resize
        role="slider"
        aria-orientation="vertical"
        aria-label={tx('Banner height')}
        aria-valuemin={r.min}
        aria-valuemax={r.max}
        aria-valuenow={cur}
        aria-valuetext={cur + 'px'}
        tabIndex={0}
        title={label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={end}
        onPointerCancel={end}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => { e.stopPropagation(); commit(null); }}
        onKeyDown={onKeyDown}
        // Shown on hover (page.js: .st-sec:hover), when selected, or while dragging
        className={'st-hero-rs' + (sel || dragging ? ' on' : '')}
        style={{
          position: 'absolute', left: '50%', bottom: 18, transform: 'translateX(-50%)', zIndex: 26,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: 64, height: 18, borderRadius: 99, boxSizing: 'border-box',
          background: dragging ? '#C6F035' : '#1A1D12', border: '1.5px solid ' + (dragging ? '#1A1D12' : 'rgba(198,240,53,0.85)'),
          boxShadow: '0 6px 18px rgba(20,22,14,0.4)', cursor: 'row-resize', touchAction: 'none', userSelect: 'none',
        }}
      >
        <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden="true" style={{ display: 'block', pointerEvents: 'none' }}>
          <path d="M1 2h20M1 6h20" stroke={dragging ? '#1A1D12' : '#C6F035'} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        {dragging && (
          <div style={{ position: 'absolute', bottom: 26, left: '50%', transform: 'translateX(-50%)', padding: '4px 10px', borderRadius: 99, background: '#1A1D12', color: '#C6F035', fontFamily: "'Hanken Grotesk',sans-serif", fontSize: 11, fontWeight: 800, letterSpacing: '0.3px', whiteSpace: 'nowrap', pointerEvents: 'none', boxShadow: '0 6px 16px rgba(20,22,14,0.35)' }}>
            {cur} px
          </div>
        )}
      </div>
    </>
  );
}
