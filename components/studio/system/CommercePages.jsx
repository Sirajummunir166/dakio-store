'use client';
// Cart, checkout & account system pages (Phase 10) — the buying path, guarded.
// /cart and /checkout are themed by tokens; checkout is a FIXED layout
// (deliberately not a canvas) — the only knobs live in the inspector.
// /account is the Bangladesh pattern: order lookup by phone + OTP, no passwords.
import { useEffect, useMemo, useState } from 'react';
import Editable from '../Editable';
import ImageSlot from '../ImageSlot';
import { co, btnColors, sx } from '../theme';
import { fmtPr, liveProds } from '../catalog';
import { getCart, setQty, updateSize, clearCart } from '../cartStore';
import { priceFor } from '../variants';
import { catProduct, priceAddOns } from '../addOns';
import { DISTRICTS, DHAKA_DISTRICTS, getThanas, detectLocation } from '../../../lib/bd-locations';
import { useCheckoutTracking } from '../../tracking/useCheckoutTracking';
import { useTracking } from '../../tracking/TrackingRoot';
import { itemFromStudio } from '../../../lib/tracking/items';
import { siteText } from '../siteText';
import { freeDeliveryOver, deliveryCharge } from '../delivery';

function isValidBDPhone(raw) {
  const p = String(raw || '').replace(/[\s\-().]/g, '');
  return /^(?:\+?88)?01[3-9]\d{8}$/.test(p);
}

export const SYS10_DEFAULTS = {
  cart: { head: 'Your bag', note: 'Cash on delivery everywhere · We call to confirm before shipping' },
  checkout: { pays: { cod: true, bkash: true, nagad: true }, payOrder: ['cod', 'bkash', 'nagad'], trust: true, note: 'We call to confirm before shipping — pay nothing until it arrives.' },
  account: { head: 'Your orders', sub: 'Enter the phone number you order with — we’ll text a code, no password needed.' },
};
export const sys10 = (sys, k) => ({ ...SYS10_DEFAULTS[k], ...((sys || {})[k] || {}) });
// The payment methods the store's checkout offers, in its order (cod / bkash / nagad).
export const checkoutPays = (cs) => (cs.payOrder || ['cod', 'bkash', 'nagad']).filter((k) => (cs.pays || {})[k] !== false);
// The same, with the starter words in the site's language — the merchant's own words still win.
const SYS10_TEXT = { cart: { head: 'cart.head', note: 'cart.note' }, checkout: { note: 'checkout.defaultNote' }, account: { head: 'account.head', sub: 'account.sub' } };
const sys10t = (sys, k, tx) => ({ ...SYS10_DEFAULTS[k], ...Object.fromEntries(Object.entries(SYS10_TEXT[k] || {}).map(([f, key]) => [f, tx(key)])), ...((sys || {})[k] || {}) });

// payment_type as the order records it (PublicSite placeCartOrder's label)
const PAY_TYPE = { cod: 'COD', bkash: 'bKash', nagad: 'Nagad' };

// Payment labels in the site's language (siteText checkout.pay.<k>.n / .d).
const payLbl = (tx, k) => ({ n: tx('checkout.pay.' + k + '.n'), d: tx('checkout.pay.' + k + '.d') });

// Delivery is charged by district at checkout (../delivery.js, the one rule).
// The bag pages never invent a charge or a threshold the server won't honour;
// they say what the rates are.
export function deliveryRates(ctx) {
  const s = ctx && ctx.store;
  if (!s || s.deliveryInsideDhaka == null || s.deliveryOutsideDhaka == null) return null;
  return { inside: Number(s.deliveryInsideDhaka), outside: Number(s.deliveryOutsideDhaka), freeOver: freeDeliveryOver(ctx) };
}
export function deliveryNote(ctx, goods = null) {
  const tx = siteText(ctx && ctx.theme && ctx.theme.lang);
  const r = deliveryRates(ctx);
  if (!r) return tx('delivery.setAtCheckout');
  if (r.freeOver != null && goods != null && goods >= r.freeOver) return tx('delivery.free');
  return tx('delivery.rates', { inside: r.inside === 0 ? tx('delivery.free') : fmtPr(r.inside), outside: r.outside === 0 ? tx('delivery.freeLower') : fmtPr(r.outside) })
    + (r.freeOver != null ? ' · ' + tx('delivery.freeOver', { amount: fmtPr(r.freeOver) }) : '');
}

// Resolve stored cart lines against the live catalog (canvas gets a demo bag).
// localStorage is read only after mount so SSR and first client render match.
// Shared with CartPanel (the header/add-to-cart preview drawer) so the bag
// totals are identical everywhere they're shown.
export function useBag(ctx) {
  return useBagState(ctx).bag;
}

