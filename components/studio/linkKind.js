// How the live site opens a resolved link href (menus, buttons, footer).
//   'tel' / 'mailto': the phone's dialer or the mail app, in place — never a
//                     new tab (a blank tab left behind is all that would do).
//   'web':            another site (http/https) — a new tab, without handing it
//                     this page (rel="noopener noreferrer").
//   'site':           this store's own pages and #anchors — same tab.
// Store Studio keeps phone and email links as { t: 'url', ref: 'tel:…' / 'mailto:…' }.

export function hrefKind(href) {
  const h = String(href || '').trim();
  if (/^tel:/i.test(h)) return 'tel';
  if (/^mailto:/i.test(h)) return 'mailto';
  if (/^https?:\/\//i.test(h)) return 'web';
  return 'site';
}

// Extra <a> attributes for an href.
export function linkAttrs(href) {
  return hrefKind(href) === 'web' ? { target: '_blank', rel: 'noopener noreferrer' } : {};
}

// True when the href leaves the store in a new tab.
export const opensNewTab = (href) => hrefKind(href) === 'web';
