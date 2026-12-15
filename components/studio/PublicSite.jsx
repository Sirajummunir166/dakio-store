'use client';
import { useEffect, useRef, useState } from 'react';
import { co, resolveTheme } from './theme';
import { ImgCtx } from './ImageSlot';
import { SECTION_COMPONENTS } from './sections';
import { ShopPage, CollectionPage, ProductPage } from './system/SystemPages';
import { CartPage, CheckoutPage, AccountPage, sys10, checkoutPays } from './system/CommercePages';
import { ServicesPage, ServicePage } from './system/ServicePages';
import { BookPage, EnquirePage, BookingStatusPage } from './system/BookingPages';
import CartPanel from './CartPanel';
import { cartCount, onCartChange, addToCart, getCart, setQty } from './cartStore';
import { orderVariantId } from './variants';
import { useTracking } from '../tracking/TrackingRoot';
import { contactEventFor } from '../../lib/tracking/events';
import { itemFromStudio, listPayload } from '../../lib/tracking/items';
import { catProduct } from './addOns';
import { optImg, toStudioCatalog } from './publicCatalog';
import { sanitizeThemeUrl } from '../../lib/theme/sanitizeThemeUrl';
import { siteText } from './siteText';
import { barOf, contactDigits, ctaLinkOf, ctaLabelOf, headerWords, ServiceActions, MobileMenu, MenuIcon, WaIcon, CallIcon, NavDropdown } from './SiteHeaderParts';
import { headerMenuTree } from './menuTree';
import { hrefKind, linkAttrs, opensNewTab } from './linkKind';
import { annFor } from './annBar';
import ContactBubbles from './ContactBubbles';
import { useStoreInfo } from '../StoreInfo';
import { storeInfoOf } from '../../lib/storeInfo';
import { logoSlotFor } from './brandLogo';
import { brandFontHref, wordmarkLook } from './brandFont';

// Public renderer for a published Store Studio site — the same section components
// the studio canvas uses, in preview mode (no editing affordances), with real
// navigation instead of the postMessage bridge.
//
// basePath: '/{tenantSlug}' on the path-based tree, '' on a custom domain.

const API = process.env.NEXT_PUBLIC_API_URL || 'https://dakio-api-production.up.railway.app/api';
const MOBILE_QUERY = '(max-width: 767px)';

// Hanken Grotesk is always needed (hardcoded UI bits in sections); the rest per pair.
const FONT_HREF = {
  clean: 'family=Hanken+Grotesk:wght@400;500;600;700;800',
  editorial: 'family=Hanken+Grotesk:wght@400;500;600;700;800&family=Instrument+Serif',
  bold: 'family=Hanken+Grotesk:wght@400;500;600;700;800&family=Archivo:wght@500;600;700;800;900',
  boutique: 'family=Hanken+Grotesk:wght@400;500;600;700;800&family=Cormorant+Garamond:wght@500;600;700&family=Karla:wght@400;500;600;700',
  banglam: 'family=Hanken+Grotesk:wght@400;500;600;700;800&family=Noto+Sans+Bengali:wght@400;500;600;700',
  banglas: 'family=Hanken+Grotesk:wght@400;500;600;700;800&family=Noto+Sans+Bengali:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@500;600;700',
  friendly: 'family=Hanken+Grotesk:wght@400;500;600;700;800&family=Poppins:wght@400;500;600;700;800&family=Hind+Siliguri:wght@400;500;600;700',
  modern: 'family=Hanken+Grotesk:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Hind+Siliguri:wght@400;500;600;700',
  soft: 'family=Hanken+Grotesk:wght@400;500;600;700;800&family=Outfit:wght@400;500;600;700;800&family=DM+Sans:wght@400;500;600;700;800&family=Hind+Siliguri:wght@400;500;600;700',
  crisp: 'family=Hanken+Grotesk:wght@400;500;600;700;800&family=Manrope:wght@400;500;600;700;800&family=Hind+Siliguri:wght@400;500;600;700',
  fresh: 'family=Hanken+Grotesk:wght@400;500;600;700;800&family=Fraunces:wght@500;600;700&family=DM+Sans:wght@400;500;600;700;800&family=Hind+Siliguri:wght@400;500;600;700',
};

