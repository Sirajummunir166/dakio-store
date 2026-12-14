'use client';
// Canvas-side (iframe child) postMessage bridge to the Store Studio chrome (dakio-merchant).
// Protocol (child → parent):
//   ready | editStart | prop {id,key,val} | brand {val} | sel {id} | act {a,id}
//   lib {at} | navMenus {label?} | goPage {id} | img {slotId,dataUrl} | imgDel {slotId} | height {px}
//   secOffset {id,top} | undo | redo
//   props {id,vals} (several props of one section in one write) | heroManual {id}
//   (the hero's handle turned "Match image shape" off: toast) | heroBox {id,w,h,mob}
//   heroSlide {id,i} (a slider's dot or arrow picked a slide in the builder)
// Parent → child: state {doc,curPage,device,preview,sel,building,heroSlide} | scrollToSec {id}

const MARK = 'dakio-studio';

export function send(t, payload = {}) {
  if (typeof window === 'undefined' || window.parent === window) return;
  window.parent.postMessage({ mark: MARK, t, ...payload }, '*');
}

export function listen(handler) {
  const fn = (ev) => {
    const d = ev.data;
    if (!d || d.mark !== MARK) return;
    handler(d);
  };
  window.addEventListener('message', fn);
  return () => window.removeEventListener('message', fn);
}