// The bag, and whether it is known yet: on a live store the lines come from
// localStorage after mount, and a line whose product is not in the page's
// catalogue waits for its fetch. Until both are done the bag only looks
// empty — the checkout draws a skeleton then, never "Your bag is empty"
// (owner, 2026-12-15: no flicker). The canvas's demo bag is known at once.
export function useBagState(ctx) {
  const [tick, setTick] = useState(0);
  const [mounted, setMounted] = useState(false);
  // Products of bag lines the page's catalogue does not hold, read by id —
  // a line added on a product page outside the list used to vanish from the
  // drawer, /cart and /checkout (Store Studio audit SST-30). id → product|null.
  const [fetched, setFetched] = useState({});
  // Products whose fetch failed: settled for "is the bag known", still
  // retried on the next change (they stay out of `fetched`).
  const [given, setGiven] = useState({});
  useEffect(() => {
    setMounted(true);
    if (!ctx.storeSlug) return;
    const h = () => setTick((t) => t + 1);
    window.addEventListener('studio-cart-change', h);
    return () => window.removeEventListener('studio-cart-change', h);
  }, [ctx.storeSlug]);
  useEffect(() => {
    if (!mounted || !ctx.storeSlug || !ctx.fetchProducts) return;
    const missing = [...new Set(getCart(ctx.storeSlug).map((l) => l.pid))].filter((pid) => !catProduct(ctx.cat, pid) && !(pid in fetched));
    if (!missing.length) return;
    let dead = false;
    ctx.fetchProducts(missing).then((list) => {
      if (dead) return;
      setFetched((f) => ({ ...f, ...Object.fromEntries(missing.map((id) => [id, (list || []).find((p) => p.id === id) || null])) }));
    }).catch(() => { if (!dead) setGiven((g) => ({ ...g, ...Object.fromEntries(missing.map((id) => [id, true])) })); });
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, ctx.storeSlug, ctx.cat, tick, fetched]);
  return useMemo(() => {
    const lines = ctx.storeSlug ? (mounted ? getCart(ctx.storeSlug) : []) : (ctx.demoBag || []);
    const bag = lines
      .map((l) => {
        // The catalog, else an add-on the pairings carried (Goes well with).
        const p = catProduct(ctx.cat, l.pid) || fetched[l.pid] || null;
        // A size's variant can carry its own price — the order charges it, so
        // every bag total (drawer, /cart, /checkout) shows that price too.
        return { ...l, p: p ? { ...p, pr: priceFor(p, l.size) } : p };
      })
      .filter((l) => l.p && !l.p.arch);
    const waiting = !!ctx.fetchProducts && lines.some((l) => !catProduct(ctx.cat, l.pid) && !(l.pid in fetched) && !given[l.pid]);
    // An add-on beside its main product: the together price, by the server's rule.
    return { bag: priceAddOns(bag, ctx.cat), ready: !ctx.storeSlug || (mounted && !waiting) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.storeSlug, ctx.cat, tick, mounted, ctx.demoBag, fetched, given]);
}

// A bag line's quantity; the public store's ctx.setLineQty also reports
// add_to_cart / remove_from_cart. 0 removes the line.
export function setBagLineQty(ctx, l, qty) {
  if (ctx.setLineQty) ctx.setLineQty(l, qty);
  else if (ctx.storeSlug) setQty(ctx.storeSlug, l.pid, l.size, qty, l.addOnOf);
}

// Resolved bag lines → GA4 items, at the price the bag shows (sizes, together prices).
export const bagItems = (bag, cat) => bag.map((l, i) => itemFromStudio(l.p, { size: l.size, qty: l.qty, price: l.p.pr, index: i, collections: (cat && cat.collections) || [] })).filter(Boolean);

export const bagTotals = (bag) => {
  const sub = bag.reduce((n, l) => n + l.p.pr * l.qty, 0);
  return { sub };
};

// ── /cart ────────────────────────────────────────────────────────────────────
export function CartPage({ ctx, sys, edit }) {
  const { P, F, C, mob } = ctx;
  const c = co('base', P);
  const tx = siteText(ctx.theme?.lang);
  const cp = sys10t(sys, 'cart', tx);
  const bag = useBag(ctx);
  const { sub } = bagTotals(bag);
  const headFont = 'font-family:' + F.h + '; font-weight:' + F.hw + '; letter-spacing:' + F.ls + ';';
  const B = btnColors('base', P);
  const change = (l, d) => setBagLineQty(ctx, l, l.qty + d);
  const remove = (l) => setBagLineQty(ctx, l, 0);
  // Landing on /cart is a view_cart (once, when the bag has loaded).
  const tk = useTracking();
  const hasBag = bag.length > 0;
  useEffect(() => {
    if (!hasBag || !tk.once('vc:' + window.location.pathname)) return;
    const items = bagItems(bag, ctx.cat);
    tk.track('view_cart', { ecommerce: { currency: tk.currency, value: sub, items } });
  }, [hasBag]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={sx('padding:' + (mob ? 36 : 60) + 'px ' + (mob ? 20 : 48) + 'px 80px; max-width:660px; margin:0 auto; box-sizing:border-box; color:' + c.fg + ';')}>
      <Editable secId="__sys:cart" k="head" value={cp.head} style={headFont + 'font-size:' + (mob ? 28 : 38) + 'px; line-height:1.08;'} preview={ctx.preview} />
      <div style={sx('font-family:' + F.b + '; font-size:13px; color:' + c.sub + '; margin-top:8px;')}>{bag.length === 0 ? tx('cart.nothingYet') : tx(bag.reduce((n, l) => n + l.qty, 0) === 1 ? 'cart.count1' : 'cart.countN', { n: bag.reduce((n, l) => n + l.qty, 0) })}</div>
      {bag.length === 0 ? (
        <div style={sx('margin-top:34px; padding:46px 24px; border-radius:' + C.r + 'px; background:' + c.card + '; border:1px solid ' + c.line + '; text-align:center; font-family:' + F.b + '; font-size:14px; color:' + c.sub + ';')}>
          {tx('cart.empty')}
          <div style={{ marginTop: 18 }}>
            <div onClick={ctx.preview && ctx.onShop ? (ev) => { ev.stopPropagation(); ctx.onShop(); } : undefined} style={sx('display:inline-flex; padding:12px 24px; border-radius:' + C.btn + '; background:' + B.bg + '; color:' + B.fg + '; font-family:' + F.b + '; font-weight:700; font-size:13.5px; cursor:pointer;')}>{tx('cart.browse')}</div>
          </div>
        </div>
      ) : (
        <>
          <div style={{ marginTop: 22 }}>
            {bag.map((l, i) => (
              <div key={l.pid + ':' + (l.size || '') + ':' + (l.addOnOf || '')} style={sx('display:grid; grid-template-columns:64px 1fr auto; gap:14px; align-items:center; padding:14px 0;' + (i ? ' border-top:1px solid ' + c.line + ';' : ''))}>
                <div onClick={ctx.preview && ctx.onProduct ? () => ctx.onProduct(l.p) : undefined} style={sx('width:64px; height:80px; border-radius:' + Math.min(C.rs, 12) + 'px; overflow:hidden; position:relative; background:' + c.card + '; cursor:pointer;')}>
                  <ImageSlot slotId={'st-prod-' + l.p.id} assets={{ ...(ctx.assets || {}), ['st-prod-' + l.p.id]: (ctx.assets || {})['st-prod-' + l.p.id] || l.p.img }} fit="cover" placeholder="" preview />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div onClick={ctx.preview && ctx.onProduct ? () => ctx.onProduct(l.p) : undefined} style={sx('font-family:' + F.b + '; font-size:14px; font-weight:700; cursor:pointer;')}>{l.p.n}</div>
                  <div style={sx('font-family:' + F.b + '; font-size:11.5px; color:' + c.sub + '; margin-top:2px;')}>{fmtPr(l.p.pr)}{l.p.together ? ' (' + tx('cart.together', { was: fmtPr(l.p.was) }) + ')' : ''}{l.size ? ' · ' + l.size : ''}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
                    <div onClick={() => change(l, -1)} style={sx('width:26px; height:26px; border-radius:8px; border:1.5px solid ' + c.line + '; display:flex; align-items:center; justify-content:center; cursor:pointer; font-weight:800; font-size:13px;')}>−</div>
                    <div style={{ minWidth: 20, textAlign: 'center', fontWeight: 800, fontSize: 13 }}>{l.qty}</div>
                    <div onClick={() => change(l, 1)} style={sx('width:26px; height:26px; border-radius:8px; border:1.5px solid ' + c.line + '; display:flex; align-items:center; justify-content:center; cursor:pointer; font-weight:800; font-size:13px;')}>+</div>
                    <div onClick={() => remove(l)} style={sx('font-family:' + F.b + '; font-size:11.5px; font-weight:700; color:' + c.sub + '; text-decoration:underline; text-underline-offset:3px; cursor:pointer; margin-left:6px;')}>{tx('cart.remove')}</div>
                  </div>
                </div>
                <div style={sx('font-family:' + F.b + '; font-size:14px; font-weight:800; font-variant-numeric:tabular-nums;')}>{fmtPr(l.p.pr * l.qty)}</div>
              </div>
            ))}
          </div>
          <div style={sx('margin-top:8px; padding-top:16px; border-top:1px solid ' + c.line + '; display:flex; justify-content:space-between; font-family:' + F.b + '; font-size:14px; font-weight:700;')}>
            <span>{tx('cart.subtotal')}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtPr(sub)}</span>
          </div>
          <div style={sx('margin-top:8px; display:flex; justify-content:space-between; font-family:' + F.b + '; font-size:12.5px; color:' + c.sub + ';')}>
            <span>{tx('cart.delivery')}</span><span>{deliveryNote(ctx, sub)}</span>
          </div>
          <div onClick={ctx.preview && ctx.onCheckout ? (ev) => { ev.stopPropagation(); ctx.onCheckout(); } : undefined} style={sx('margin-top:22px; display:flex; align-items:center; justify-content:center; gap:9px; padding:16px 20px; border-radius:' + C.btn + '; background:' + B.bg + '; color:' + B.fg + '; font-family:' + F.b + '; font-weight:800; font-size:14.5px; cursor:pointer;')}>
            {tx('cart.toCheckout')}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14m-6-6l6 6-6 6" /></svg>
          </div>
          <div style={{ marginTop: 14, textAlign: 'center' }}>
            <span onClick={ctx.preview && ctx.onShop ? () => ctx.onShop() : undefined} style={sx('font-family:' + F.b + '; font-size:12.5px; font-weight:700; color:' + c.sub + '; text-decoration:underline; text-underline-offset:3px; cursor:pointer;')}>{tx('cart.keepShopping')}</span>
          </div>
          <div style={sx('margin-top:20px; display:flex; align-items:center; justify-content:center; gap:8px; font-family:' + F.b + '; font-size:12px; color:' + c.sub + ';')}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M1 5h13v11H1zM14 9h4l3 3v4h-7zM6 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z" /></svg>
            <Editable secId="__sys:cart" k="note" value={cp.note} style={''} preview={ctx.preview} tag="span" />
          </div>
        </>
      )}
    </div>
  );
}

