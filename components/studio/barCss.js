// Styles of the builder's small icon bars (CanvasActionBar.jsx) and of the
// section hover tag; app/studio-canvas/page.js puts them on the canvas page
// once. A plain module (not 'use client'), so the page reads the text.
export const BAR_CSS = `
[data-ph]:empty::before{content:attr(data-ph);opacity:.55;pointer-events:none;}
.st-ab{display:inline-flex;align-items:center;padding:2px;border-radius:99px;background:#1A1D12;box-shadow:0 6px 18px rgba(20,22,14,.28);font-family:'Hanken Grotesk',sans-serif;line-height:1;}
.st-ab-at{position:absolute;z-index:60;}
.st-ab button{position:relative;width:18px;height:18px;padding:0;border:0;border-radius:99px;background:transparent;color:rgba(244,246,236,.82);display:flex;align-items:center;justify-content:center;cursor:pointer;}
.st-ab button:hover,.st-ab button:focus-visible{background:rgba(255,255,255,.14);color:#fff;outline:none;}
.st-ab button[data-ok]{color:#C6F035;}
.st-ab button[data-warn]{color:#F09595;}
.st-ab button[data-busy]{opacity:.45;cursor:progress;}
.st-ab button::after{content:attr(data-tip);position:absolute;top:22px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:2px 6px;border-radius:5px;background:#1A1D12;color:#f4f6ec;font-size:11px;font-weight:600;line-height:1.4;pointer-events:none;opacity:0;transition:opacity .12s;z-index:5;}
.st-ab-in button::after{top:auto;bottom:22px;left:0;transform:none;}
.st-ab-in.st-ab-down button::after{top:22px;bottom:auto;}
.st-ab button:hover::after,.st-ab button:focus-visible::after{opacity:1;}
.st-ab i{width:1px;height:10px;margin:0 2px;background:rgba(255,255,255,.2);}
.st-ab .st-ab-name{padding:0 6px 0 7px;color:rgba(244,246,236,.85);font-size:11px;font-weight:600;white-space:nowrap;}
`;
