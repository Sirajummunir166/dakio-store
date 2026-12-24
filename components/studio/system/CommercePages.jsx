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
// old route only ever offered COD. The same on every store: its own font and
// colours, not the theme's (see CO) — simple & minimal since 2026-12-24.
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
  const [couponOpen, setCouponOpen] = useState(false);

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
      setDone({ num: '#SHQ-1042 (preview)', msg: 'On your live store this lands in Dakio Orders and clears the bag.', snap: { total, dlv, payK } });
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
      setDone({ ...res, snap: { total, dlv, payK } }); // the bag clears next: keep what the thank-you shows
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
    setDone({ ...r, snap: { total, dlv, payK } });
    if (ctx.storeSlug) clearCart(ctx.storeSlug);
    setOtpVerifying(false);
  };

  // ── The look: simple & minimal, the same on every store (owner, 2026-12-24) ──
  // Every store's checkout looks the same, whatever its palette or font
  // pairing: its own font (Inter, Bangla in Hind Siliguri) and colours (CO).
  // Only what it does is the store's: its words, payment methods, delivery
  // rates, coupons. The form sits on white with the summary on a soft grey
  // panel at the right (on a phone, a folded bar at the top); every choice is
  // a bordered list where the picked row turns blue and opens its details.
  const CO = { font: "'Inter','Hind Siliguri',system-ui,-apple-system,sans-serif", ink: '#111111', sub: '#6b6b6b', faint: '#9b9b9b', line: '#dedede', soft: '#f5f5f5', chip: '#e9e9e9', bg: '#ffffff', accent: '#0b5bd3', accentSoft: '#f0f5ff', ok: '#1a7f37', err: '#c4261d' };
  // 'FULL NAME' → 'Full name' (the words are shared with older layouts that
  // draw them in capitals); Bangla has no case and is left as it is.
  const say = (k, vars) => { const s = tx(k, vars); return /^[^a-z]*[A-Z][^a-z]*$/.test(s) ? s.charAt(0) + s.slice(1).toLowerCase() : s; };
  const R = 10;
  const box = { width: '100%', height: 50, padding: '0 13px', borderRadius: R, border: '1px solid ' + CO.line, backgroundColor: CO.bg, color: CO.ink, fontFamily: CO.font, fontSize: 15, outline: 'none', boxSizing: 'border-box', display: 'block' };
  const caret = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236b6b6b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")";
  const pick = { ...box, appearance: 'none', WebkitAppearance: 'none', cursor: 'pointer', paddingRight: 36, backgroundImage: caret, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 13px center' };
  const h2 = { fontFamily: CO.font, fontSize: 20, fontWeight: 600, color: CO.ink, margin: '0 0 14px', letterSpacing: '-0.3px' };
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
  const spinner = <div style={{ width: 16, height: 16, borderRadius: 99, border: '2px solid rgba(255,255,255,0.4)', borderTopColor: '#fff', animation: 'dkco-spin .7s linear infinite' }} />;
  const button = { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, height: 56, padding: '0 22px', borderRadius: R, background: CO.accent, color: '#fff', fontFamily: CO.font, fontWeight: 600, fontSize: 16.5, cursor: 'pointer' };
  const head = (
    <>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Hind+Siliguri:wght@400;500;600;700&display=swap" precedence="default" />
      <style>{'@keyframes dkco-spin{to{transform:rotate(360deg)}}@keyframes dkco-pop{0%{transform:scale(.4);opacity:0}60%{transform:scale(1.1)}100%{transform:scale(1);opacity:1}}.dkco input::placeholder,.dkco textarea::placeholder{color:#9b9b9b}.dkco input:focus,.dkco textarea:focus,.dkco select:focus{border-color:#0b5bd3!important;box-shadow:0 0 0 1px #0b5bd3!important}.dkco-back:hover{background:#f0f0f0}.dkco-cta:hover{filter:brightness(1.08)}@keyframes dkco-shimmer{0%{background-position:-480px 0}100%{background-position:480px 0}}@keyframes dkco-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}.dkco-sk{background:#ececec linear-gradient(90deg,#ececec 0,#f6f6f6 40%,#ececec 80%) no-repeat;background-size:480px 100%;animation:dkco-shimmer 1.3s ease-in-out infinite;border-radius:8px}.dkco-in{animation:dkco-in .32s ease-out both}@media (prefers-reduced-motion:reduce){.dkco-sk{animation:none}.dkco-in{animation:none}}'}</style>
    </>
  );
  // At least the screen's height: with no site header or footer, a short
  // state (an empty bag) must not leave the theme's colour showing below it.
  const page = { fontFamily: CO.font, color: CO.ink, background: CO.bg, WebkitFontSmoothing: 'antialiased', minHeight: '100vh', boxSizing: 'border-box' };
  const nItems = bag.reduce((n, l) => n + l.qty, 0);

  const thumb = (l, size = 52) => (
    <div style={{ width: size, height: size, flexShrink: 0, borderRadius: 9, overflow: 'hidden', position: 'relative', background: CO.bg, border: '1px solid ' + CO.line }}>
      <ImageSlot slotId={'st-prod-' + l.p.id} assets={{ ...(ctx.assets || {}), ['st-prod-' + l.p.id]: (ctx.assets || {})['st-prod-' + l.p.id] || l.p.img }} fit="cover" placeholder="" preview />
    </div>
  );
  const bdt = <span style={{ fontSize: 12, fontWeight: 500, color: CO.sub, background: CO.chip, padding: '3px 7px', borderRadius: 6, marginRight: 8, verticalAlign: 'middle' }}>BDT</span>;
  const deliveryName = insideDhaka ? tx('checkout.insideDhaka') : tx('checkout.outsideDhaka');

  // The discount code: an open box on the summary panel; on a phone a small
  // "Add discount" button in the form that opens it.
  const couponBlock = appliedCoupon ? (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, background: CO.chip, borderRadius: 7, padding: '6px 8px 6px 10px', fontSize: 13, fontWeight: 600 }}>
      <Ico d={IC.tag} size={14} />{tx('checkout.applied', { code: appliedCoupon.code })}
      <span role="button" onClick={(e) => { e.stopPropagation(); removeCoupon(); }} title={tx('cart.remove')} aria-label={tx('cart.remove')} style={{ display: 'flex', color: CO.sub, cursor: 'pointer', marginLeft: 2 }}><Ico d={IC.x} size={13} /></span>
    </span>
  ) : mob && !couponOpen ? (
    <div role="button" onClick={(e) => { e.stopPropagation(); setCouponOpen(true); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 9, border: '1px solid ' + CO.line, borderRadius: R, padding: '11px 16px', fontSize: 15, fontWeight: 500, cursor: 'pointer', background: CO.bg }}>
      <Ico d={IC.tag} size={16} sw={1.9} />{tx('checkout.addDiscount')}
    </div>
  ) : (
    <>
      <div style={{ display: 'flex', gap: 10 }}>
        <input
          value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
          onKeyDown={(e) => e.key === 'Enter' && applyCoupon(couponCode)}
          onClick={(e) => e.stopPropagation()} placeholder={tx('checkout.codePlaceholder')} aria-label={tx('checkout.codePlaceholder')}
          style={{ ...box, flex: 1, minWidth: 0, ...(couponErr ? { borderColor: CO.err } : {}) }} readOnly={!ctx.preview}
        />
        <div
          role="button"
          onClick={(e) => { e.stopPropagation(); applyCoupon(couponCode); }}
          style={{ ...box, width: 'auto', flexShrink: 0, padding: '0 20px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, cursor: 'pointer', ...(couponCode.trim() ? { background: CO.ink, borderColor: CO.ink, color: '#fff' } : { background: CO.soft, color: CO.faint }) }}
        >
          {couponLoading ? '…' : tx('checkout.apply')}
        </div>
      </div>
      {couponErr && <div style={{ fontSize: 13, color: CO.err, marginTop: 6 }}>{couponErr}</div>}
    </>
  );

  const lineRow = (left, right, extra) => <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14, marginTop: 10, ...extra }}>{left}{right}</div>;
  const summaryBlock = (withCoupon) => (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {bag.map((l) => {
          const lineSizes = String(l.p.sizes || '').split(',').map((s) => s.trim()).filter(Boolean);
          const sizeOptions = l.size && !lineSizes.includes(l.size) ? [l.size, ...lineSizes] : lineSizes;
          const step = { width: 24, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', color: CO.sub, cursor: 'pointer' };
          return (
            <div key={l.pid + ':' + (l.size || '') + ':' + (l.addOnOf || '')} style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              {thumb(l)}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.p.n}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                  {sizeOptions.length > 0 && (
                    <select
                      value={l.size || ''} onClick={(e) => e.stopPropagation()} aria-label={tx('checkout.summary')}
                      onChange={(e) => { if (ctx.storeSlug) updateSize(ctx.storeSlug, l.pid, l.size, e.target.value, l.addOnOf); }}
                      style={{ fontFamily: CO.font, fontSize: 12, color: CO.ink, background: CO.bg + ' ' + caret + ' no-repeat right 4px center', backgroundSize: '13px', border: '1px solid ' + CO.line, borderRadius: 6, padding: '3px 22px 3px 8px', outline: 'none', cursor: 'pointer', appearance: 'none', WebkitAppearance: 'none' }}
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
                <div style={{ fontSize: 14, ...money }}>{fmtPr(l.p.pr * l.qty)}</div>
                <span role="button" onClick={(e) => { e.stopPropagation(); setBagLineQty(ctx, l, 0); }} title={tx('cart.remove')} aria-label={tx('cart.remove')} style={{ color: CO.faint, cursor: 'pointer', display: 'flex' }}><Ico d={IC.x} size={14} /></span>
              </div>
            </div>
          );
        })}
      </div>

      {withCoupon && <div style={{ marginTop: 22 }}>{couponBlock}</div>}

      <div style={{ marginTop: 20 }}>
        {lineRow(
          <span>{tx('cart.subtotal')} <span style={{ color: CO.sub }}>· {tx(nItems === 1 ? 'cart.count1' : 'cart.countN', { n: nItems })}</span></span>,
          <span style={money}>{fmtPr(sub)}</span>, { marginTop: 0 })}
        {lineRow(
          <span>{tx('cart.delivery')}{district ? <span style={{ color: CO.sub }}> · {deliveryName}</span> : null}</span>,
          <span style={{ ...money, ...(district ? {} : { color: CO.sub }) }}>{district ? (dlv === 0 ? tx('delivery.free') : fmtPr(dlv)) : tx('checkout.selectDistrict')}</span>)}
        {appliedCoupon && lineRow(
          <span>{tx('checkout.discount')} <span style={{ color: CO.sub }}>· {appliedCoupon.code}</span></span>,
          <span style={{ ...money, color: CO.ok }}>−{fmtPr(couponDiscount)}</span>)}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, fontSize: 19, fontWeight: 600 }}>
        <span>{tx('checkout.total')}</span><span style={money}>{bdt}{fmtPr(total)}</span>
      </div>
    </>
  );

  // The store, at the top: a back arrow and the store's logo, or its name,
  // both leading back to the website's home page, not the bag (owner,
  // 2026-12-15). No site header above the checkout. brand = { name, logo }.
  const toSite = ctx.onHome || (ctx.onGoPage ? () => ctx.onGoPage('home') : ctx.onShop);
  const goSite = ctx.preview && toSite ? () => toSite() : undefined;
  const storeName = (brand && brand.name) || (ctx.theme && ctx.theme.brandName) || '';
  const storeMark = brand && brand.logo
    ? <img src={brand.logo} alt={storeName} style={{ height: 30, maxWidth: 180, width: 'auto', objectFit: 'contain', objectPosition: 'left', display: 'block' }} />
    : <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.4px', color: CO.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{storeName}</span>;
  const storeRow = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
      <span role="button" className="dkco-back" onClick={goSite} aria-label={tx('checkout.backToStore')} title={tx('checkout.backToStore')} style={{ width: 32, height: 32, marginLeft: -6, borderRadius: 99, display: 'flex', alignItems: 'center', justifyContent: 'center', color: CO.sub, cursor: 'pointer', flexShrink: 0 }}>
        <Ico d={IC.back} size={18} />
      </span>
      <span role="link" onClick={goSite} title={tx('checkout.backToStore')} style={{ display: 'flex', alignItems: 'center', minWidth: 0, cursor: 'pointer' }}>
        {storeMark}
      </span>
    </div>
  );
  const topBar = (
    <div style={{ borderBottom: '1px solid ' + CO.line }}>
      <div style={{ maxWidth: 1120, margin: '0 auto', padding: mob ? '14px 20px' : '18px 32px', boxSizing: 'border-box' }}>{storeRow}</div>
    </div>
  );
  const card = { border: '1px solid ' + CO.line, borderRadius: 12, padding: '20px 22px', marginTop: 18, textAlign: 'left' };
  const cardHead = { fontSize: 17, fontWeight: 600, margin: '0 0 10px' };

  /* ── OTP verification screen ──────────────────────────────── */
  if (otpStep) {
    const minutesLeft = otpExpiresAt ? Math.max(0, Math.ceil((otpExpiresAt - Date.now()) / 60000)) : 5;
    return (
      <div className="dkco" style={page}>
        {head}
        {/* The store only: mid-code the one way back is to the form, just below. */}
        <div style={{ borderBottom: '1px solid ' + CO.line }}>
          <div style={{ maxWidth: 1120, margin: '0 auto', padding: mob ? '16px 20px' : '20px 32px', boxSizing: 'border-box', display: 'flex' }}>{storeMark}</div>
        </div>
        <div style={{ maxWidth: 420, margin: '0 auto', padding: (mob ? 32 : 64) + 'px 20px' }}>
          <div role="button" onClick={() => { setOtpStep(false); setOtpInput(''); setOtpErr(null); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 500, color: CO.accent, cursor: 'pointer' }}>
            <Ico d={IC.back} size={16} />{tx('checkout.back')}
          </div>
          <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.3px', marginTop: 24 }}>{tx('checkout.verifyHead')}</div>
          <div style={{ fontSize: 14.5, color: CO.sub, lineHeight: 1.55, marginTop: 8 }}>{tx('checkout.sentCodeA')}<b style={{ color: CO.ink }}>{otpMaskedPhone}</b>{tx('checkout.sentCodeB')}</div>
          {/* Six boxes drawn over one real input, so paste and SMS autofill still work. */}
          <label style={{ position: 'relative', display: 'flex', gap: 8, marginTop: 22, cursor: 'text' }}>
            {[0, 1, 2, 3, 4, 5].map((i) => {
              const at = i === Math.min(otpInput.length, 5) && ctx.preview;
              return (
                <div key={i} style={{ ...box, width: 'auto', flex: 1, maxWidth: 54, height: 58, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 600, ...(otpErr ? { borderColor: CO.err } : at ? { borderColor: CO.accent, boxShadow: '0 0 0 1px ' + CO.accent } : {}) }}>{otpInput[i] || ''}</div>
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
          {otpErr && <div style={{ fontSize: 13, color: CO.err, marginTop: 10 }}>{otpErr}</div>}
          <div style={{ fontSize: 13, color: CO.sub, marginTop: 10 }}>{tx(minutesLeft !== 1 ? 'checkout.expiresN' : 'checkout.expires1', { n: minutesLeft })}</div>
          <div role="button" className="dkco-cta" onClick={verifyOtp} style={{ ...button, marginTop: 24, ...((otpVerifying || otpInput.length !== 6) ? { opacity: 0.5, pointerEvents: 'none' } : {}) }}>
            {otpVerifying && spinner}
            {otpVerifying ? tx('checkout.verifying') : tx('checkout.confirm')}
          </div>
        </div>
      </div>
    );
  }

  /* ── Thank-you: the order, confirmed, with what was entered ── */
  if (done) {
    const snap = done.snap || {};
    const sPay = snap.payK || payK;
    const sTotal = snap.total != null ? snap.total : total;
    const sDlv = snap.dlv != null ? snap.dlv : dlv;
    const payName = payLbl(tx, sPay).n;
    const det = { fontSize: 14, color: '#444', lineHeight: 1.6, margin: 0 };
    const detHead = { fontSize: 14, fontWeight: 600, margin: '0 0 4px' };
    return (
      <div className="dkco" style={page}>
        {head}
        {topBar}
        <div style={{ maxWidth: 640, margin: '0 auto', padding: (mob ? '28px 20px 56px' : '48px 20px 90px'), boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ width: 56, height: 56, flexShrink: 0, borderRadius: 99, border: '2px solid ' + CO.accent, color: CO.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'dkco-pop .45s ease both' }}>
              <Ico d={IC.check} size={26} sw={2.4} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, color: CO.sub, ...money }}>{done.num}</div>
              <div style={{ fontSize: mob ? 22 : 26, fontWeight: 600, letterSpacing: '-0.3px', marginTop: 2 }}>{tx('checkout.placed')}</div>
            </div>
          </div>
          <div style={card}>
            <div style={cardHead}>{tx('checkout.confirmedHead')}</div>
            <p style={{ ...det, fontSize: 14.5, color: '#333' }}>{done.msg || cs.note}</p>
          </div>
          {form.name ? (
            <div style={card}>
              <div style={cardHead}>{tx('checkout.orderDetails')}</div>
              <div style={{ display: 'grid', gridTemplateColumns: mob ? '1fr' : '1fr 1fr', gap: 18, marginTop: 4 }}>
                <div><div style={detHead}>{tx('checkout.contactHead')}</div><p style={det}>{form.name}<br />{form.phone}{form.email ? <><br />{form.email}</> : null}</p></div>
                <div><div style={detHead}>{tx('checkout.deliveryAddress')}</div><p style={det}>{form.address ? <>{form.address}<br /></> : null}{[thana, district].filter(Boolean).join(', ')}</p></div>
                <div><div style={detHead}>{tx('checkout.shipHead')}</div><p style={det}>{deliveryName} · {sDlv === 0 ? tx('delivery.free') : fmtPr(sDlv)}</p></div>
                <div><div style={detHead}>{tx('checkout.payment')}</div><p style={det}>{payName} · <b style={{ fontWeight: 600, color: CO.ink, ...money }}>{fmtPr(sTotal)}</b></p></div>
              </div>
            </div>
          ) : null}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginTop: 24, flexWrap: 'wrap' }}>
            <div role="button" onClick={ctx.onShop ? () => ctx.onShop() : undefined} style={{ fontSize: 14.5, fontWeight: 500, color: CO.accent, cursor: 'pointer' }}>{tx('checkout.keepShopping')}</div>
            <div role="button" className="dkco-cta" onClick={ctx.onAccount ? () => ctx.onAccount() : undefined} style={{ ...button, height: 50, fontSize: 15.5 }}>{tx('checkout.track')}</div>
          </div>
        </div>
      </div>
    );
  }

  // The bag is not known yet: a skeleton in the checkout's own shape.
  if (loading) {
    const sk = (w, h, extra) => <div className="dkco-sk" style={{ width: w, height: h, ...extra }} />;
    const line = (n) => (
      <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        {sk(52, 52, { borderRadius: 9, flexShrink: 0 })}
        <div style={{ flex: 1 }}>{sk('62%', 13)}{sk('38%', 11, { marginTop: 9 })}</div>
        {sk(n, 13)}
      </div>
    );
    const formSk = (
      <>
        {sk('30%', 20)}
        {sk('100%', 50, { marginTop: 14, borderRadius: R })}{sk('100%', 50, { marginTop: 12, borderRadius: R })}{sk('100%', 50, { marginTop: 12, borderRadius: R })}
        {sk('30%', 20, { marginTop: 34 })}
        {sk('100%', 76, { marginTop: 14, borderRadius: R })}
        <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>{sk('50%', 50, { borderRadius: R })}{sk('50%', 50, { borderRadius: R })}</div>
        {sk('36%', 20, { marginTop: 34 })}{sk('100%', 120, { marginTop: 14, borderRadius: R })}
        {sk('100%', 56, { marginTop: 24, borderRadius: R })}
      </>
    );
    const topSk = (
      <div style={{ borderBottom: '1px solid ' + CO.line }}>
        <div style={{ maxWidth: 1120, margin: '0 auto', padding: mob ? '14px 20px' : '18px 32px', display: 'flex', alignItems: 'center', gap: 12, boxSizing: 'border-box' }}>{sk(22, 22, { borderRadius: 99 })}{sk(120, 24)}</div>
      </div>
    );
    return (
      <div className="dkco" style={page} aria-busy="true" aria-label={tx('checkout.head')}>
        {head}
        {topSk}
        {mob ? (
          <>
            <div style={{ padding: '17px 20px', background: CO.soft, borderBottom: '1px solid ' + CO.line, display: 'flex', justifyContent: 'space-between' }}>{sk('44%', 14)}{sk(64, 14)}</div>
            <div style={{ padding: '26px 20px 48px' }}>{formSk}</div>
          </>
        ) : (
          <div style={{ display: 'flex', alignItems: 'stretch', minHeight: 'calc(100vh - 70px)' }}>
            <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', padding: '38px 48px 64px' }}>
              <div style={{ width: '100%', maxWidth: 520 }}>{formSk}</div>
            </div>
            <div style={{ flex: 1, background: CO.soft, borderLeft: '1px solid ' + CO.line, padding: '38px 48px' }}>
              <div style={{ width: '100%', maxWidth: 440 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>{line(56)}{line(64)}</div>
                {sk('100%', 50, { marginTop: 22, borderRadius: R })}
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20 }}>{sk('34%', 13)}{sk(60, 13)}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12 }}>{sk('46%', 13)}{sk(44, 13)}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 18 }}>{sk('24%', 18)}{sk(90, 18)}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (bag.length === 0) {
    return (
      <div className="dkco dkco-in" style={page}>
        {head}
        {topBar}
        <div style={{ padding: (mob ? 56 : 90) + 'px 20px', textAlign: 'center' }}>
          <div style={{ fontSize: 15, color: CO.sub, marginBottom: 20 }}>{tx('checkout.emptyBag')}</div>
          <div role="button" className="dkco-cta" onClick={ctx.preview && ctx.onShop ? () => ctx.onShop() : undefined} style={{ ...button, display: 'inline-flex', height: 50, fontSize: 15.5 }}>{tx('cart.browse')}</div>
        </div>
      </div>
    );
  }

  // A bordered list of choices: the picked row turns blue and opens its details below.
  const radio = (on) => <span style={{ width: 20, height: 20, borderRadius: 99, flexShrink: 0, boxSizing: 'border-box', border: on ? '6px solid ' + CO.accent : '1.5px solid #c9c9c9', background: CO.bg }} />;
  const group = { border: '1px solid ' + CO.line, borderRadius: R, overflow: 'hidden' };
  const optRow = (on, first) => ({ display: 'flex', alignItems: 'center', gap: 14, padding: '16px', cursor: 'pointer', position: 'relative', background: on ? CO.accentSoft : CO.bg, boxShadow: on ? 'inset 0 0 0 1px ' + CO.accent : 'none', ...(first ? {} : { borderTop: '1px solid ' + CO.line }) });
  const optBody = { background: CO.soft, borderTop: '1px solid ' + CO.line, padding: '14px 18px', fontSize: 14, lineHeight: 1.55, color: '#333' };
  const logo = (src, alt) => <img src={src} alt={alt} style={{ height: 24, width: 'auto', display: 'block', boxSizing: 'border-box', border: '1px solid ' + CO.line, borderRadius: 5, padding: '3px 5px', background: CO.bg }} />;
  const set = (k) => (ev) => setForm((f) => ({ ...f, [k]: ev.target.value }));
  const stop = (ev) => ev.stopPropagation();

  const form_ = (
    <>
      <div style={h2}>{tx('checkout.contactHead')}</div>
      <input onClick={stop} value={form.name} onChange={set('name')} placeholder={say('checkout.fullName')} aria-label={say('checkout.fullName')} autoComplete="name" style={box} readOnly={!ctx.preview} />
      <input onClick={stop} type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} placeholder={say('checkout.phone') + ' (01XXXXXXXXX)'} aria-label={say('checkout.phone')} style={{ ...box, marginTop: 12 }} readOnly={!ctx.preview} />
      <input onClick={stop} type="email" autoComplete="email" value={form.email} onChange={set('email')} placeholder={say('checkout.email') + ' ' + tx('checkout.optional')} aria-label={say('checkout.email')} style={{ ...box, marginTop: 12 }} readOnly={!ctx.preview} />

      <div style={{ ...h2, marginTop: 34 }}>{tx('checkout.deliveryHead')}</div>
      <textarea
        onClick={stop} value={form.address} rows={2} autoComplete="street-address"
        onChange={set('address')} onBlur={(ev) => handleAddressBlur(ev.target.value)}
        placeholder={say('checkout.address') + ' — ' + tx('checkout.addressPlaceholder')} aria-label={say('checkout.address')}
        style={{ ...box, height: 'auto', minHeight: 76, padding: '14px 13px', resize: 'none', lineHeight: 1.45 }} readOnly={!ctx.preview}
      />
      {autoDetected && district && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: CO.ok, fontSize: 13, fontWeight: 500, marginTop: 8 }}>
          <Ico d={IC.check} size={13} sw={2.6} />{tx('checkout.autoDetected')}
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 12 }}>
        <select
          value={district} disabled={!ctx.preview} aria-label={say('checkout.district')}
          onChange={(ev) => { ev.stopPropagation(); setDistrict(ev.target.value); setThana(''); setAutoDetected(false); }}
          onClick={stop} style={{ ...pick, minWidth: 0, color: district ? CO.ink : CO.faint }}
        >
          <option value="">{tx('checkout.selectDistrict')}</option>
          {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select
          value={thana} disabled={!district || !ctx.preview} aria-label={say('checkout.thana')}
          onChange={(ev) => { ev.stopPropagation(); setThana(ev.target.value); }}
          onClick={stop} style={{ ...pick, minWidth: 0, color: thana ? CO.ink : CO.faint, ...(district ? {} : { backgroundColor: CO.soft, cursor: 'default' }) }}
        >
          <option value="">{tx('checkout.selectThana')}</option>
          {getThanas(district).map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <input onClick={stop} value={form.note} onChange={set('note')} placeholder={say('checkout.orderNote') + ' ' + tx('checkout.optional')} aria-label={say('checkout.orderNote')} style={{ ...box, marginTop: 12 }} readOnly={!ctx.preview} />

      <div style={{ ...h2, marginTop: 34 }}>{tx('checkout.shipHead')}</div>
      {district ? (
        <div style={group}>
          <div role="radio" aria-checked="true" style={{ ...optRow(true, true), cursor: 'default' }}>
            {radio(true)}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 500 }}>{deliveryName}</div>
              <div style={{ fontSize: 13, color: CO.sub, marginTop: 2 }}>{tx(insideDhaka ? 'checkout.days.in' : 'checkout.days.out')} · {[thana, district].filter(Boolean).join(', ')}</div>
            </div>
            <b style={{ fontWeight: 600, ...money }}>{freeByAmount || dlv === 0 ? tx('delivery.free') : fmtPr(dlv)}</b>
          </div>
        </div>
      ) : (
        <div style={{ background: CO.soft, borderRadius: R, padding: '17px 16px', color: CO.sub, fontSize: 14 }}>{tx('checkout.shipEmpty')}</div>
      )}

      <div style={{ ...h2, marginTop: 34, marginBottom: 6 }}>{tx('checkout.payment')}</div>
      <div style={{ display: 'flex', gap: 7, color: CO.sub, fontSize: 14, lineHeight: 1.5, marginBottom: 14 }}>
        <Ico d={IC.phone} size={13} style={{ marginTop: 4 }} />
        <Editable secId="__sys:checkout" k="note" value={cs.note} style={''} preview={ctx.preview} tag="span" />
      </div>
      <div style={group}>
        {hasCod && (
          <>
            <div role="radio" aria-checked={payGroup === 'cod'} onClick={ctx.preview ? (ev) => { ev.stopPropagation(); setPay('cod'); } : undefined} style={optRow(payGroup === 'cod', true)}>
              {radio(payGroup === 'cod')}
              <div style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 500 }}>{payLbl(tx, 'cod').n}</div>
              {logo('/payments/cash.svg', tx('checkout.cashAlt'))}
            </div>
            {payGroup === 'cod' && <div style={optBody}>{payLbl(tx, 'cod').d}</div>}
          </>
        )}
        {hasOnline && (
          <>
            <div role="radio" aria-checked={payGroup === 'online'} onClick={ctx.preview ? (ev) => { ev.stopPropagation(); selectOnline(); } : undefined} style={optRow(payGroup === 'online', !hasCod)}>
              {radio(payGroup === 'online')}
              <div style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 500 }}>{tx('checkout.payOnline')}</div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                {onlineMethods.includes('bkash') && logo('/payments/bkash.png', 'bKash')}
                {onlineMethods.includes('nagad') && logo('/payments/nagad.svg', 'Nagad')}
              </div>
            </div>
            {payGroup === 'online' && (
              <div style={optBody} onClick={stop}>
                {onlineMethods.length > 1 && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                    {onlineMethods.map((k) => (
                      <div key={k} role="radio" aria-checked={payK === k} onClick={ctx.preview ? () => setPay(k) : undefined} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 8, border: '1px solid ' + (payK === k ? CO.accent : CO.line), boxShadow: payK === k ? '0 0 0 1px ' + CO.accent : 'none', background: CO.bg, fontSize: 14, fontWeight: 500, cursor: 'pointer' }}>
                        <img src={'/payments/' + (k === 'bkash' ? 'bkash.png' : 'nagad.svg')} alt="" style={{ height: 15, width: 'auto' }} />
                        {payLbl(tx, k).n}
                      </div>
                    ))}
                  </div>
                )}
                {payLbl(tx, payK).d}
              </div>
            )}
          </>
        )}
      </div>

      {mob && (
        <>
          <div style={{ marginTop: 26 }}>{couponBlock}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 26 }}>
            <div style={{ position: 'relative', width: 58, height: 56, flexShrink: 0 }}>
              {bag.slice(0, 2).reverse().map((l, i, arr) => (
                <div key={l.pid + ':' + i} style={{ position: 'absolute', top: 0, left: arr.length > 1 && i === 0 ? 6 : 0, transform: arr.length > 1 && i === 0 ? 'rotate(6deg)' : 'none' }}>{thumb(l)}</div>
              ))}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 20, fontWeight: 600 }}>{tx('checkout.total')}</div>
              <div style={{ fontSize: 14, color: CO.sub }}>{tx(nItems === 1 ? 'cart.count1' : 'cart.countN', { n: nItems })}</div>
            </div>
            <div style={{ fontSize: 20, fontWeight: 600, whiteSpace: 'nowrap', ...money }}>{bdt}{fmtPr(total)}</div>
          </div>
        </>
      )}

      {err && <div role="alert" style={{ marginTop: 16, padding: '11px 13px', borderRadius: 8, background: '#fdf0ef', color: CO.err, fontSize: 13.5, lineHeight: 1.5 }}>{err}</div>}
      <div role="button" className="dkco-cta" onClick={submit} style={{ ...button, marginTop: 22, ...(busy ? { opacity: 0.7, pointerEvents: 'none' } : {}) }}>
        {busy ? spinner : <Ico d={IC.lock} size={16} sw={2.2} />}
        {busy ? tx('checkout.placing') : tx('checkout.place', { total: fmtPr(total) })}
      </div>
      {cs.trust !== false && (
        <div style={{ marginTop: 14, display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '8px 18px', color: CO.sub, fontSize: 12.5 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Ico d={IC.shield} size={13} />{tx('checkout.trust.ssl')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Ico d={IC.swap} size={13} />{tx('checkout.trust.exchange')}</span>
        </div>
      )}
      <div style={{ marginTop: 30, paddingTop: 16, borderTop: '1px solid ' + CO.line, textAlign: 'center', color: CO.faint, fontSize: 12 }}>Powered by <b style={{ color: CO.sub, fontWeight: 600 }}>Dakio</b></div>
    </>
  );

  if (mob) {
    return (
      <div className="dkco dkco-in" style={page}>
        {head}
        {topBar}
        <div style={{ background: CO.soft, borderBottom: '1px solid ' + CO.line }}>
          <div role="button" aria-expanded={summaryOpen} onClick={(e) => { e.stopPropagation(); setSummaryOpen((v) => !v); }} style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14.5, color: CO.accent }}>{tx('checkout.summaryCount', { n: nItems })}<Ico d={summaryOpen ? IC.up : IC.down} size={15} sw={2.2} /></span>
            <b style={{ fontSize: 17, fontWeight: 600, ...money }}>{fmtPr(total)}</b>
          </div>
          {summaryOpen && <div style={{ padding: '4px 20px 22px' }}>{summaryBlock(false)}</div>}
        </div>
        <div style={{ padding: '26px 20px 48px' }}>{form_}</div>
      </div>
    );
  }

  return (
    <div className="dkco dkco-in" style={page}>
      {head}
      {topBar}
      <div style={{ display: 'flex', alignItems: 'stretch', minHeight: 'calc(100vh - 70px)' }}>
        <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', padding: '38px 48px 64px' }}>
          <div style={{ width: '100%', maxWidth: 520 }}>{form_}</div>
        </div>
        <div style={{ flex: 1, background: CO.soft, borderLeft: '1px solid ' + CO.line }}>
          <div style={{ position: 'sticky', top: 0, maxWidth: 440, padding: '38px 48px 48px' }}>{summaryBlock(true)}</div>
        </div>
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