// ── /checkout ────────────────────────────────────────────────────────────────
// Ported from the old Fashion checkout route (components/templates/fashion/
// FashionCheckoutRoute.jsx) — district/thana delivery, address auto-detect,
// coupon codes, SMS OTP confirmation, itemized summary with photos.
// Payment-method choice (cod/bkash/nagad) is kept from the Studio version; the
// old route only ever offered COD. Drawn Stripe-style and the same on every
// store (2026-12-15): its own font and colours, not the theme's (see CO).
export function CheckoutPage({ ctx, sys, edit, brand }) {
  const { mob } = ctx;
  const tx = siteText(ctx.theme?.lang);
  const cs = sys10t(sys, 'checkout', tx);
  const { bag, ready: bagReady } = useBagState(ctx);
  // The skeleton stays at least a moment, so a fast load fades in instead of blinking.
  const [held, setHeld] = useState(!!ctx.storeSlug);
  useEffect(() => {
    if (!held) return undefined;
    const t = setTimeout(() => setHeld(false), 350);
    return () => clearTimeout(t);
  }, [held]);
  const loading = !bagReady || held;
  // Payment methods group into two cards (Cash on Delivery / Pay online) —
  // "Pay online" bundles whichever of bKash/Nagad the merchant has enabled,
  // matching the theme-editor's Veluna preview. No card/gateway logos: there's
  // no real card-payment capability anywhere in the platform to back that up —
  // every method here (COD, bKash, Nagad) is still "pay manually, we record
  // which one for the merchant to reconcile," not a live charge.
  const pays = checkoutPays(cs);
  const [pay, setPay] = useState(null);
  const payK = pay && pays.includes(pay) ? pay : pays[0];
  const onlineMethods = pays.filter((k) => k === 'bkash' || k === 'nagad');
  const hasCod = pays.includes('cod');
  const hasOnline = onlineMethods.length > 0;
  const payGroup = payK === 'cod' ? 'cod' : 'online';
  const selectOnline = () => setPay(onlineMethods.includes(payK) ? payK : onlineMethods[0]);
  const [form, setForm] = useState({ name: '', phone: '', email: '', address: '', note: '' });
  const [district, setDistrict] = useState('');
  const [thana, setThana] = useState('');
  const [autoDetected, setAutoDetected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [done, setDone] = useState(null);
  const [summaryOpen, setSummaryOpen] = useState(false);

  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponErr, setCouponErr] = useState(null);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponLoading, setCouponLoading] = useState(false);

  const [otpStep, setOtpStep] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [otpErr, setOtpErr] = useState(null);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpSessionToken, setOtpSessionToken] = useState('');
  const [otpMaskedPhone, setOtpMaskedPhone] = useState('');
  const [otpExpiresAt, setOtpExpiresAt] = useState(null);

  const sub = bag.reduce((n, l) => n + l.p.pr * l.qty, 0);
  const insideDhaka = DHAKA_DISTRICTS.includes(district);
  const freeOver = freeDeliveryOver(ctx);
  const freeByAmount = freeOver != null && sub >= freeOver;
  const dlv = deliveryCharge(ctx, district, sub);
  const total = sub + dlv - (couponDiscount || 0);

  // begin_checkout → add_shipping_info (+ the Incomplete Order) →
  // add_payment_info → purchase from the API's answer. Silent in the canvas.
  const ck = useCheckoutTracking({
    items: bagItems(bag, ctx.cat),
    value: sub,
    ready: !!ctx.storeSlug && bag.length > 0,
    contactReady: !!ctx.captureLead && bag.length > 0 && !!form.name.trim() && isValidBDPhone(form.phone) && !!district && !!thana,
    contactKey: [form.name, form.phone, form.email, form.address, district, thana].join('|'),
    onShipping: (tracking) => ctx.captureLead && ctx.captureLead({ name: form.name, phone: form.phone, email: form.email, address: form.address, city: thana, district, bag, tracking }),
  });

  const applyCoupon = async (code) => {
    if (!code.trim() || !ctx.validateCoupon) return;
    setCouponLoading(true); setCouponErr(null);
    try {
      const data = await ctx.validateCoupon(code.trim(), sub);
      setAppliedCoupon(data.coupon); setCouponDiscount(data.discount); setCouponErr(null);
    } catch (e2) { setCouponErr(String(e2?.message || tx('checkout.couponInvalid'))); }
    setCouponLoading(false);
  };
  const removeCoupon = () => { setAppliedCoupon(null); setCouponDiscount(0); setCouponCode(''); setCouponErr(null); };

  const handleAddressBlur = (val) => {
    if (!val.trim()) return;
    const { district: d, thana: t } = detectLocation(val);
    if (d) { setDistrict(d); if (t) setThana(t); setAutoDetected(true); } else { setAutoDetected(false); }
  };

  const submit = async (ev) => {
    ev.stopPropagation();
    if (busy || !ctx.preview) return;
    if (!form.name.trim()) { setErr(tx('checkout.errName')); return; }
    if (!isValidBDPhone(form.phone)) { setErr(tx('checkout.errPhone')); return; }
    if (!district) { setErr(tx('checkout.errDistrict')); return; }
    if (!thana) { setErr(tx('checkout.errThana')); return; }
    setErr(null);
    if (!ctx.placeCartOrder) {
      setDone({ num: '#SHQ-1042 (preview)', msg: 'On your live store this lands in Dakio Orders and clears the bag.' });
      return;
    }
    setBusy(true);
    const eventId = ck.purchaseId();
    ck.paymentInfo(PAY_TYPE[payK] || payK);
    try {
      const res = await ctx.placeCartOrder({ bag, name: form.name, phone: form.phone, email: form.email, address: form.address, note: form.note, district, city: thana, pay: payK, couponCode: appliedCoupon?.code, shippingCharge: dlv, eventId, tracking: ck.trackingFor(eventId) });
      if (res.otpRequired) {
        setOtpSessionToken(res.sessionToken); setOtpMaskedPhone(res.maskedPhone); setOtpExpiresAt(res.expiresAt ? new Date(res.expiresAt) : null);
        setOtpStep(true); setBusy(false); return;
      }
      ck.purchase(res.data, { value: sub - (couponDiscount || 0), paymentType: PAY_TYPE[payK] || payK });
      setDone(res);
      if (ctx.storeSlug) clearCart(ctx.storeSlug);
    } catch (e2) {
      setErr(String(e2?.message || tx('order.failed')));
    } finally { setBusy(false); }
  };

  const verifyOtp = async (ev) => {
    ev && ev.stopPropagation();
    if (otpVerifying || otpInput.length !== 6 || !ctx.verifyCheckoutOtp) return;
    setOtpErr(null); setOtpVerifying(true);
    const r = await ctx.verifyCheckoutOtp(otpSessionToken, otpInput, ck.trackingFor(ck.purchaseId()));
    if (!r.ok) {
      if (r.status === 410 || r.status === 429) {
        setOtpStep(false); setOtpInput(''); setOtpSessionToken(''); setErr(r.error || tx('checkout.verifyFailed'));
      } else {
        setOtpErr((r.error || tx('checkout.wrongCode')) + (r.attemptsLeft != null ? ' (' + tx('checkout.attemptsLeft', { n: r.attemptsLeft }) + ')' : ''));
      }
      setOtpVerifying(false); return;
    }
    ck.purchase(r.data, { value: sub - (couponDiscount || 0), paymentType: PAY_TYPE[payK] || payK });
    setDone(r);
    if (ctx.storeSlug) clearCart(ctx.storeSlug);
    setOtpVerifying(false);
  };

  // ── The look: Stripe-style, the same on every store (owner, 2026-12-15) ──
  // Every store's checkout looks the same, whatever its palette or font
  // pairing: its own font (Inter, Bangla in Hind Siliguri) and colours (CO).
  // Only what it does is the store's: its words, payment methods, delivery
  // rates, coupons. The summary sits on a soft grey panel at the left, the
  // form on white at the right, a light border between (no shadow).
  const CO = { font: "'Inter','Hind Siliguri',system-ui,-apple-system,sans-serif", ink: '#1a1f36', sub: '#6b7280', faint: '#9aa1ab', line: '#e0e3e8', soft: '#f7f8fa', tint: '#fbfcfd', bg: '#ffffff', btn: '#1a1f36', ok: '#15803d', err: '#b42318' };
  // 'FULL NAME' → 'Full name' (the words are shared with older layouts that
  // draw them in capitals); Bangla has no case and is left as it is.
  const say = (k, vars) => { const s = tx(k, vars); return /^[^a-z]*[A-Z][^a-z]*$/.test(s) ? s.charAt(0) + s.slice(1).toLowerCase() : s; };
  const shadow = '0 1px 1px rgba(0,0,0,0.03), 0 3px 6px rgba(18,42,66,0.02)';
  const box = { width: '100%', height: 44, padding: '0 12px', borderRadius: 7, border: '1px solid ' + CO.line, backgroundColor: CO.bg, color: CO.ink, fontFamily: CO.font, fontSize: 14, outline: 'none', boxSizing: 'border-box', boxShadow: shadow };
  const caret = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%239aa1ab' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";
  const pick = { ...box, border: 0, borderRadius: 0, boxShadow: 'none', appearance: 'none', WebkitAppearance: 'none', cursor: 'pointer', paddingRight: 34, backgroundImage: caret, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 12px center' };
  const label = { fontFamily: CO.font, fontSize: 13, fontWeight: 500, color: '#30313d', margin: '0 0 6px' };
  const optional = <span style={{ color: CO.sub, fontWeight: 400 }}> {tx('checkout.optional')}</span>;
  const h3 = { fontFamily: CO.font, fontSize: 16, fontWeight: 600, color: CO.ink, margin: '0 0 14px', letterSpacing: '-0.1px' };
  const money = { fontVariantNumeric: 'tabular-nums' };
  const Ico = ({ d, size = 16, sw = 2, style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, ...style }} aria-hidden="true">{d}</svg>
  );
  const IC = {
    back: <><path d="m12 19-7-7 7-7" /><path d="M19 12H5" /></>,
    lock: <><rect width="18" height="11" x="3" y="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>,
    check: <path d="M20 6 9 17l-5-5" />,
    x: <><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>,
    minus: <path d="M5 12h14" />,
    plus: <><path d="M5 12h14" /><path d="M12 5v14" /></>,
    up: <path d="m18 15-6-6-6 6" />,
    down: <path d="m6 9 6 6 6-6" />,
    tag: <><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" /><circle cx="7.5" cy="7.5" r=".5" fill="currentColor" /></>,
    phone: <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />,
    shield: <><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></>,
    swap: <><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /><path d="M8 16H3v5" /></>,
  };
  const spinner = <div style={{ width: 14, height: 14, borderRadius: 99, border: '2px solid rgba(255,255,255,0.35)', borderTopColor: '#fff', animation: 'dkco-spin .7s linear infinite' }} />;
  const button = { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, height: 48, padding: '0 20px', borderRadius: 8, background: CO.btn, color: '#fff', fontFamily: CO.font, fontWeight: 600, fontSize: 15, cursor: 'pointer', boxShadow: '0 1px 2px rgba(0,0,0,0.08), inset 0 1px 0 rgba(255,255,255,0.08)' };
  const head = (
    <>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Hind+Siliguri:wght@400;500;600;700&display=swap" precedence="default" />
      <style>{'@keyframes dkco-spin{to{transform:rotate(360deg)}}@keyframes dkco-pop{0%{transform:scale(.4);opacity:0}60%{transform:scale(1.12)}100%{transform:scale(1);opacity:1}}.dkco input::placeholder,.dkco textarea::placeholder{color:#9aa1ab}.dkco input:focus,.dkco textarea:focus{border-color:#1a1f36!important;box-shadow:0 0 0 3px rgba(26,31,54,.12)!important}.dkco select:focus{outline:2px solid rgba(26,31,54,.25);outline-offset:-2px}.dkco-back:hover{background:#eef0f3}@keyframes dkco-shimmer{0%{background-position:-480px 0}100%{background-position:480px 0}}@keyframes dkco-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}.dkco-sk{background:#eceef2 linear-gradient(90deg,#eceef2 0,#f6f7f9 40%,#eceef2 80%) no-repeat;background-size:480px 100%;animation:dkco-shimmer 1.3s ease-in-out infinite;border-radius:7px}.dkco-in{animation:dkco-in .32s ease-out both}@media (prefers-reduced-motion:reduce){.dkco-sk{animation:none}.dkco-in{animation:none}}'}</style>
    </>
  );
  // At least the screen's height: with no site header or footer, a short
  // state (an empty bag) must not leave the theme's colour showing below it.
  const page = { fontFamily: CO.font, color: CO.ink, background: CO.bg, WebkitFontSmoothing: 'antialiased', minHeight: '100vh', boxSizing: 'border-box' };
  const nItems = bag.reduce((n, l) => n + l.qty, 0);

  const summaryBlock = (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {bag.map((l) => {
          const lineSizes = String(l.p.sizes || '').split(',').map((s) => s.trim()).filter(Boolean);
          const sizeOptions = l.size && !lineSizes.includes(l.size) ? [l.size, ...lineSizes] : lineSizes;
          const step = { width: 24, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', color: CO.sub, cursor: 'pointer' };
          return (
            <div key={l.pid + ':' + (l.size || '') + ':' + (l.addOnOf || '')} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
              <div style={{ width: 48, height: 48, flexShrink: 0, borderRadius: 8, overflow: 'hidden', position: 'relative', background: CO.bg, border: '1px solid ' + CO.line }}>
                <ImageSlot slotId={'st-prod-' + l.p.id} assets={{ ...(ctx.assets || {}), ['st-prod-' + l.p.id]: (ctx.assets || {})['st-prod-' + l.p.id] || l.p.img }} fit="cover" placeholder="" preview />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.p.n}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                  {sizeOptions.length > 0 && (
                    <select
                      value={l.size || ''} onClick={(e) => e.stopPropagation()} aria-label={tx('checkout.summary')}
                      onChange={(e) => { if (ctx.storeSlug) updateSize(ctx.storeSlug, l.pid, l.size, e.target.value, l.addOnOf); }}
                      style={{ fontFamily: CO.font, fontSize: 12, color: CO.ink, background: CO.bg + ' ' + caret + ' no-repeat right 4px center', border: '1px solid ' + CO.line, borderRadius: 6, padding: '3px 22px 3px 8px', outline: 'none', cursor: 'pointer', appearance: 'none', WebkitAppearance: 'none' }}
                    >
                      {sizeOptions.map((z) => <option key={z} value={z}>{tx('cart.size', { size: z })}</option>)}
                    </select>
                  )}
                  <div style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid ' + CO.line, borderRadius: 6, background: CO.bg, height: 24 }}>
                    <span role="button" onClick={(e) => { e.stopPropagation(); setBagLineQty(ctx, l, l.qty - 1); }} style={step}><Ico d={IC.minus} size={12} /></span>
                    <b style={{ minWidth: 18, textAlign: 'center', fontSize: 12, fontWeight: 600 }}>{l.qty}</b>
                    <span role="button" onClick={(e) => { e.stopPropagation(); setBagLineQty(ctx, l, l.qty + 1); }} style={step}><Ico d={IC.plus} size={12} /></span>
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, flexShrink: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, ...money }}>{fmtPr(l.p.pr * l.qty)}</div>
                <span role="button" onClick={(e) => { e.stopPropagation(); setBagLineQty(ctx, l, 0); }} title={tx('cart.remove')} aria-label={tx('cart.remove')} style={{ color: CO.faint, cursor: 'pointer', display: 'flex' }}><Ico d={IC.x} size={14} /></span>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ height: 1, background: CO.line, margin: '22px 0' }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
        <span>{tx('cart.subtotal')} <span style={{ color: CO.sub, fontSize: 12.5 }}>· {tx(nItems === 1 ? 'cart.count1' : 'cart.countN', { n: nItems })}</span></span>
        <span style={money}>{fmtPr(sub)}</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginTop: 12 }}>
        <span>{tx('cart.delivery')}{district ? <span style={{ color: CO.sub, fontSize: 12.5 }}> · {insideDhaka ? tx('checkout.insideDhaka') : tx('checkout.outsideDhaka')}</span> : null}</span>
        <span style={{ ...money, ...(district ? {} : { color: CO.sub, fontSize: 12.5 }) }}>{district ? (dlv === 0 ? tx('delivery.free') : fmtPr(dlv)) : tx('checkout.selectDistrict')}</span>
      </div>

      {appliedCoupon ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#eef2f7', borderRadius: 6, padding: '4px 6px 4px 8px', fontSize: 12.5, fontWeight: 600 }}>
            <Ico d={IC.tag} size={13} />{tx('checkout.applied', { code: appliedCoupon.code })}
            <span role="button" onClick={(e) => { e.stopPropagation(); removeCoupon(); }} title={tx('cart.remove')} aria-label={tx('cart.remove')} style={{ display: 'flex', color: CO.sub, cursor: 'pointer', marginLeft: 2 }}><Ico d={IC.x} size={13} /></span>
          </span>
          <span style={{ ...money, color: CO.ok }}>−{fmtPr(couponDiscount)}</span>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          <input
            value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === 'Enter' && applyCoupon(couponCode)}
            onClick={(e) => e.stopPropagation()} placeholder={tx('checkout.codePlaceholder')} aria-label={tx('checkout.codePlaceholder')}
            style={{ ...box, flex: 1, minWidth: 0 }} readOnly={!ctx.preview}
          />
          <div
            role="button"
            onClick={(e) => { e.stopPropagation(); applyCoupon(couponCode); }}
            style={{ ...box, width: 'auto', flexShrink: 0, padding: '0 18px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, cursor: 'pointer', color: couponCode.trim() ? CO.ink : CO.faint }}
          >
            {couponLoading ? '…' : tx('checkout.apply')}
          </div>
        </div>
      )}
      {couponErr && <div style={{ fontSize: 12.5, color: CO.err, marginTop: 6 }}>{couponErr}</div>}

      <div style={{ height: 1, background: CO.line, margin: '22px 0' }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15, fontWeight: 600 }}>
        <span>{tx('checkout.total')}</span><span style={money}>{fmtPr(total)}</span>
      </div>
    </>
  );

  // The store, as on Stripe: no site header above the checkout (PublicSite
  // and the canvas leave it out); a back arrow and the store's logo, or its
  // name, at the top, both leading back to the website's home page, not the
  // bag (owner, 2026-12-15). brand = { name, logo } from the site.
  const toSite = ctx.onHome || (ctx.onGoPage ? () => ctx.onGoPage('home') : ctx.onShop);
  const goSite = ctx.preview && toSite ? () => toSite() : undefined;
  const storeName = (brand && brand.name) || (ctx.theme && ctx.theme.brandName) || '';
  const storeMark = brand && brand.logo
    ? <img src={brand.logo} alt={storeName} style={{ height: 28, maxWidth: 170, width: 'auto', objectFit: 'contain', objectPosition: 'left', display: 'block' }} />
    : <span style={{ fontSize: 15, fontWeight: 600, color: CO.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{storeName}</span>;
  const storeRow = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
      <span role="button" className="dkco-back" onClick={goSite} aria-label={tx('checkout.backToStore')} title={tx('checkout.backToStore')} style={{ width: 30, height: 30, marginLeft: -6, borderRadius: 99, display: 'flex', alignItems: 'center', justifyContent: 'center', color: CO.sub, cursor: 'pointer', flexShrink: 0 }}>
        <Ico d={IC.back} size={18} />
      </span>
      <span role="link" onClick={goSite} title={tx('checkout.backToStore')} style={{ display: 'flex', alignItems: 'center', minWidth: 0, cursor: 'pointer' }}>
        {storeMark}
      </span>
    </div>
  );
  /* ── OTP verification screen ──────────────────────────────── */
  if (otpStep) {
    const minutesLeft = otpExpiresAt ? Math.max(0, Math.ceil((otpExpiresAt - Date.now()) / 60000)) : 5;
    return (
      <div className="dkco" style={{ ...page, padding: (mob ? 40 : 80) + 'px 20px' }}>
        {head}
        <div style={{ maxWidth: 400, margin: '0 auto' }}>
          {/* The store only: mid-code the one way back is to the form, just below. */}
          <div style={{ display: 'flex', marginBottom: 30 }}>{storeMark}</div>
          <div role="button" onClick={() => { setOtpStep(false); setOtpInput(''); setOtpErr(null); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 500, color: CO.sub, cursor: 'pointer' }}>
            <Ico d={IC.back} size={16} />{tx('checkout.back')}
          </div>
          <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.2px', marginTop: 26 }}>{tx('checkout.verifyHead')}</div>
          <div style={{ fontSize: 14, color: CO.sub, lineHeight: 1.55, marginTop: 8 }}>{tx('checkout.sentCodeA')}<b style={{ color: CO.ink }}>{otpMaskedPhone}</b>{tx('checkout.sentCodeB')}</div>
          {/* Six boxes drawn over one real input, so paste and SMS autofill still work. */}
          <label style={{ position: 'relative', display: 'flex', gap: 8, marginTop: 20, cursor: 'text' }}>
            {[0, 1, 2, 3, 4, 5].map((i) => {
              const at = i === Math.min(otpInput.length, 5) && ctx.preview;
              return (
                <div key={i} style={{ ...box, width: 'auto', flex: 1, maxWidth: 52, height: 56, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 600, ...(otpErr ? { borderColor: CO.err } : at ? { borderColor: CO.ink, boxShadow: '0 0 0 3px rgba(26,31,54,0.12)' } : {}) }}>{otpInput[i] || ''}</div>
              );
            })}
            <input
              type="tel" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otpInput} aria-label={tx('checkout.otpPlaceholder')}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
              onKeyDown={(e) => e.key === 'Enter' && verifyOtp(e)}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, fontSize: 16, border: 0, padding: 0 }}
              readOnly={!ctx.preview}
            />
          </label>
          {otpErr && <div style={{ fontSize: 12.5, color: CO.err, marginTop: 10 }}>{otpErr}</div>}
          <div style={{ fontSize: 12.5, color: CO.sub, marginTop: 10 }}>{tx(minutesLeft !== 1 ? 'checkout.expiresN' : 'checkout.expires1', { n: minutesLeft })}</div>
          <div role="button" onClick={verifyOtp} style={{ ...button, marginTop: 22, ...((otpVerifying || otpInput.length !== 6) ? { opacity: 0.5, pointerEvents: 'none' } : {}) }}>
            {otpVerifying && spinner}
            {otpVerifying ? tx('checkout.verifying') : tx('checkout.confirm')}
          </div>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="dkco" style={{ ...page, padding: (mob ? 20 : 32) + 'px 20px ' + (mob ? 56 : 90) + 'px', textAlign: 'center' }}>
        {head}
        <div style={{ maxWidth: 1120, margin: '0 auto ' + (mob ? 36 : 56) + 'px', textAlign: 'left' }}>{storeRow}</div>
        <div style={{ margin: '0 auto', width: 60, height: 60, borderRadius: 99, background: '#ecfdf3', color: CO.ok, display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'dkco-pop .4s ease both' }}>
          <Ico d={IC.check} size={28} sw={2.6} />
        </div>
        <div style={{ fontSize: mob ? 24 : 28, fontWeight: 600, letterSpacing: '-0.3px', marginTop: 18 }}>{tx('checkout.placed')}</div>
        <div style={{ fontSize: 15, fontWeight: 600, color: CO.sub, marginTop: 8, ...money }}>{done.num}</div>
        {done.msg && <div style={{ fontSize: 14, color: CO.sub, marginTop: 10, lineHeight: 1.6, maxWidth: 420, marginLeft: 'auto', marginRight: 'auto' }}>{done.msg}</div>}
        <div style={{ maxWidth: 340, margin: '26px auto 0' }}>
          <div role="button" onClick={ctx.onAccount ? () => ctx.onAccount() : undefined} style={button}>{tx('checkout.track')}</div>
          <div role="button" onClick={ctx.onShop ? () => ctx.onShop() : undefined} style={{ marginTop: 14, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>{tx('checkout.keepShopping')}</div>
        </div>
      </div>
    );
  }

  // The bag is not known yet: a skeleton in the checkout's own shape.
  if (loading) {
    const sk = (w, h, extra) => <div className="dkco-sk" style={{ width: w, height: h, ...extra }} />;
    const line = (n) => (
      <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        {sk(48, 48, { borderRadius: 8, flexShrink: 0 })}
        <div style={{ flex: 1 }}>{sk('62%', 13)}{sk('38%', 11, { marginTop: 9 })}</div>
        {sk(n, 13)}
      </div>
    );
    const field = (label = '30%') => <div style={{ marginTop: 16 }}>{sk(label, 12)}{sk('100%', 44, { marginTop: 8 })}</div>;
    const formSk = (
      <>
        {sk('48%', 18)}
        {field('28%')}{field('34%')}{field('22%')}
        <div style={{ marginTop: 26 }}>{sk('30%', 12)}{sk('100%', 110, { marginTop: 8 })}</div>
        <div style={{ marginTop: 30 }}>{sk('40%', 18)}{sk('100%', 124, { marginTop: 14, borderRadius: 8 })}</div>
        {sk('100%', 48, { marginTop: 22, borderRadius: 8 })}
      </>
    );
    const storeSk = <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>{sk(22, 22, { borderRadius: 99 })}{sk(120, 22)}</div>;
    return (
      <div className="dkco" style={page} aria-busy="true" aria-label={tx('checkout.head')}>
        {head}
        {mob ? (
          <>
            <div style={{ padding: '14px 20px', borderBottom: '1px solid ' + CO.line }}>{storeSk}</div>
            <div style={{ padding: '15px 20px', background: CO.soft, borderBottom: '1px solid ' + CO.line, display: 'flex', justifyContent: 'space-between' }}>{sk('44%', 14)}{sk(64, 14)}</div>
            <div style={{ padding: '24px 20px 48px' }}>{formSk}</div>
          </>
        ) : (
          <div style={{ display: 'flex', alignItems: 'stretch' }}>
            <div style={{ flex: 1, background: CO.soft, display: 'flex', justifyContent: 'flex-end', padding: '44px 56px 56px' }}>
              <div style={{ width: '100%', maxWidth: 400 }}>
                {storeSk}
                {sk(90, 14, { marginTop: 30 })}
                {sk(170, 36, { marginTop: 10 })}
                <div style={{ marginTop: 30, display: 'flex', flexDirection: 'column', gap: 18 }}>{line(56)}{line(64)}</div>
                <div style={{ height: 1, background: CO.line, margin: '22px 0' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>{sk('34%', 13)}{sk(60, 13)}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14 }}>{sk('46%', 13)}{sk(44, 13)}</div>
                {sk('100%', 44, { marginTop: 16 })}
              </div>
            </div>
            <div style={{ flex: 1, background: CO.bg, borderLeft: '1px solid #e6e8ec', padding: '44px 56px 56px' }}>
              <div style={{ width: '100%', maxWidth: 420 }}>{formSk}</div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (bag.length === 0) {
    return (
      <div className="dkco dkco-in" style={{ ...page, padding: (mob ? 20 : 32) + 'px 20px ' + (mob ? 56 : 90) + 'px', textAlign: 'center' }}>
        {head}
        <div style={{ maxWidth: 1120, margin: '0 auto ' + (mob ? 36 : 56) + 'px', textAlign: 'left' }}>{storeRow}</div>
        <div style={{ fontSize: 15, color: CO.sub, marginBottom: 20 }}>{tx('checkout.emptyBag')}</div>
        <div role="button" onClick={ctx.preview && ctx.onShop ? () => ctx.onShop() : undefined} style={{ ...button, display: 'inline-flex' }}>{tx('cart.browse')}</div>
      </div>
    );
  }

  const radio = (on) => <span style={{ width: 16, height: 16, borderRadius: 99, flexShrink: 0, boxSizing: 'border-box', border: on ? '5px solid ' + CO.ink : '1.5px solid #c4c9d2', background: CO.bg }} />;
  const payRow = (on) => ({ display: 'flex', alignItems: 'center', gap: 12, padding: '14px', cursor: 'pointer', background: on ? CO.tint : CO.bg });

  const form_ = (
    <>
      <div style={h3}>{tx('checkout.contact')}</div>
      <div style={label}>{say('checkout.fullName')}</div>
      <input onClick={(ev) => ev.stopPropagation()} value={form.name} onChange={(ev) => setForm((f) => ({ ...f, name: ev.target.value }))} placeholder={tx('checkout.namePlaceholder')} autoComplete="name" style={box} readOnly={!ctx.preview} />
      <div style={{ ...label, marginTop: 14 }}>{say('checkout.phone')}</div>
      <input onClick={(ev) => ev.stopPropagation()} type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={(ev) => setForm((f) => ({ ...f, phone: ev.target.value }))} placeholder="01XXXXXXXXX" style={box} readOnly={!ctx.preview} />
      <div style={{ ...label, marginTop: 14 }}>{say('checkout.email')}{optional}</div>
      <input onClick={(ev) => ev.stopPropagation()} type="email" autoComplete="email" value={form.email} onChange={(ev) => setForm((f) => ({ ...f, email: ev.target.value }))} placeholder="you@email.com" style={box} readOnly={!ctx.preview} />

      <div style={{ ...label, marginTop: 26 }}>{say('checkout.address')}</div>
      {/* Address, district and thana in one box, as one address. */}
      <div style={{ border: '1px solid ' + CO.line, borderRadius: 7, overflow: 'hidden', boxShadow: shadow, background: CO.bg }}>
        <textarea
          onClick={(ev) => ev.stopPropagation()} value={form.address} rows={2} autoComplete="street-address"
          onChange={(ev) => setForm((f) => ({ ...f, address: ev.target.value }))}
          onBlur={(ev) => handleAddressBlur(ev.target.value)}
          placeholder={tx('checkout.addressPlaceholder')} style={{ ...box, height: 'auto', minHeight: 64, padding: '11px 12px', border: 0, borderRadius: 0, boxShadow: 'none', resize: 'none', lineHeight: 1.5, display: 'block' }} readOnly={!ctx.preview}
        />
        <div style={{ display: 'flex', borderTop: '1px solid ' + CO.line }}>
          <select
            value={district} disabled={!ctx.preview} aria-label={say('checkout.district')}
            onChange={(ev) => { ev.stopPropagation(); setDistrict(ev.target.value); setThana(''); setAutoDetected(false); }}
            onClick={(ev) => ev.stopPropagation()} style={{ ...pick, flex: 1, minWidth: 0, color: district ? CO.ink : CO.faint }}
          >
            <option value="">{tx('checkout.selectDistrict')}</option>
            {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select
            value={thana} disabled={!district || !ctx.preview} aria-label={say('checkout.thana')}
            onChange={(ev) => { ev.stopPropagation(); setThana(ev.target.value); }}
            onClick={(ev) => ev.stopPropagation()} style={{ ...pick, flex: 1, minWidth: 0, borderLeft: '1px solid ' + CO.line, color: thana ? CO.ink : CO.faint, ...(district ? {} : { backgroundColor: CO.soft, cursor: 'default' }) }}
          >
            <option value="">{tx('checkout.selectThana')}</option>
            {getThanas(district).map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      </div>
      {autoDetected && district && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: CO.ok, fontSize: 12.5, fontWeight: 500, marginTop: 8 }}>
          <Ico d={IC.check} size={13} sw={2.6} />{tx('checkout.autoDetected')}
        </div>
      )}
      {district && (
        <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid ' + CO.line, borderRadius: 7, padding: '12px 14px', background: CO.tint, fontSize: 13.5 }}>
          <span>{insideDhaka ? tx('checkout.insideDhaka') : tx('checkout.outsideDhaka')}</span>
          <b style={{ fontWeight: 600, ...money }}>{freeByAmount ? tx('delivery.free') : fmtPr(dlv)}</b>
        </div>
      )}
      <div style={{ ...label, marginTop: 14 }}>{say('checkout.orderNote')}{optional}</div>
      <input onClick={(ev) => ev.stopPropagation()} value={form.note} onChange={(ev) => setForm((f) => ({ ...f, note: ev.target.value }))} placeholder={tx('checkout.notePlaceholder')} style={box} readOnly={!ctx.preview} />

      <div style={{ ...h3, marginTop: 30 }}>{tx('checkout.payment')}</div>
      <div style={{ border: '1px solid ' + CO.line, borderRadius: 8, overflow: 'hidden', boxShadow: '0 1px 1px rgba(0,0,0,0.03)' }}>
        {hasCod && (
          <div role="radio" aria-checked={payGroup === 'cod'} onClick={ctx.preview ? (ev) => { ev.stopPropagation(); setPay('cod'); } : undefined} style={payRow(payGroup === 'cod')}>
            {radio(payGroup === 'cod')}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{payLbl(tx, 'cod').n}</div>
              <div style={{ fontSize: 12.5, color: CO.sub, marginTop: 2 }}>{payLbl(tx, 'cod').d}</div>
            </div>
            <img src="/payments/cash.svg" alt={tx('checkout.cashAlt')} style={{ height: 26, width: 'auto', flexShrink: 0 }} />
          </div>
        )}
        {hasOnline && (
          <div style={{ ...(hasCod ? { borderTop: '1px solid ' + CO.line } : {}), background: payGroup === 'online' ? CO.tint : CO.bg }}>
            <div role="radio" aria-checked={payGroup === 'online'} onClick={ctx.preview ? (ev) => { ev.stopPropagation(); selectOnline(); } : undefined} style={{ ...payRow(false), background: 'transparent' }}>
              {radio(payGroup === 'online')}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{tx('checkout.payOnline')}</div>
                <div style={{ fontSize: 12.5, color: CO.sub, marginTop: 2 }}>{tx('checkout.payOnlineSub')}</div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0, flexWrap: 'wrap', maxWidth: 150, justifyContent: 'flex-end' }}>
                {onlineMethods.includes('bkash') && <img src="/payments/bkash.png" alt="bKash" style={{ height: 18, width: 'auto' }} />}
                {onlineMethods.includes('nagad') && <img src="/payments/nagad.svg" alt="Nagad" style={{ height: 18, width: 'auto' }} />}
              </div>
            </div>
            {payGroup === 'online' && onlineMethods.length > 1 && (
              <div onClick={(ev) => ev.stopPropagation()} style={{ display: 'flex', gap: 8, padding: '0 14px 14px 42px', flexWrap: 'wrap' }}>
                {onlineMethods.map((k) => (
                  <div key={k} role="radio" aria-checked={payK === k} onClick={ctx.preview ? () => setPay(k) : undefined} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '7px 12px', borderRadius: 7, border: '1px solid ' + (payK === k ? CO.ink : CO.line), boxShadow: payK === k ? '0 0 0 1px ' + CO.ink : 'none', background: CO.bg, fontSize: 13, fontWeight: 500, cursor: 'pointer' }}>
                    <img src={'/payments/' + (k === 'bkash' ? 'bkash.png' : 'nagad.svg')} alt="" style={{ height: 14, width: 'auto' }} />
                    {payLbl(tx, k).n}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {err && <div role="alert" style={{ marginTop: 14, padding: '10px 12px', borderRadius: 7, background: '#fef2f2', color: CO.err, fontSize: 13, lineHeight: 1.5 }}>{err}</div>}
      <div role="button" onClick={submit} style={{ ...button, marginTop: 22, ...(busy ? { opacity: 0.6, pointerEvents: 'none' } : {}) }}>
        {busy ? spinner : <Ico d={IC.lock} size={15} sw={2.2} />}
        {busy ? tx('checkout.placing') : tx('checkout.place', { total: fmtPr(total) })}
      </div>
      <div style={{ marginTop: 14, display: 'flex', gap: 8, justifyContent: 'center', color: CO.sub, fontSize: 12.5, lineHeight: 1.5, textAlign: 'center' }}>
        <Ico d={IC.phone} size={13} style={{ marginTop: 3 }} />
        <Editable secId="__sys:checkout" k="note" value={cs.note} style={''} preview={ctx.preview} tag="span" />
      </div>
      {cs.trust !== false && (
        <div style={{ marginTop: 12, display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '8px 18px', color: CO.sub, fontSize: 12 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Ico d={IC.shield} size={13} />{tx('checkout.trust.ssl')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Ico d={IC.swap} size={13} />{tx('checkout.trust.exchange')}</span>
        </div>
      )}
      <div style={{ marginTop: 28, textAlign: 'center', color: CO.faint, fontSize: 12 }}>Powered by <b style={{ color: CO.sub, fontWeight: 600 }}>Dakio</b></div>
    </>
  );

  if (mob) {
    return (
      <div className="dkco dkco-in" style={page}>
        {head}
        <div style={{ padding: '14px 20px', borderBottom: '1px solid ' + CO.line }}>{storeRow}</div>
        <div style={{ background: CO.soft, borderBottom: '1px solid ' + CO.line }}>
          <div role="button" aria-expanded={summaryOpen} onClick={(e) => { e.stopPropagation(); setSummaryOpen((v) => !v); }} style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', fontSize: 14 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 500 }}>{tx('checkout.summaryCount', { n: nItems })}<Ico d={summaryOpen ? IC.up : IC.down} size={14} /></span>
            <b style={{ fontWeight: 600, ...money }}>{fmtPr(total)}</b>
          </div>
          {summaryOpen && <div style={{ padding: '4px 20px 22px' }}>{summaryBlock}</div>}
        </div>
        <div style={{ padding: '24px 20px 48px' }}>{form_}</div>
      </div>
    );
  }

  return (
    <div className="dkco dkco-in" style={{ ...page, display: 'flex', alignItems: 'stretch' }}>
      {head}
      <div style={{ flex: 1, background: CO.soft, display: 'flex', justifyContent: 'flex-end', padding: '44px 56px 56px' }}>
        <div style={{ width: '100%', maxWidth: 400 }}>
          {storeRow}
          <div style={{ marginTop: 28, color: CO.sub, fontSize: 15, fontWeight: 500 }}>{tx('checkout.head')}</div>
          <div style={{ fontSize: 36, fontWeight: 600, letterSpacing: '-0.8px', marginTop: 4, ...money }}>{fmtPr(total)}</div>
          <div style={{ marginTop: 28 }}>{summaryBlock}</div>
        </div>
      </div>
      <div style={{ flex: 1, background: CO.bg, borderLeft: '1px solid #e6e8ec', padding: '44px 56px 56px' }}>
        <div style={{ width: '100%', maxWidth: 420 }}>{form_}</div>
      </div>
    </div>
  );
}

// ── /account — order lookup by phone + OTP ──────────────────────────────────
const STATUS_COL = {
  PENDING: '#B07A2A', CONFIRMED: '#3E7A45', PROCESSING: '#3E7A45', SHIPPED: '#1F6E63',
  DELIVERED: '#3E7A45', CANCELLED: '#B03A2E', RETURNED: '#B03A2E',
};
const STATUS_LBL = { PENDING: 'Confirming', CONFIRMED: 'Confirmed', PROCESSING: 'Packing', SHIPPED: 'On the way', DELIVERED: 'Delivered', CANCELLED: 'Cancelled', RETURNED: 'Returned' };

export function AccountPage({ ctx, sys, edit }) {
  const { P, F, C, mob } = ctx;
  const c = co('base', P);
  const tx = siteText(ctx.theme?.lang);
  const ap = sys10t(sys, 'account', tx);
  const headFont = 'font-family:' + F.h + '; font-weight:' + F.hw + '; letter-spacing:' + F.ls + ';';
  const B = btnColors('base', P);
  const [step, setStep] = useState('phone'); // phone → otp → orders
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [session, setSession] = useState(null);
  const [orders, setOrders] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [devCode, setDevCode] = useState(null);

  const lbl = 'font-family:' + F.b + '; font-size:10.5px; font-weight:800; letter-spacing:1.4px; color:' + c.sub + ';';
  const inp = 'width:100%; padding:14px 16px; border-radius:' + Math.min(C.rs, 14) + 'px; border:1.5px solid ' + c.line + '; background:' + c.bg + '; color:' + c.fg + '; font-family:' + F.b + '; font-size:13.5px; outline:none; box-sizing:border-box;';

  const sendCode = async (ev) => {
    ev && ev.stopPropagation();
    if (busy || !ctx.preview) return;
    setErr(null);
    if (!ctx.accountOtp) { setStep('otp'); setDevCode('1042 (canvas preview)'); return; }
    setBusy(true);
    try {
      const r = await ctx.accountOtp(phone);
      setSession(r.sessionToken);
      setDevCode(r.devCode || null);
      setStep('otp');
    } catch (e2) { setErr(String(e2?.message || tx('account.sendFailed'))); }
    finally { setBusy(false); }
  };

  const verify = async (ev) => {
    ev && ev.stopPropagation();
    if (busy || !ctx.preview) return;
    setErr(null);
    if (!ctx.accountOrders) {
      setOrders([
        { num: '#SHQ-1042', status: 'PENDING', total: 6800, at: new Date().toISOString() },
        { num: '#SHQ-1038', status: 'SHIPPED', total: 2400, at: new Date(Date.now() - 3 * 864e5).toISOString() },
        { num: '#SHQ-1031', status: 'DELIVERED', total: 4950, at: new Date(Date.now() - 12 * 864e5).toISOString() },
      ]);
      setStep('orders');
      return;
    }
    setBusy(true);
    try {
      const r = await ctx.accountOrders(session, otp);
      setOrders(r.orders || []);
      setStep('orders');
    } catch (e2) { setErr(String(e2?.message || tx('account.wrongCode'))); }
    finally { setBusy(false); }
  };

  return (
    <div style={sx('padding:' + (mob ? 40 : 70) + 'px ' + (mob ? 20 : 48) + 'px 90px; max-width:480px; margin:0 auto; box-sizing:border-box; text-align:center; color:' + c.fg + ';')}>
      <Editable secId="__sys:account" k="head" value={ap.head} style={headFont + 'font-size:' + (mob ? 28 : 36) + 'px; line-height:1.08;'} preview={ctx.preview} />
      <Editable secId="__sys:account" k="sub" value={ap.sub} style={'font-family:' + F.b + '; font-size:13px; color:' + c.sub + '; margin-top:10px; line-height:1.6;'} multiline preview={ctx.preview} />
      <div style={sx('margin-top:26px; padding:' + (mob ? '22px 18px' : '28px 26px') + '; border-radius:' + C.r + 'px; background:' + c.card + '; border:1px solid ' + c.line + '; text-align:left;' + (ctx.shCard || ''))}>
        {step === 'phone' && (
          <>
            <div style={sx(lbl)}>{tx('account.phone')}</div>
            <div style={{ marginTop: 8 }}><input onClick={(ev) => ev.stopPropagation()} value={phone} onChange={(ev) => setPhone(ev.target.value)} placeholder="01XXX-XXXXXX" style={sx(inp)} readOnly={!ctx.preview} /></div>
            {err && <div style={sx('margin-top:10px; font-family:' + F.b + '; font-size:12px; color:#B03A2E;')}>{err}</div>}
            <div onClick={sendCode} style={sx('margin-top:14px; display:flex; align-items:center; justify-content:center; gap:9px; padding:14px 20px; border-radius:' + C.btn + '; background:' + B.bg + '; color:' + B.fg + '; font-family:' + F.b + '; font-weight:800; font-size:13.5px; cursor:pointer;' + (busy ? ' opacity:0.6; pointer-events:none;' : ''))}>
              {busy && <div style={{ width: 13, height: 13, borderRadius: 99, border: '2px solid rgba(255,255,255,0.35)', borderTopColor: 'currentColor', animation: 'spin .7s linear infinite' }} />}
              {tx('account.textMe')}
            </div>
          </>
        )}
        {step === 'otp' && (
          <>
            <div style={sx(lbl)}>{tx('account.code')}</div>
            <div style={{ marginTop: 10 }}>
              <input onClick={(ev) => ev.stopPropagation()} value={otp} onChange={(ev) => setOtp(ev.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="••••" maxLength={4} style={sx(inp + 'text-align:center; letter-spacing:10px; font-size:20px; font-weight:800;')} readOnly={!ctx.preview} />
            </div>
            {devCode && <div style={sx('margin-top:10px; font-family:' + F.b + '; font-size:11px; color:' + c.sub + '; text-align:center;')}>Dev: SMS not configured — your code is <b>{devCode}</b></div>}
            {err && <div style={sx('margin-top:10px; font-family:' + F.b + '; font-size:12px; color:#B03A2E; text-align:center;')}>{err}</div>}
            <div onClick={verify} style={sx('margin-top:14px; display:flex; align-items:center; justify-content:center; gap:9px; padding:14px 20px; border-radius:' + C.btn + '; background:' + B.bg + '; color:' + B.fg + '; font-family:' + F.b + '; font-weight:800; font-size:13.5px; cursor:pointer;' + (busy ? ' opacity:0.6; pointer-events:none;' : ''))}>
              {busy && <div style={{ width: 13, height: 13, borderRadius: 99, border: '2px solid rgba(255,255,255,0.35)', borderTopColor: 'currentColor', animation: 'spin .7s linear infinite' }} />}
              {tx('account.show')}
            </div>
            <div style={{ marginTop: 14, display: 'flex', justifyContent: 'center', gap: 18 }}>
              <span onClick={ctx.preview ? sendCode : undefined} style={sx('font-family:' + F.b + '; font-size:12px; font-weight:700; color:' + c.sub + '; text-decoration:underline; text-underline-offset:3px; cursor:pointer;')}>{tx('account.resend')}</span>
              <span onClick={ctx.preview ? () => { setStep('phone'); setErr(null); setDevCode(null); } : undefined} style={sx('font-family:' + F.b + '; font-size:12px; font-weight:700; color:' + c.sub + '; text-decoration:underline; text-underline-offset:3px; cursor:pointer;')}>{tx('account.change')}</span>
            </div>
          </>
        )}
        {step === 'orders' && (
          <>
            {orders.length === 0 && <div style={sx('font-family:' + F.b + '; font-size:13px; color:' + c.sub + '; text-align:center; padding:14px 0;')}>{tx('account.none')}</div>}
            {orders.map((o, i) => (
              <div key={o.num} style={sx('display:flex; align-items:center; gap:12px; padding:13px 0;' + (i ? ' border-top:1px solid ' + c.line + ';' : ''))}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={sx('font-family:' + F.b + '; font-size:13.5px; font-weight:800; font-variant-numeric:tabular-nums;')}>{o.num}</div>
                  <div style={sx('font-family:' + F.b + '; font-size:11.5px; color:' + c.sub + '; margin-top:2px;')}>{fmtPr(o.total)} · {new Date(o.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div>
                </div>
                <div style={sx('flex-shrink:0; padding:5px 12px; border-radius:99px; font-family:' + F.b + '; font-size:10.5px; font-weight:800; background:color-mix(in srgb, ' + (STATUS_COL[o.status] || '#B07A2A') + ' 14%, transparent); color:' + (STATUS_COL[o.status] || '#B07A2A') + ';')}>
                  {STATUS_LBL[o.status] ? tx('account.status.' + o.status) : o.status}
                </div>
              </div>
            ))}
            <div style={{ marginTop: 14, textAlign: 'center' }}>
              <span onClick={ctx.preview ? () => { setStep('phone'); setOrders([]); setErr(null); setDevCode(null); } : undefined} style={sx('font-family:' + F.b + '; font-size:12px; font-weight:700; color:' + c.sub + '; text-decoration:underline; text-underline-offset:3px; cursor:pointer;')}>{tx('account.notYou')}</span>
            </div>
          </>
        )}
      </div>
      {step === 'orders' && (
        <div style={sx('margin-top:14px; font-family:' + F.b + '; font-size:11.5px; color:' + c.sub + ';')}>{tx('account.sms')}</div>
      )}
    </div>
  );
}
