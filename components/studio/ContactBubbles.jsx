'use client';
import { useEffect, useState } from 'react';
import { resolveBubbles, bubbleWords, BUBBLE_SIZE, BUBBLE_GAP, CHAT_OFFSET } from './bubbles';

// The floating WhatsApp and call bubbles (bubbles.js has the rules).
// Real links, so the tracking root's contact-click listener reports them
// (whatsapp_click / phone_call_click → Meta "Contact") with no code here.
//
// Placement matches the Website chat bubble (dakio-api widget.js): the same
// 56px circle and side offset, 12px above it when it is on in this corner, so
// the three line up as one column. `--dk-bottom-bar` (set by a page's own
// sticky bar, e.g. the product page's Add to bag bar) lifts the whole column.
// z-index 190: above page content and the product bar (60), under the cart
// drawer (200) and the phone menu.

export const WA_PATH = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z';
export const PHONE_PATH = 'M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 011 1V20a1 1 0 01-1 1C10.61 21 3 13.39 3 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.57 3.57a1 1 0 01-.25 1.02l-2.2 2.2z';
export const WA_GREEN = '#25D366';

const D = CHAT_OFFSET.desk;
const M = CHAT_OFFSET.phone;
const S = BUBBLE_SIZE;
const G = BUBBLE_GAP;
const CSS = `
.dkb{position:fixed;z-index:190;display:flex;flex-direction:column-reverse;gap:${G}px;transition:bottom .28s cubic-bezier(.16,1,.3,1);bottom:calc(${D}px + env(safe-area-inset-bottom, 0px) + var(--dk-bottom-bar, 0px))}
.dkb.r{right:calc(${D}px + env(safe-area-inset-right, 0px))}.dkb.l{left:calc(${D}px + env(safe-area-inset-left, 0px))}
.dkb.chat{bottom:calc(${D + S + G}px + var(--dk-bottom-bar, 0px))}.dkb.chat.r{right:${D}px}.dkb.chat.l{left:${D}px}
.dkb a{position:relative;width:${S}px;height:${S}px;border-radius:50%;display:flex;align-items:center;justify-content:center;text-decoration:none;box-shadow:0 6px 24px rgba(0,0,0,.22);transition:transform .15s;-webkit-tap-highlight-color:transparent;outline:none}
.dkb a svg{width:28px;height:28px;display:block}
.dkb a:hover{transform:scale(1.06)}
.dkb a:focus-visible{box-shadow:0 0 0 3px #fff,0 0 0 6px #16181d,0 6px 24px rgba(0,0,0,.22)}
.dkb .wa{background:${WA_GREEN};color:#fff}
.dkb .tip{position:absolute;top:50%;transform:translateY(-50%);white-space:nowrap;padding:6px 11px;border-radius:99px;background:#16181d;color:#fff;font:600 13px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans Bengali","Hind Siliguri",sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.18);opacity:0;pointer-events:none;transition:opacity .15s}
.dkb.r .tip{right:calc(100% + 10px)}.dkb.l .tip{left:calc(100% + 10px)}
@media (hover:hover){.dkb a:hover .tip,.dkb a:focus-visible .tip{opacity:1}}
@media (prefers-reduced-motion:no-preference){.dkb a{animation:dkbIn .4s cubic-bezier(.16,1,.3,1) backwards}.dkb a:nth-child(2){animation-delay:.06s}}
@keyframes dkbIn{from{opacity:0;transform:translateY(14px) scale(.85)}}
@media (max-width:767px){.dkb.d{display:none}}
@media (min-width:768px){.dkb.m{display:none}}
@media (max-width:480px){
.dkb{bottom:calc(${M}px + env(safe-area-inset-bottom, 0px) + var(--dk-bottom-bar, 0px))}
.dkb.r{right:calc(${M}px + env(safe-area-inset-right, 0px))}.dkb.l{left:calc(${M}px + env(safe-area-inset-left, 0px))}
.dkb.chat{bottom:calc(${M + S + G}px + var(--dk-bottom-bar, 0px))}.dkb.chat.r{right:${M}px}.dkb.chat.l{left:${M}px}
}`;

export function BubbleIcon({ k }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d={k === 'wa' ? WA_PATH : PHONE_PATH} /></svg>
  );
}

/**
 * `chat`: { on, pos } of the Website chat on this page. `accent`/`accentInk`:
 * the theme's button colours, for the call bubble.
 */
export default function ContactBubbles({ doc, store, chat, system, embed, funnel, lang, accent, accentInk }) {
  // `{page}` in the WhatsApp message: the tab's title, read once mounted (the
  // first render matches the server's) and again on the click itself — the
  // title can stream in after the page has hydrated.
  const [title, setTitle] = useState('');
  useEffect(() => { setTitle(document.title || ''); }, []);
  const args = { doc, store, chat, system, embed, funnel };
  const r = resolveBubbles({ ...args, pageTitle: title });
  if (!r) return null;
  const w = bubbleWords(lang);
  const cls = ['dkb', r.pos === 'left' ? 'l' : 'r', r.aboveChat ? 'chat' : '', r.show === 'mobile' ? 'm' : r.show === 'desktop' ? 'd' : ''].filter(Boolean).join(' ');
  return (
    <>
      <style>{CSS}</style>
      <div className={cls} data-dk-bubbles="">
        {r.items.map((it) => (it.k === 'wa' ? (
          <a key="wa" className="wa" href={it.href} target="_blank" rel="noopener noreferrer" aria-label={w.waAria}
            onClick={(e) => { const now = resolveBubbles({ ...args, pageTitle: document.title || '' }); const wa = now && now.items.find((x) => x.k === 'wa'); if (wa) e.currentTarget.href = wa.href; }}>
            <BubbleIcon k="wa" /><span className="tip" aria-hidden="true">{w.wa}</span>
          </a>
        ) : (
          <a key="call" className="call" href={it.href} aria-label={w.callAria} style={{ background: accent || '#16181d', color: accentInk || '#fff' }}>
            <BubbleIcon k="call" /><span className="tip" aria-hidden="true">{w.call}</span>
          </a>
        )))}
      </div>
    </>
  );
}
