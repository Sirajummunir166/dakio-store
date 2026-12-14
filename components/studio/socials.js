// The footer's social links (2026-12-15, owner): any number of links, drawn as
// names or as icons. The site is read from the link's domain; a site we have no
// icon for shows the first letter of its name. The merchant's copy for its
// side panel is dakio-merchant src/store-studio/socials.js: keep the two lists alike.

export const SOCIAL_SITES = [
  { k: 'facebook', name: 'Facebook', hosts: ['facebook.com', 'fb.com', 'fb.me', 'fb.watch'] },
  { k: 'messenger', name: 'Messenger', hosts: ['m.me', 'messenger.com'] },
  { k: 'instagram', name: 'Instagram', hosts: ['instagram.com', 'instagr.am'] },
  { k: 'whatsapp', name: 'WhatsApp', hosts: ['wa.me', 'whatsapp.com'] },
  { k: 'youtube', name: 'YouTube', hosts: ['youtube.com', 'youtu.be'] },
  { k: 'tiktok', name: 'TikTok', hosts: ['tiktok.com'] },
  { k: 'x', name: 'X', hosts: ['x.com', 'twitter.com'] },
  { k: 'linkedin', name: 'LinkedIn', hosts: ['linkedin.com', 'lnkd.in'] },
  { k: 'pinterest', name: 'Pinterest', hosts: ['pinterest.com', 'pin.it'] },
  { k: 'threads', name: 'Threads', hosts: ['threads.net', 'threads.com'] },
  { k: 'telegram', name: 'Telegram', hosts: ['t.me', 'telegram.me', 'telegram.org'] },
];

// Stroke drawings on a 24 box (currentColor, round caps).
export const SOCIAL_ICONS = {
  facebook: ['M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z'],
  messenger: ['M3 20l1.3-3.9A9 8 0 1 1 7.7 19L3 20', 'M8 13l3-2l2 2l3-2'],
  instagram: ['M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5z', 'M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z', 'M17.5 6.5h.01'],
  whatsapp: ['M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21', 'M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1'],
  youtube: ['M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17', 'M10 15l5-3-5-3z'],
  tiktok: ['M21 7.917v4.034a9.948 9.948 0 0 1-5-1.951v4.5a6.5 6.5 0 1 1-8-6.326v4.326a2.5 2.5 0 1 0 4 2V3h4.083A6.005 6.005 0 0 0 21 7.917z'],
  x: ['M4 4l11.733 16H20L8.267 4z', 'M4 20l6.768-6.768', 'M13.228 10.772L20 4'],
  linkedin: ['M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z', 'M2 9h4v12H2z', 'M6 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0z'],
  pinterest: ['M8 20l4-9', 'M10.7 14c.437 1.263 1.43 2 2.55 2 2.071 0 3.75-1.554 3.75-4a5 5 0 1 0-9.7 1.7', 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z'],
  threads: ['M19 7.5C17.667 4.5 15.333 3 12 3 7 3 4 5.5 4 12s3.5 9 8 9 7-3 7-5-1-5-7-5c-2.5 0-3 1.25-3 2.5 0 1.5 1 2.5 2.5 2.5 2.5 0 3.5-1.5 3.5-5s-2-4-3-4-1.833.333-2.5 1'],
  telegram: ['M15 10l-4 4l6 6l4-16l-18 7l4 2l2 6l3-4'],
};

export const MAX_SOCIALS = 12;

// Only a web link is ever drawn (http or https); a bare "facebook.com/x" gets https.
export function socialHref(raw) {
  let v = String(raw || '').trim();
  if (!v) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = 'https://' + v.replace(/^\/+/, '');
  try {
    const u = new URL(v);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (!u.hostname.includes('.')) return null;
    return u.href;
  } catch {
    return null;
  }
}

// { k, name, letter, href } for one link, or null when it is not a web link.
export function socialOf(raw) {
  const href = socialHref(raw);
  if (!href) return null;
  const full = new URL(href).hostname.toLowerCase();
  const on = (h) => full === h || full.endsWith('.' + h);
  const site = SOCIAL_SITES.find((s) => s.hosts.some(on));
  const host = full.replace(/^(www|m|mobile|web)\./, '');
  if (site) return { k: site.k, name: site.name, letter: site.name[0], href };
  // Unknown site: its name is the domain's main word ("daraz.com.bd" → "Daraz").
  const parts = host.split('.');
  const word = parts.find((p, i) => i < parts.length - 1 && p.length > 2) || parts[0];
  const name = word.charAt(0).toUpperCase() + word.slice(1);
  return { k: null, name, letter: name.charAt(0), href };
}

// The footer's list: web links only, at most MAX_SOCIALS.
export function footerSocials(props) {
  const list = Array.isArray(props && props.socials) ? props.socials : [];
  return list
    .map((it) => ({ id: it && it.id, s: socialOf(it && it.url) }))
    .filter((x) => x.s)
    .slice(0, MAX_SOCIALS)
    .map((x, i) => ({ id: x.id || 'so' + i, ...x.s }));
}