// `system` (Phase 8): render a store system page instead of a doc page —
// { kind: 'shop'|'col'|'prod', col?, product?, q? } with nav + footer intact.
// `extra`: add-ons the products' pairings carried that are not among `products`
// (Goes well with) — the bag resolves them; no grid lists them.
// `services` (W1): the store's live Services for the Services section and pages; `business`: the store's business summary.
// `previewToken`: the shared draft-preview link (app/[slug]/studio-preview) —
// page links stay inside the preview so a reviewer sees draft pages (SST-45).
export default function PublicSite({ doc, pageId, basePath = '', products = [], collections = [], extra = [], system = null, storeSlug = null, store = null, services = [], business = null, previewToken = null, standalone = false, embed = false, carry = '' }) {
  // The booking link (DAKIO_BOOKING_LINK_PLAN.md): `standalone` is a business with no
  // website (a stand-in site: the name leads back to booking); `embed` is the page inside
  // another site through book.js (no header or footer; it tells the outer page its height);
  // `carry` is the query the next booking page keeps (?embed=1&lang=en).
  useEffect(() => {
    if (!embed || typeof window === 'undefined') return undefined;
    window.__dkOff = true; // no chat bubble inside another site
    if (window.parent === window) return undefined;
    const send = () => window.parent.postMessage({ type: 'dakio-book-height', height: Math.ceil(document.documentElement.scrollHeight) }, '*');
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(send) : null;
    ro?.observe(document.body);
    send();
    return () => ro?.disconnect();
  }, [embed]);
  const [mob, setMob] = useState(false);
  const [annNow, setAnnNow] = useState(null);
  useEffect(() => { setAnnNow(Date.now()); }, []);
  // Tracking (components/tracking) — also where the store's currency comes
  // from: most Studio routes never receive the store object.
  const tk = useTracking();
  // The store's chat corner and phone (both layouts provide them; checkout also passes `store`).
  const info = useStoreInfo() || storeInfoOf(store);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const apply = () => setMob(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  const theme = doc.theme || {};
  // The page's language (W0c): the site's built-in words follow theme.lang; so do
  // screen readers and search engines (the root layout renders lang="en").
  useEffect(() => { document.documentElement.lang = theme.lang === 'bn' ? 'bn' : 'en'; }, [theme.lang]);
  const tx = siteText(theme.lang);
  const { P, F, C, tsM, denM, shCard } = resolveTheme(theme);
  const padX = mob ? 20 : 48;
  const page = doc.pages.find((p) => p.id === pageId) || doc.pages[0];
  const base = co('base', P);
  const brandText = (theme.brandMode ?? 'text') !== 'image';
  const brandName = theme.brandName ?? 'Store';
  const wm = wordmarkLook(theme, F, Math.max(F.hw, 600));
  const assets = doc.assets || {};

  const pageHref = (id) => {
    const pg = doc.pages.find((p) => p.id === id);
    if (previewToken) return `${basePath}/studio-preview?token=${encodeURIComponent(previewToken)}${pg && pg.id !== 'home' ? '&page=' + encodeURIComponent(pg.id) : ''}`;
    if (!pg || pg.slug === '/') return basePath || '/';
    return basePath + pg.slug;
  };

  // WhatsApp number comes from the first Contact section anywhere on the site
  const waDigits = () => contactDigits(doc);

  // Resolve a stored link to an href. Deleted targets fall back gracefully:
  // a missing section scrolls to the top of its page, a missing page goes home.
  const linkHref = (link) => {
    if (!link) return null;
    if (link.t === 'page') return pageHref(link.ref);
    if (link.t === 'sec') {
      const pg = doc.pages.find((p) => p.id === link.ref);
      if (!pg) return basePath || '/';
      const s = pg.sections.find((x) => x.id === link.sec && !x.hidden);
      if (!s) return pageHref(pg.id);
      return pg.id === page.id ? `#sec-${s.id}` : `${pageHref(pg.id)}#sec-${s.id}`;
    }
    if (link.t === 'wa') {
      const d = waDigits();
      return d ? `https://wa.me/${d}` : null;
    }
    if (link.t === 'url') return sanitizeThemeUrl(link.ref);
    if (link.t === 'prod') {
      // Refs are product ids; pre-Phase-5 docs stored display names — match both.
      // Product pages live behind the /p/<slug> template (Phase 8).
      const p = products.find((x) => x.id === link.ref) || products.find((x) => x.n === link.ref);
      return p && p.slug ? `${basePath}/p/${p.slug}` : null;
    }
    if (link.t === 'col') {
      // Collections live behind the /shop/<slug> template (Phase 8)
      const c = collections.find((x) => x.id === link.ref) || collections.find((x) => x.n === link.ref);
      return c && c.slug ? `${basePath}/shop/${c.slug}` : null;
    }
    if (link.t === 'svc') {
      // One service's page (W1): the ref is its id, so a rename keeps the link.
      const sv = services.find((x) => x.id === link.ref);
      return sv && sv.slug ? `${basePath}/s/${sv.slug}` : null;
    }
    if (link.t === 'book' || link.t === 'enq') {
      // The booking page and the enquiry page (W2); ref = a service id, or 'any'.
      const sv = link.ref && link.ref !== 'any' ? services.find((x) => x.id === link.ref) : null;
      return `${basePath}/${link.t === 'book' ? 'book' : 'enquire'}` + (sv && sv.slug ? `?service=${encodeURIComponent(sv.slug)}` : '');
    }
    if (link.t === 'sys') return `${basePath}/${link.ref}` || null; // services / shop / cart / checkout / account
    return null;
  };

  const isExternal = (href) => /^https?:\/\//i.test(href) || href.startsWith('mailto:') || href.startsWith('tel:');

  // Click navigation for section CTAs (ann link, hero/story buttons, footer items)
  const onLink = (link) => {
    const href = linkHref(link);
    if (!href) return; // unlinked or unresolvable — inert on the live store
    if (href.startsWith('#')) {
      const el = document.getElementById(href.slice(1));
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (isExternal(href)) {
      const ce = contactEventFor(href);
      if (ce) tk.track(ce.name, ce.params);
      // Phone and email open the dialer / mail app in place (linkKind.js);
      // another site opens in a new tab.
      if (hrefKind(href) === 'web') window.open(href, '_blank', 'noopener,noreferrer');
      else window.location.href = href;
      return;
    }
    window.location.href = href;
  };

  // Cross-page section links land with a #sec-… hash — scroll to it once rendered
  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.hash.startsWith('#sec-')) return;
    const el = document.getElementById(window.location.hash.slice(1));
    if (el) {
      const tm = setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
      return () => clearTimeout(tm);
    }
  }, []);

  // Cart preview panel — one instance shared by the header cart icon and
  // every add-to-cart action across system pages (Phase 8/10 follow-up).
  const [cartOpen, setCartOpen] = useState(false);

  const seoF = doc.seo || {};
  const cat = { products, collections, extra, services };
  const itemOf = (pr, o = {}) => itemFromStudio(pr, { collections, ...o });
  const ecom = (items) => ({ ecommerce: { currency: tk.currency, value: items.reduce((n, it) => n + it.price * it.quantity, 0), items } });
  const ctx = {
    P, F, C, tsM, denM, shCard, mob, padX,
    preview: true, isPublic: true, theme,
    menus: doc.menus, assets,
    // The footer's payment marks are the checkout's own methods (SST-58).
    payMethods: checkoutPays(sys10(doc.sys, 'checkout')),
    // "Stock by size" is set once on the product template and every product
    // detail follows it, the Product detail section on any page too.
    sizeStock: doc.sys?.prod?.pd?.sizeStock === true,
    cat,
    isSel: false,
    currency: tk.currency,
    lazyImgs: seoF.lazy !== false,
    optImg: (u, w) => optImg(u, seoF, w),
    onGoPage: (id) => { window.location.href = pageHref(id); },
    onLink,
    // System-page navigation (Phase 8) — real URLs
    onShop: () => { window.location.href = (basePath || '') + '/shop'; },
    onHome: () => { window.location.href = basePath || '/'; },
    onCollection: (c2) => { if (c2 && c2.slug) window.location.href = `${basePath}/shop/${c2.slug}`; },
    onProduct: (pr) => { if (pr && pr.slug) window.location.href = `${basePath}/p/${pr.slug}`; },
    onClearQ: () => { window.location.href = (basePath || '') + '/shop'; },
    // Services (W1): a service's page, the list, and the main button on a service.
    // Once the business books online (W2) that button books the service;
    // before, it opens the service's page, and there it follows the header's button.
    business,
    onService: (sv) => { if (sv && sv.slug) window.location.href = `${basePath}/s/${sv.slug}`; },
    onServices: () => { window.location.href = (basePath || '') + '/services'; },
    onServiceAction: (sv, o = {}) => {
      if (business?.booking?.on && sv && sv.slug) { window.location.href = `${basePath}/book?service=${encodeURIComponent(sv.slug)}`; return; }
      if (!o.fromPage && sv && sv.slug) { window.location.href = `${basePath}/s/${sv.slug}`; return; }
      const l = ctaLinkOfDoc();
      if (l) onLink(l);
    },
    // W3: a section button with no link of its own follows the business's main action.
    onMainAction: () => { const l = ctaLinkOfDoc(); if (l) onLink(l); },
    serviceActionLabel: () => (business?.booking?.on ? tx('svc.book') : tx('svc.ask')),
    // Booking (W2): free times, the booking itself, then the client's status page.
    bookHref: () => (basePath || '') + '/book',
    getSlots: storeSlug ? async (service, date, except = null) => {
      try {
        const q = new URLSearchParams({ service: String(service) });
        if (date) q.set('date', date);
        // Moving a booking (its private link): its own time does not block the new one.
        if (except) q.set('except', except);
        const res = await fetch(API + '/store/' + storeSlug + '/slots?' + q.toString(), { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        return res.ok ? { ok: true, data } : { ok: false, status: res.status, code: data.code, error: data.error };
      } catch { return { ok: false, status: 0 }; }
    } : undefined,
    book: storeSlug ? async (body) => {
      try {
        const res = await fetch(API + '/store/' + storeSlug + '/bookings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, name: (body.name || '').trim(), phone: (body.phone || '').trim(), note: (body.note || '').trim() || undefined }) });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.token) tk.track('generate_lead', { form: 'booking' });
        return res.ok ? { ok: true, ...data } : { ok: false, status: res.status, code: data.code, field: data.field, error: data.error };
      } catch { return { ok: false, status: 0 }; }
    } : undefined,
    onBooked: (token) => { window.location.href = `${basePath}/b/${token}${carry}`; },
    // The client changes their own booking from its page: 'cancel', or 'move' with { date, time }.
    changeBooking: storeSlug ? async (token, action, body = {}) => {
      try {
        const res = await fetch(API + '/store/' + storeSlug + '/bookings/' + encodeURIComponent(token) + '/' + (action === 'move' ? 'move' : 'cancel'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json().catch(() => ({}));
        return res.ok ? { ok: true, ...data } : { ok: false, status: res.status, code: data.code, error: data.error };
      } catch { return { ok: false, status: 0 }; }
    } : undefined,
    // The business's booking questions (the client fields Nova asks), asked on the form too.
    getQuestions: storeSlug ? async () => {
      try {
        const res = await fetch(API + '/store/' + storeSlug + '/booking-questions', { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        return res.ok && Array.isArray(data.questions) ? data.questions : [];
      } catch { return []; }
    } : undefined,
    // Phase 10 — the buying path. Adding to the bag or opening the cart from
    // the header/product page shows the preview panel in place rather than
    // navigating away; /cart stays a real page (direct links, no-JS).
    storeSlug,
    store,
    // Bag lines outside the loaded catalogue are read by id (useBag, SST-30)
    fetchProducts: storeSlug ? async (ids) => {
      const res = await fetch(API + '/store/' + storeSlug + '/products?limit=100&ids=' + encodeURIComponent(ids.join(',')));
      if (!res.ok) return [];
      const data = await res.json().catch(() => ({}));
      return toStudioCatalog(data.products || []).products;
    } : undefined,
    onCart: () => {
      setCartOpen(true);
      const items = storeSlug ? getCart(storeSlug).map((l, i) => { const p = catProduct(cat, l.pid); return p ? itemOf(p, { size: l.size, qty: l.qty, index: i }) : null; }).filter(Boolean) : [];
      if (items.length) tk.track('view_cart', ecom(items));
    },
    onCheckout: () => { window.location.href = (basePath || '') + '/checkout'; },
    onAccount: () => { window.location.href = (basePath || '') + '/account'; },
    // `addOnOf`: added from a product's Goes well with block (its own line).
    addToBag: storeSlug ? (pr, qty = 1, size = null, addOnOf = null) => {
      addToCart(storeSlug, pr.id, qty, size, addOnOf);
      setCartOpen(true);
      const it = itemOf(pr, { size, qty });
      if (it) tk.track('add_to_cart', ecom([it]));
    } : undefined,
    // A bag line's quantity (0 removes it) — reports the change as
    // add_to_cart / remove_from_cart. `l` is a resolved bag line (useBag).
    setLineQty: storeSlug ? (l, qty) => {
      const next = Math.max(0, qty);
      setQty(storeSlug, l.pid, l.size, next, l.addOnOf);
      const d = next - l.qty;
      const it = d && l.p ? itemOf(l.p, { size: l.size, qty: Math.abs(d), price: l.p.pr }) : null;
      if (it) tk.track(d > 0 ? 'add_to_cart' : 'remove_from_cart', ecom([it]));
    } : undefined,
    // Product lists (shop grid, featured, related): one view per list per page.
    trackList: (list, prods) => {
      if (!prods.length || !tk.once('vil:' + window.location.pathname + ':' + list.id)) return;
      tk.track('view_item_list', listPayload(list, prods.map((pr, i) => itemOf(pr, { index: i, list }))));
    },
    trackSelect: (list, pr, index) => tk.track('select_item', listPayload(list, [itemOf(pr, { index, list })])),
    trackItem: (pr, size) => { const it = itemOf(pr, { size }); if (it) tk.track('view_item', ecom([it])); },
    trackSearch: (q) => { if (q && tk.once('srch:' + window.location.pathname + ':' + q)) tk.track('search', { search_term: String(q).slice(0, 100) }); },
    // Checkout (Phase 10 \u2192 Fashion-checkout parity follow-up). A 202 means the
    // tenant's fake-order protection wants SMS verification first \u2014 the caller
    // (CheckoutPage) switches to its OTP step; this never throws for that case,
    // only for genuine request failures.
    placeCartOrder: storeSlug ? async ({ bag, name, phone, email, address, note, district, city, pay, couponCode, shippingCharge, eventId = null, tracking }) => {
      const payLbl = pay === 'bkash' ? 'bKash' : pay === 'nagad' ? 'Nagad' : 'COD';
      const sizeNote = bag.filter((l) => l.size).map((l) => l.p.n + ': ' + l.size).join(' \u00b7 ');
      const fullNote = [note && note.trim(), sizeNote].filter(Boolean).join(' \u00b7 ') || undefined;
      const res = await fetch(API + '/store/' + storeSlug + '/orders', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(), phone: phone.trim(), email: (email || '').trim() || undefined,
          address: (address || '').trim() || '\u2014', city, district,
          // variantId ties the picked size to its real variant, so that size's
          // stock is taken and the order line records it (null = no variant).
          // `addOnOf` names the main product, never a price: the server prices
          // the add-on at its together price by the same rule the bag showed.
          items: bag.map((l) => ({ productId: l.pid, variantId: orderVariantId(l.p, l.size), qty: l.qty, name: l.p.n + (l.size ? ' — ' + l.size : ''), ...(l.addOnOf ? { addOnOf: l.addOnOf } : {}) })),
          paymentMethod: payLbl, note: fullNote, shippingCharge,
          couponCode: couponCode || undefined,
          metaEventId: eventId || undefined, tracking,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 202 && data.status === 'OTP_REQUIRED') {
        return { otpRequired: true, sessionToken: data.sessionToken, maskedPhone: data.maskedPhone, expiresAt: data.expiresAt };
      }
      if (!res.ok) throw new Error(data.error || tx('order.failed'));
      return { num: data.orderNumber, data, msg: tx('order.callPhone', { phone: phone.trim() }) };
    } : undefined,
    verifyCheckoutOtp: storeSlug ? async (sessionToken, otp, tracking) => {
      const res = await fetch(API + '/store/' + storeSlug + '/orders/verify-otp', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionToken, otp, tracking }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, status: res.status, error: data.error, attemptsLeft: data.attemptsLeft };
      return { ok: true, num: data.orderNumber, data, msg: tx('order.callOnFile') };
    } : undefined,
    // Incomplete Order (Storefront lead) from checkout's add_shipping_info —
    // the same /leads the basic checkout uses; `tracking` makes the server's
    // Meta event AddShippingInfo (deduped), never Lead.
    captureLead: storeSlug ? ({ name, phone, email, address, city, district, bag, tracking }) => {
      fetch(API + '/store/' + storeSlug + '/leads', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
        body: JSON.stringify({
          name: (name || '').trim(), phone: (phone || '').trim(), email: (email || '').trim() || undefined,
          address: (address || '').trim() || undefined, city: city || undefined, district: district || undefined,
          cart: bag.map((l) => ({ productId: l.pid, name: l.p.n + (l.size ? ' — ' + l.size : ''), qty: l.qty, unitPrice: l.p.pr })),
          cartValue: bag.reduce((n, l) => n + l.p.pr * l.qty, 0),
          sourceUrl: window.location.href,
          tracking,
        }),
      }).catch(() => {});
    } : undefined,
    // The site's own forms (W0): the Contact section and the Newsletter box.
    // Both resolve to { ok } or { ok:false, status, error, field } — never throw.
    submitEnquiry: storeSlug ? async ({ name, phone, message, serviceId, website, form = 'contact' }) => {
      try {
        const res = await fetch(API + '/store/' + storeSlug + '/enquiries', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: (name || '').trim(), phone: (phone || '').trim(), message: (message || '').trim() || undefined, serviceId: serviceId || undefined, website, sourceUrl: window.location.href }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) tk.track('generate_lead', { form });
        return res.ok ? { ok: true } : { ok: false, status: res.status, error: data.error, field: data.field };
      } catch { return { ok: false, status: 0 }; }
    } : undefined,
    // Back in stock: the product page's sold-out form → POST /store/:slug/restock-waits. { ok, already } or { ok:false, status, error, field, code }.
    restockWait: storeSlug ? async ({ productId, variantId, phone, website }) => {
      try {
        const res = await fetch(API + '/store/' + storeSlug + '/restock-waits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ productId, variantId: variantId || undefined, phone: String(phone || '').trim(), lang: theme.lang === 'bn' ? 'bn' : 'en', website }) });
        const data = await res.json().catch(() => ({}));
        if (res.ok) tk.track('generate_lead', { form: 'restock' });
        return res.ok ? { ok: true, already: !!data.already } : { ok: false, status: res.status, error: data.error, field: data.field, code: data.code };
      } catch { return { ok: false, status: 0 }; }
    } : undefined,
    subscribe: storeSlug ? async (value, website) => {
      try {
        const res = await fetch(API + '/store/' + storeSlug + '/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value: String(value || '').trim(), website }) });
        const data = await res.json().catch(() => ({}));
        return res.ok ? { ok: true } : { ok: false, status: res.status, error: data.error };
      } catch { return { ok: false, status: 0 }; }
    } : undefined,
    validateCoupon: storeSlug ? async (code, subtotal) => {
      const res = await fetch(API + '/coupons/validate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, slug: storeSlug, subtotal }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.valid) throw new Error(data.error || tx('checkout.couponInvalid'));
      return data;
    } : undefined,
    accountOtp: storeSlug ? async (phone) => {
      const res = await fetch(API + '/store/' + storeSlug + '/account/otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || tx('account.sendFailed'));
      return data;
    } : undefined,
    accountOrders: storeSlug ? async (sessionToken, otp) => {
      const res = await fetch(API + '/store/' + storeSlug + '/account/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionToken, otp }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || tx('account.wrongCode'));
      tk.track('login', { method: 'phone_otp' });
      return data;
    } : undefined,
  };

  const [searchOpen, setSearchOpen] = useState(false);

  // Live cart badge — updates as the bag changes
  const [bagN, setBagN] = useState(0);
  useEffect(() => {
    if (!storeSlug) return;
    setBagN(cartCount(storeSlug));
    return onCartChange(() => setBagN(cartCount(storeSlug)));
  }, [storeSlug]);

  // Reveal on scroll — IntersectionObserver flips each animated section once
  const [revealed, setRevealed] = useState({});
  const revEls = useRef({});
  const hasAnim = doc.pages.some((pg) => pg.sections.some((s) => s.props.anim && s.props.anim !== 'none'));
  useEffect(() => {
    if (!hasAnim || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((ents) => {
      const add = {};
      ents.forEach((en) => {
        if (en.isIntersecting) {
          const id = en.target.getAttribute('data-rv');
          if (id) { add[id] = true; io.unobserve(en.target); }
        }
      });
      if (Object.keys(add).length) setRevealed((r) => ({ ...r, ...add }));
    }, { threshold: 0.05 });
    Object.values(revEls.current).forEach((el) => { if (el && el.isConnected) io.observe(el); });
    return () => io.disconnect();
  }, [hasAnim, page.id]);

  const renderSection = (sec) => {
    if (!sec || sec.hidden) return null;
    if (mob && sec.props.hideMob) return null; // per-device control: hidden on phones
    const Comp = SECTION_COMPONENTS[sec.type];
    if (!Comp) return null;
    const cc = co(sec.props.bg, P);
    const anim = sec.props.anim && sec.props.anim !== 'none' ? sec.props.anim : null;
    const animStyle = anim
      ? (revealed[sec.id] ? { animation: 'rv' + anim + ' .7s cubic-bezier(.16,1,.3,1) both' } : { opacity: 0 })
      : {};
    return (
      <div
        key={sec.id} id={'sec-' + sec.id} data-section-type={sec.type}
        {...(anim ? { 'data-rv': sec.id, ref: (el) => { if (el) revEls.current[sec.id] = el; } } : {})}
        style={{ position: 'relative', background: cc.bg, color: cc.fg, ...animStyle }}
      >
        <Comp sec={sec} ctx={ctx} />
      </div>
    );
  };

  // Every header link the merchant added (up to the 30 the builder allows): the
  // row wraps, the phone drawer lists them all. A 7th link and on were dropped
  // without a word (Store Studio audit SST-57).
  // A category link with subcategories carries them as `children` (menuTree.js):
  // a dropdown on computers, an expandable group in the phone drawer.
  const navItems = headerMenuTree(doc.menus?.header || [], collections);
  // Checkout has no site header and no footer, as on Stripe: the store's logo
  // and a way back to the website sit inside the checkout (CheckoutPage
  // brand), so the shopper is not led away mid-order (owner, 2026-12-15).
  const bareHeader = !!system && system.kind === 'checkout';
  // The site-wide announcement bar (doc.ann) sits above the header. Its end
  // time is checked once mounted: the first render matches the server's.
  const annSec = embed ? null : annFor(doc, { home: !system && page.id === 'home', checkout: system?.kind === 'checkout', now: annNow });
  // Asking about a service (W1, before booking): the header's main button, else WhatsApp, else the Contact section.
  function ctaLinkOfDoc() { return ctaLinkOf(doc, barOf(doc), business); }
  // The header's mode (W0): a shop keeps search, cart and account; a business
  // shows its main button, WhatsApp and call. Phones get a menu drawer.
  const bar = barOf(doc);
  const words = headerWords(theme.lang);
  const [menuOpen, setMenuOpen] = useState(false);
  const digits = waDigits();
  const ctaLink = ctaLinkOf(doc, bar, business);
  const ctaLabel = ctaLabelOf(bar, words, business);
  const ctaHref = ctaLink ? linkHref(ctaLink) : null;
  const svc = bar.mode === 'service';
  const navEntry = (it) => {
    const href = linkHref(it.link);
    const children = (it.children || []).map(subEntry);
    return {
      id: it.id, label: it.label, href, ext: opensNewTab(href), active: it.link.t === 'page' && it.link.ref === page.id,
      children, viewAll: children.length && href ? { label: words.viewAll, href } : null,
    };
  };
  // One subcategory row: its own collection page.
  function subEntry(c) { return { id: c.id, label: c.n, href: linkHref({ t: 'col', ref: c.id }) }; }
  const menuFooter = svc ? (
    <>
      {ctaHref ? <a href={ctaHref} {...linkAttrs(ctaHref)} onClick={() => setMenuOpen(false)} style={{ display: 'block', textAlign: 'center', padding: '13px 18px', borderRadius: C.btn, background: P.accent, color: P.accentInk, fontWeight: 700, fontSize: 15, textDecoration: 'none' }}>{ctaLabel}</a> : null}
      {digits ? (
        <div style={{ display: 'flex', gap: 10 }}>
          {bar.wa ? <a href={`https://wa.me/${digits}`} target="_blank" rel="noopener" style={{ flex: 1, display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center', padding: '11px 12px', borderRadius: C.btn, border: '1.5px solid ' + base.line, color: 'inherit', textDecoration: 'none', fontWeight: 600, fontSize: 14 }}><WaIcon />{words.whatsapp}</a> : null}
          <a href={`tel:+${digits}`} style={{ flex: 1, display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center', padding: '11px 12px', borderRadius: C.btn, border: '1.5px solid ' + base.line, color: 'inherit', textDecoration: 'none', fontWeight: 600, fontSize: 14 }}><CallIcon />{words.call}</a>
        </div>
      ) : null}
    </>
  ) : null;

  return (
    <ImgCtx.Provider value={{ crops: doc.crops || {}, cropTarget: null, setCropTarget: null, onCrop: null, seo: seoF, lazy: seoF.lazy !== false }}>
    <div lang={theme.lang === 'bn' ? 'bn' : 'en'} {...(theme.lang === 'bn' ? { 'data-bn-site': '' } : {})} style={{ background: P.bg, color: P.ink, fontFamily: F.b, overflow: 'hidden', minHeight: embed ? 0 : '100vh' }}>
      {embed ? <style>{`html,body{background:${P.bg};margin:0}`}</style> : null}
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href={`https://fonts.googleapis.com/css2?${FONT_HREF[theme.f] || FONT_HREF.clean}&display=swap`} rel="stylesheet" />
      {brandFontHref(theme) ? <link href={brandFontHref(theme)} rel="stylesheet" /> : null}
      <style>{`
        html, body { margin:0; scroll-behavior:smooth; }
        /* Bangla letters join into one shape: tracking pulls them apart (the eyebrows, labels and buttons are tracked for Latin). */
        [data-bn-site] *, [data-bn-site] *::before, [data-bn-site] *::after { letter-spacing: 0 !important; }
        @keyframes marquee { 0% { transform:translateX(0); } 100% { transform:translateX(-33.333%); } }
        @keyframes rvrise { 0% { opacity:0; transform:translateY(30px); } 100% { opacity:1; transform:translateY(0); } }
        @keyframes rvfade { 0% { opacity:0; } 100% { opacity:1; } }
        @keyframes rvzoom { 0% { opacity:0; transform:scale(0.94); } 100% { opacity:1; transform:scale(1); } }
        @keyframes checkPop { 0% { transform:scale(0.4); opacity:0; } 60% { transform:scale(1.12); } 100% { transform:scale(1); opacity:1; } }
        @keyframes spin { to { transform:rotate(360deg); } }
        @keyframes cpFade { 0% { opacity:0; } 100% { opacity:1; } }
        @keyframes cpSlide { 0% { transform:translateX(100%); } 100% { transform:translateX(0); } }
        input::placeholder { color: currentColor; opacity: .38; }
        .studio-nav-link { color: inherit; text-decoration: none; }
      `}</style>

      {embed ? null : (<>
      {annSec && renderSection(annSec)}
      {/* store nav */}
      {!bareHeader && <div data-site-header="" style={{ position: 'relative', zIndex: 40, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24, padding: mob ? '15px 20px' : `18px max(${padX}px, calc((100% - 1120px)/2))`, borderBottom: '1px solid ' + base.line }}>
        <a href={standalone ? `${basePath}/book${carry}` : (basePath || '/')} className="studio-nav-link" style={{ display: 'block' }}>
          {brandText ? (
            <div style={{ fontFamily: wm.family, fontWeight: wm.weight, fontSize: mob ? 20 : 23, letterSpacing: wm.ls, ...(wm.transform !== 'none' ? { textTransform: wm.transform } : {}) }}>
              {brandName}
            </div>
          ) : (
            <div style={{ height: mob ? 26 : 32, width: mob ? 110 : 150, position: 'relative' }}>
              {assets['st-brand-logo'] ? (
                <img src={optImg(assets[logoSlotFor(assets, base.bg)], seoF, 480)} alt={brandName} decoding="async" style={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'left', display: 'block' }} />
              ) : (
                <div style={{ fontFamily: wm.family, fontWeight: wm.weight, fontSize: mob ? 20 : 23, letterSpacing: wm.ls, ...(wm.transform !== 'none' ? { textTransform: wm.transform } : {}) }}>{brandName}</div>
              )}
            </div>
          )}
        </a>
        {!mob && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 26, rowGap: 8, minWidth: 0, fontSize: 13, fontWeight: 600, color: base.sub }}>
            {navItems.map((it) => {
              const href = linkHref(it.link);
              const active = it.link.t === 'page' && it.link.ref === page.id;
              const style = { whiteSpace: 'nowrap', ...(active ? { color: P.ink, textDecoration: 'underline', textUnderlineOffset: 5 } : {}) };
              const ext = opensNewTab(href);
              if (it.children.length && href) {
                const rows = it.children.map(subEntry);
                return (
                  <NavDropdown key={it.id} item={{ label: it.label, href, ext, style }} rows={rows}
                    viewAll={{ label: words.viewAll, href }} P={P} C={C} base={base} words={words} />
                );
              }
              return href ? (
                <a key={it.id} href={href} className="studio-nav-link" style={style} {...linkAttrs(href)}>{it.label}</a>
              ) : (
                <span key={it.id} style={style}>{it.label}</span>
              );
            })}
          </div>
        )}
        {svc ? (
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <ServiceActions bar={bar} label={ctaLabel} P={P} C={C} mob={mob} words={words}
              hasWa={!!digits} hasCall={!!digits}
              hrefs={{ cta: ctaHref, ctaExt: opensNewTab(ctaHref), wa: digits ? `https://wa.me/${digits}` : null, call: digits ? `tel:+${digits}` : null }} />
            {mob && navItems.length > 0 ? <button type="button" onClick={() => setMenuOpen(true)} aria-label={words.menu} style={{ display: 'flex', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 2 }}><MenuIcon /></button> : null}
          </div>
        ) : (
        <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
          {searchOpen && (
            <input
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const q = (e.target.value || '').trim();
                  window.location.href = (basePath || '') + '/shop' + (q ? '?q=' + encodeURIComponent(q) : '');
                }
                if (e.key === 'Escape') setSearchOpen(false);
              }}
              placeholder={tx('header.search')}
              style={{ width: 170, padding: '8px 12px', borderRadius: 99, border: '1.5px solid ' + base.line, background: base.card, color: base.fg, fontFamily: "'Hanken Grotesk',sans-serif", fontSize: 12.5, outline: 'none' }}
            />
          )}
          <svg onClick={() => setSearchOpen((v) => !v)} width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" style={{ cursor: 'pointer' }}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <a href={(basePath || '') + '/cart'} className="studio-nav-link" style={{ position: 'relative', display: 'flex' }} title={tx('header.cart')} onClick={(e) => { e.preventDefault(); ctx.onCart(); }}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M6 7h12l1 14H5L6 7zM9 10V6a3 3 0 016 0v4" /></svg>
            {bagN > 0 && (
              <div style={{
                position: 'absolute', top: -6, right: -9, minWidth: 15, height: 15, borderRadius: 99,
                background: P.accent, color: P.accentInk, fontSize: 9, fontWeight: 800,
                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px',
                fontFamily: "'Hanken Grotesk',sans-serif",
              }}>{bagN}</div>
            )}
          </a>
          <a href={(basePath || '') + '/account'} className="studio-nav-link" style={{ display: 'flex' }} title={tx('header.orders')}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 11a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-6 8-6s8 2 8 6" /></svg>
          </a>
          {mob && navItems.length > 0 ? <button type="button" onClick={() => setMenuOpen(true)} aria-label={words.menu} style={{ display: 'flex', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 2 }}><MenuIcon /></button> : null}
        </div>
        )}
      </div>}
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} items={navItems.map(navEntry)} P={P} F={F} C={C} base={base} words={words} footer={menuFooter} />
      </>)}

      {system ? (
        system.kind === 'shop' ? <ShopPage ctx={ctx} sys={doc.sys || {}} q={system.q} />
        : system.kind === 'col' ? <CollectionPage ctx={ctx} sys={doc.sys || {}} col={system.col} />
        : system.kind === 'cart' ? <CartPage ctx={ctx} sys={doc.sys || {}} />
        : system.kind === 'checkout' ? <CheckoutPage ctx={ctx} sys={doc.sys || {}} brand={{ name: brandName, logo: !brandText && assets['st-brand-logo'] ? optImg(assets['st-brand-logo'], seoF, 480) : null }} />
        : system.kind === 'account' ? <AccountPage ctx={ctx} sys={doc.sys || {}} />
        : system.kind === 'services' ? <ServicesPage ctx={ctx} sys={doc.sys || {}} />
        : system.kind === 'service' ? <ServicePage ctx={ctx} service={system.service} />
        : system.kind === 'book' ? <BookPage ctx={ctx} service={system.service || null} />
        : system.kind === 'enquire' ? <EnquirePage ctx={ctx} service={system.service || null} />
        : system.kind === 'booking' ? <BookingStatusPage ctx={ctx} booking={system.booking} store={system.store} phoneDigits={system.phoneDigits || waDigits()} pay={system.pay || null} calendar={system.calendar || null} token={system.token || null} />
        : <ProductPage ctx={ctx} sys={doc.sys || {}} product={system.product} />
      ) : (
        (page.sections || []).map(renderSection)
      )}
      {doc.footer && !embed && !bareHeader && renderSection(doc.footer)}
      <CartPanel ctx={ctx} open={cartOpen} onClose={() => setCartOpen(false)} />
      {/* Floating WhatsApp / call bubbles (bubbles.js): stacked above the
          Website chat bubble when it shows here — not on a shared draft preview,
          where widget.js stays away. None on checkout or in an embed. */}
      <ContactBubbles doc={doc} store={info} system={system} embed={embed} lang={theme.lang} accent={P.accent} accentInk={P.accentInk}
        chat={{ on: !!(info && info.webchat) && !previewToken, pos: info && info.webchatPos }} />
    </div>
    </ImgCtx.Provider>
  );
}
