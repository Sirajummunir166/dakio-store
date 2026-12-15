'use client';
import { useEffect, useRef, useState } from 'react';
import Editable from '../Editable';
import ImageSlot from '../ImageSlot';
import HeroResize from '../HeroResize';
import { heroHeight, heroHeightRange } from '../heroHeight';
import { cleanAr, fitOn, fitScope, heroFitCss, manualFromFit, ratioOf, sameAr, HERO_REF_W } from '../heroFit';
import { send } from '../bridge';
import { siteText } from '../siteText';
import { baseStyles, sx } from '../theme';
import { BadgeChip, Cta2Btn, TrustRow } from '../blocks';
import { autoOn, bareBanner, fitArOf, heroSlides, partShown, slideImgId, slidePropKey, slideSecs, stepSlide } from '../heroSlides';

// Hero — split (text + image), bleed (full-bleed image with scrim) or min (centered) variants.
// Any part (badge, small line, headline, text, buttons, trust row) can be left
// out per slide (props.hide, heroSlides.js partShown).
// With more than one slide (props.slides, heroSlides.js) it is a slider: each
// slide is drawn by HeroSlide, stacked in one grid cell, one shown at a time.
export default function Hero({ sec, ctx }) {
  const slides = heroSlides(sec);
  if (slides.length < 2) return <HeroSlide sec={sec} ctx={ctx} />;
  return <HeroSlider sec={sec} ctx={ctx} slides={slides} />;
}

// One hero (or one slide of a slider). `slide` is absent for a hero with one
// slide, which then draws exactly as before slides existed (heroLegacy.test.js).
function HeroSlide({ sec: sec0, ctx, slide }) {
  const { F, C, mob, padX, preview, assets } = ctx;
  const sec = slide ? { ...sec0, props: slide.props } : sec0;
  const p = sec.props;
  // Slide 1 is the section itself: it alone stores the photo's ratio and
  // reports the banner's size; the shown slide alone carries the drag handle.
  const first = !slide || slide.i === 0;
  const active = !slide || slide.active;
  const K = (k) => (slide ? slidePropKey(slide.i, k) : k);
  // Each part of the banner (headline, small line, button…) can be left out
  // on this slide (props.hide, heroSlides.js), in the builder too.
  const on = (part) => partShown(p, sec.v, part);
  // On the live site a button with no words is not drawn (owner, 2026-12-15:
  // an emptied button showed as a blank white box); in the builder it stays,
  // so there is something to type into.
  const filled = (v) => !!String(v ?? '').trim();
  const ctaOn = on('cta') && (!preview || filled(p.cta));
  const cta2Shown = on('cta2') && !!p.cta2On;
  const anyBtn = ctaOn || (cta2Shown && (!preview || filled(p.cta2)));
  // Split and minimal: the button row stays (as before) unless both buttons are left out.
  const rowOn = on('cta') || cta2Shown;
  // Full-bleed: anything above the buttons, which then sit a little lower.
  const above = (!!p.badgeOn && on('badge')) || on('eyebrow') || on('head');
  const bare = bareBanner(p, sec.v);
  const bareLink = bare && preview && p.to ? (ev) => { ev.stopPropagation(); ctx.onLink && ctx.onLink(p.to); } : undefined;
  const base = baseStyles(sec, ctx);
  const { c, headFont, accCol, btn: baseBtn, padCenter, hz, sh, denM } = base;

  const split = sec.v === 'split';
  const bleed = sec.v === 'bleed';
  const min = sec.v === 'min';
  const imgId = slide ? slide.imgId : slideImgId(sec.id, p.k);

  // Full-bleed height: saved per device (h / hm, heroHeight.js); while the
  // builder's handle is dragged, `draft` is drawn instead. A draft ends when
  // the saved value changes (the doc came back with the edit, or the view
  // switched device) — React's "adjust state on prop change" pattern.
  const savedH = heroHeight(p, mob);
  const src = assets && assets[imgId];

  // "Match image shape" (heroFit.js): off unless props.fit is true. When on,
  // the banner follows the photo's stored ratio (props.ar, written by the
  // builder when the photo is uploaded or chosen, when the switch is turned
  // on, and before publishing). Without one it measures the photo once it
  // loads (natAr) and draws the default height until then.
  const [natAr, setNatAr] = useState(null);
  const [natSrc, setNatSrc] = useState(src);
  if (natSrc !== src) { setNatSrc(src); setNatAr(null); }
  const storedAr = cleanAr(p.ar);
  // A slider with "Fit height to photo" takes its tallest photo's shape on every slide.
  const ar = slide && slide.fitAr != null ? slide.fitAr : (storedAr ?? natAr);
  // In a fitted slider a slide with no photo yet still takes the slider's shape.
  const fitting = bleed && fitOn(p) && ar != null && (!!src || !!(slide && slide.fitAr != null));

  const [draft, setDraft] = useState(null);
  const sig = fitting ? 'fit:' + ar : 'h:' + savedH;
  const [prevSig, setPrevSig] = useState(sig);
  if (prevSig !== sig) { setPrevSig(sig); setDraft(null); }
  const bleedH = draft ?? savedH;
  // While the handle is dragged in fit mode, the photo area takes `draft`
  // (same tree, so the drag keeps its pointer); letting go turns fit off.
  const fitDraw = fitting;

  // Builder only, and only while fit is on: should the stored ratio be
  // missing or not match the photo (an undo brought an old one back), store
  // the measured one (no undo step of its own). With fit off nothing is
  // written: opening the builder never changes a site. The canvas also
  // reports the drawn size for the Inspector's read-out.
  const edit = bleed && !ctx.isPublic && !preview && active;
  const fitAsked = fitOn(p);
  // Each slide stores its own photo's shape (props.ar, or the slide's ar),
  // a little apart so two slides' writes never start from the same doc.
  const arKey = slide ? slidePropKey(slide.i, 'ar') : 'ar';
  const slideAt = slide ? slide.i : 0;
  useEffect(() => {
    if (!bleed || !fitAsked || ctx.isPublic || !src || natAr == null) return undefined;
    if (sameAr(p.ar, natAr)) return undefined;
    const t = setTimeout(() => send('prop', { id: sec.id, key: arKey, val: natAr }), slideAt * 160);
    return () => clearTimeout(t);
  }, [bleed, fitAsked, ctx.isPublic, src, natAr, p.ar, sec.id, slideAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const mediaRef = useRef(null);
  const [boxH, setBoxH] = useState(null);
  useEffect(() => {
    const el = mediaRef.current;
    if (!edit || !el || typeof ResizeObserver === 'undefined') return undefined;
    let last = '';
    const read = () => {
      const w = Math.round(el.clientWidth);
      const h = Math.round(el.clientHeight);
      setBoxH(h);
      const k = w + 'x' + h + (mob ? 'm' : 'd');
      if (k !== last) { last = k; send('heroBox', { id: sec.id, w, h, mob: !!mob }); }
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [edit, mob, sec.id, fitDraw]);

  const pad = 'padding:' + Math.round((mob ? 46 : 84) * denM) + 'px max(' + padX + 'px, calc((100% - 1120px)/2));';
  const heroGrid = 'display:grid; grid-template-columns:' + (mob ? '1fr' : '1.05fr 1fr') + '; gap:' + (mob ? 30 : 60) + 'px; align-items:center;';
  const eyebrow = 'font-family:' + F.b + '; font-size:11.5px; font-weight:800; letter-spacing:2px; text-transform:uppercase; color:' + accCol + ';';
  const heroHead = headFont + 'font-size:' + hz(mob ? 38 : 58) + 'px; line-height:1.04; margin-top:14px; min-width:0; overflow-wrap:break-word;';
  const heroSub = 'font-family:' + F.b + '; font-size:' + (mob ? 14.5 : 16.5) + 'px; line-height:1.6; color:' + c.sub + '; margin-top:16px; max-width:460px; white-space:pre-wrap;';
  const heroImgWrap = 'aspect-ratio:' + (mob ? '4/3' : '4/5') + '; border-radius:' + C.r + 'px; overflow:hidden; position:relative; background:' + c.card + ';' + sh;
  const bleedWrap = 'position:relative; height:' + bleedH + 'px; overflow:hidden;';
  // The words line up with the page's width (1120px, like the header), not the
  // screen's edge (owner, 2026-12-15): padX on a narrow screen, more on a wide one.
  const sideX = 'max(' + padX + 'px, calc((100% - 1120px)/2))';
  const bleedText = 'position:absolute; left:' + sideX + '; right:' + sideX + '; bottom:' + (mob ? 36 : 56) + 'px; z-index:2; max-width:640px;';
  const bleedEyebrow = 'font-family:' + F.b + '; font-size:11.5px; font-weight:800; letter-spacing:2px; text-transform:uppercase; color:rgba(255,255,255,0.8);';
  const bleedHead = headFont + 'font-size:' + hz(mob ? 36 : 58) + 'px; line-height:1.04; margin-top:12px; color:#FFFFFF;';
  const btn = bleed
    ? 'display:inline-flex; align-items:center; padding:' + (mob ? '12px 22px' : '14px 28px') + '; border-radius:' + C.btn + '; background:rgba(255,255,255,0.96); color:#17180F; font-family:' + F.b + '; font-weight:600; font-size:' + (mob ? 13.5 : 14.5) + 'px; cursor:pointer;'
    : baseBtn;
  const cta2Bleed = 'display:inline-flex; align-items:center; padding:' + (mob ? '11px 20px' : '13px 26px') + '; border-radius:' + C.btn + '; border:1.5px solid rgba(255,255,255,0.65); color:#FFFFFF; font-family:' + F.b + '; font-weight:600; font-size:' + (mob ? 13 : 14) + 'px; cursor:pointer;';
  // Fit mode's text: white on the photo, always. On a short banner the CSS
  // variables (heroFit.js heroFitCss) draw it smaller, sized to the banner.
  const fitHeadPx = hz(mob ? 36 : 58);
  const fitEyebrow = 'font-family:' + F.b + '; font-size:var(--hf-es, 11.5px); font-weight:800; letter-spacing:var(--hf-el, 2px); text-transform:uppercase; color:rgba(255,255,255,0.8);';
  const fitHead = headFont + 'font-size:var(--hf-hs, ' + fitHeadPx + 'px); line-height:var(--hf-lh, 1.04); margin-top:var(--hf-hm, 12px); color:#FFFFFF; overflow-wrap:break-word;';
  const fitBtn = 'display:inline-flex; align-items:center; padding:var(--hf-bp, ' + (mob ? '12px 22px' : '14px 28px') + '); border-radius:' + C.btn + '; background:rgba(255,255,255,0.96); color:#17180F; font-family:' + F.b + '; font-weight:600; font-size:var(--hf-bs, ' + (mob ? 13.5 : 14.5) + 'px); cursor:pointer;';
  const fitCta2 = 'display:inline-flex; align-items:center; padding:var(--hf-cp, ' + (mob ? '11px 20px' : '13px 26px') + '); border-radius:' + C.btn + '; border:1.5px solid rgba(255,255,255,0.65); color:#FFFFFF; font-family:' + F.b + '; font-weight:600; font-size:var(--hf-bs, ' + (mob ? 13 : 14) + 'px); cursor:pointer;';
  const minHead = headFont + 'font-size:' + hz(mob ? 40 : 68) + 'px; line-height:1.03; margin-top:14px; overflow-wrap:break-word;';
  const minSub = 'font-family:' + F.b + '; font-size:' + (mob ? 14.5 : 17) + 'px; line-height:1.6; color:' + c.sub + '; margin-top:18px; max-width:520px; margin-left:auto; margin-right:auto; white-space:pre-wrap;';

  const ctaRow = (mt, center) => ({ marginTop: mt, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', ...(center ? { justifyContent: 'center' } : {}) });

  return (
    <>
      {split && (
        <div style={sx(pad)}>
          <div style={sx(heroGrid)}>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0 }}>
              {on('badge') && <BadgeChip sec={sec} ctx={ctx} base={base} />}
              {on('eyebrow') && <Editable secId={sec.id} k={K('eyebrow')} value={p.eyebrow} style={eyebrow} preview={preview} />}
              {on('head') && <Editable secId={sec.id} k={K('head')} ph="Write a headline" value={p.head} style={heroHead} preview={preview} />}
              {on('sub') && <Editable secId={sec.id} k={K('sub')} value={p.sub} style={heroSub} multiline preview={preview} />}
              {rowOn && <div style={ctaRow(26)}>
                {ctaOn && (
                  <div style={sx(btn)} onClick={preview ? (ev) => { ev.stopPropagation(); ctx.onLink && ctx.onLink(p.to); } : undefined}>
                    <Editable secId={sec.id} k={K('cta')} ph="Button text" value={p.cta} style={''} preview={preview} tag="span" />
                  </div>
                )}
                {on('cta2') && <Cta2Btn sec={sec} ctx={ctx} base={base} />}
              </div>}
              {on('trust') && <TrustRow sec={sec} ctx={ctx} base={base} />}
            </div>
            <div style={sx(heroImgWrap)}>
              <ImageSlot slotId={imgId} assets={assets} fit="cover" placeholder="Hero image — your best product shot" preview={preview} priority={first} sizes={mob ? '100vw' : '50vw'} aspect={mob ? '4/3' : '4/5'} hint={'Portrait, ~1200×1500px (4:5 desktop, 4:3 mobile). Center the subject with margin on all sides.'} />
            </div>
          </div>
        </div>
      )}
      {bleed && fitDraw && (() => {
        // Match image shape (heroFit.js). The section is a size container;
        // the grid's row 1 is the photo area: the sizer gives it the photo's
        // exact shape (capped at the device max) and the text sits on it,
        // drawn smaller when the banner is short (chosen by the drawn width
        // alone, so the builder and the live site agree).
        const range = heroHeightRange(mob);
        const scope = fitScope(slide && slide.k ? sec.id + '-' + slide.k : sec.id);
        const css = draft != null ? '' : heroFitCss(scope, ar, mob, { padX, headPx: fitHeadPx });
        return (
          <div className={'hf ' + scope} data-hero-fit="" onClick={bareLink} style={{ containerType: 'inline-size', position: 'relative', ...(bareLink ? { cursor: 'pointer' } : {}), ...(slide ? { height: '100%' } : {}) }}>
            {css ? <style>{css}</style> : null}
            {/* In a slider every slide fills the slider's height (its tallest
                photo); a shorter photo shows whole with a soft blurred fill. */}
            <div className="hf-g" style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', background: c.bg, ...(slide ? { height: '100%' } : {}) }}>
              <div ref={mediaRef} className="hf-m" style={{ gridArea: '1 / 1', position: 'relative', overflow: 'hidden', minWidth: 0 }}>
                <div style={{ position: 'absolute', inset: 0 }}>
                  <ImageSlot slotId={imgId} assets={assets} fit="contain" backdrop onNat={(w, h) => setNatAr(ratioOf(w, h))} placeholder="Full-bleed hero image" preview={preview} priority={first} hint={'The banner is as tall as your photo, so the whole photo shows. Any size works.'} />
                </div>
                {!bare && <div className="hf-scrim" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(12,13,9,0.72), rgba(12,13,9,0.08) 60%)', pointerEvents: 'none' }} />}
                {edit && <HeroResize secId={sec.id} imgId={imgId} mob={mob} saved={boxH ?? savedH} draft={draft} setDraft={setDraft} sel={!!ctx.isSel} fitting other={{ key: heroHeightRange(!mob).key, val: manualFromFit(ar, mob ? HERO_REF_W.desk : HERO_REF_W.mob, !mob) }} />}
              </div>
              <div className="hf-s" aria-hidden="true" style={{ gridArea: '1 / 1', alignSelf: 'start', width: '100%', ...(draft != null ? { height: draft + 'px' } : { aspectRatio: String(ar), maxHeight: range.max + 'px' }), visibility: 'hidden', pointerEvents: 'none' }} />
              {!bare && <div className="hf-t" style={{ gridArea: '1 / 1', alignSelf: 'end', position: 'relative', zIndex: 2, padding: '24px ' + sideX + ' ' + (mob ? 36 : 56) + 'px', boxSizing: 'border-box', minWidth: 0, pointerEvents: 'none' }}>
                <div style={{ maxWidth: 640, pointerEvents: 'auto' }}>
                  {on('badge') && <div className="hf-x"><BadgeChip sec={sec} ctx={ctx} base={base} /></div>}
                  {on('eyebrow') && <Editable secId={sec.id} k={K('eyebrow')} value={p.eyebrow} style={fitEyebrow} preview={preview} />}
                  {on('head') && <Editable secId={sec.id} k={K('head')} ph="Write a headline" value={p.head} style={fitHead} preview={preview} />}
                  {anyBtn && (
                    <div style={ctaRow(above ? 'var(--hf-rm, 20px)' : 0)}>
                      {ctaOn && (
                        <div style={sx(fitBtn)} onClick={preview ? (ev) => { ev.stopPropagation(); ctx.onLink && ctx.onLink(p.to); } : undefined}>
                          <Editable secId={sec.id} k={K('cta')} ph="Button text" value={p.cta} style={''} preview={preview} tag="span" />
                        </div>
                      )}
                      {on('cta2') && <Cta2Btn sec={sec} ctx={ctx} base={base} style={fitCta2} />}
                    </div>
                  )}
                  {on('trust') && <div className="hf-x"><TrustRow sec={sec} ctx={ctx} base={{ ...base, c: { ...c, sub: 'rgba(255,255,255,0.85)' }, accCol: 'rgba(255,255,255,0.9)' }} /></div>}
                </div>
              </div>}
            </div>
          </div>
        );
      })()}
      {bleed && !fitDraw && (
        <div ref={mediaRef} style={sx(bleedWrap + (bareLink ? 'cursor:pointer;' : ''))} onClick={bareLink}>
          <div style={{ position: 'absolute', inset: 0 }}>
            <ImageSlot slotId={imgId} assets={assets} fit="cover" onNat={(w, h) => setNatAr(ratioOf(w, h))} placeholder="Full-bleed hero image" preview={preview} priority={first} hint={fitAsked ? 'The banner is as tall as your photo, so the whole photo shows. Any size works.' : 'Wide landscape, at least 1800px wide, ~' + bleedH + 'px tall. Center the subject — very wide screens crop the sides.'} />
          </div>
          {!bare && <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(12,13,9,0.72), rgba(12,13,9,0.08) 60%)', pointerEvents: 'none' }} />}
          {!bare && (
            <div style={sx(bleedText)}>
              {on('badge') && <BadgeChip sec={sec} ctx={ctx} base={base} />}
              {on('eyebrow') && <Editable secId={sec.id} k={K('eyebrow')} value={p.eyebrow} style={bleedEyebrow} preview={preview} />}
              {on('head') && <Editable secId={sec.id} k={K('head')} ph="Write a headline" value={p.head} style={bleedHead} preview={preview} />}
              {anyBtn && (
                <div style={ctaRow(above ? 20 : 0)}>
                  {ctaOn && (
                    <div style={sx(btn)} onClick={preview ? (ev) => { ev.stopPropagation(); ctx.onLink && ctx.onLink(p.to); } : undefined}>
                      <Editable secId={sec.id} k={K('cta')} ph="Button text" value={p.cta} style={''} preview={preview} tag="span" />
                    </div>
                  )}
                  {on('cta2') && <Cta2Btn sec={sec} ctx={ctx} base={base} style={cta2Bleed} />}
                </div>
              )}
              {on('trust') && <TrustRow sec={sec} ctx={ctx} base={{ ...base, c: { ...c, sub: 'rgba(255,255,255,0.85)' }, accCol: 'rgba(255,255,255,0.9)' }} />}
            </div>
          )}
          {!preview && active && <HeroResize secId={sec.id} imgId={imgId} mob={mob} saved={savedH} draft={draft} setDraft={setDraft} sel={!!ctx.isSel} fitting={fitting} other={fitting ? { key: heroHeightRange(!mob).key, val: manualFromFit(ar, mob ? HERO_REF_W.desk : HERO_REF_W.mob, !mob) } : null} />}
        </div>
      )}
      {min && (
        <div style={sx(padCenter)}>
          {p.badgeOn && on('badge') && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <BadgeChip sec={sec} ctx={ctx} base={base} />
            </div>
          )}
          {on('eyebrow') && <Editable secId={sec.id} k={K('eyebrow')} value={p.eyebrow} style={eyebrow} preview={preview} />}
          {on('head') && <Editable secId={sec.id} k={K('head')} ph="Write a headline" value={p.head} style={minHead} preview={preview} />}
          {on('sub') && <Editable secId={sec.id} k={K('sub')} value={p.sub} style={minSub} multiline preview={preview} />}
          {rowOn && <div style={ctaRow(28, true)}>
            {ctaOn && (
              <div style={sx(btn)} onClick={preview ? (ev) => { ev.stopPropagation(); ctx.onLink && ctx.onLink(p.to); } : undefined}>
                <Editable secId={sec.id} k={K('cta')} ph="Button text" value={p.cta} style={''} preview={preview} tag="span" />
              </div>
            )}
            {on('cta2') && <Cta2Btn sec={sec} ctx={ctx} base={base} />}
          </div>}
          {p.trustOn && on('trust') && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <TrustRow sec={sec} ctx={ctx} base={base} />
            </div>
          )}
        </div>
      )}
    </>
  );
}

// The slider: every slide in one grid cell (so the hero is as tall as its
// tallest slide and nothing jumps), the shown one on top, the others faded out
// and inert. On the live site and in Preview it moves on by itself every
// props.secs seconds (heroSlides.js) unless props.auto is false, and waits
// while the pointer or the keyboard is on it; a swipe moves it on a phone.
// In the builder it never moves by itself: it shows the slide picked in the
// Inspector (ctx.slideAt), and its dots and arrows pick one there too.
function HeroSlider({ sec, ctx, slides }) {
  const { mob, preview } = ctx;
  const p = sec.props;
  const n = slides.length;
  const bleed = sec.v === 'bleed';
  const want = ctx.slideAt && Number.isInteger(ctx.slideAt[sec.id]) ? ctx.slideAt[sec.id] : null;
  const [cur, setCur] = useState(want != null ? want : 0);
  const [prevWant, setPrevWant] = useState(want);
  if (prevWant !== want) { setPrevWant(want); if (want != null) setCur(want); }
  const at = Math.min(Math.max(cur, 0), n - 1);
  const [hold, setHold] = useState(false);
  const [still, setStill] = useState(false);
  const auto = !!preview && autoOn(p);
  const secs = slideSecs(p);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setStill(mq.matches);
    on();
    mq.addEventListener && mq.addEventListener('change', on);
    return () => { mq.removeEventListener && mq.removeEventListener('change', on); };
  }, []);

  // One timer per shown slide, so a slide picked by hand gets its full time.
  useEffect(() => {
    if (!auto || hold || n < 2) return undefined;
    const id = setTimeout(() => setCur((c) => stepSlide(Math.min(Math.max(c, 0), n - 1), 1, n)), secs * 1000);
    return () => clearTimeout(id);
  }, [auto, hold, n, secs, at]);

  const go = (i, ev) => {
    if (ev) ev.stopPropagation();
    const j = stepSlide(i, 0, n);
    setCur(j);
    if (!preview) send('heroSlide', { id: sec.id, i: j });
  };

  const downX = useRef(null);
  const onDown = preview ? (ev) => { downX.current = ev.clientX; } : undefined;
  const onUp = preview ? (ev) => {
    const x0 = downX.current;
    downX.current = null;
    if (x0 == null) return;
    const dx = ev.clientX - x0;
    if (Math.abs(dx) > 50) go(at + (dx < 0 ? 1 : -1));
  } : undefined;

  const { c } = baseStyles(sec, ctx);
  const tx = siteText(ctx.theme?.lang);
  const fitAr = bleed && p.fit === true ? fitArOf(slides, ctx.assets) : null;
  const dotOn = bleed ? '#FFFFFF' : c.fg;
  const dotOff = bleed ? 'rgba(255,255,255,0.5)' : 'color-mix(in srgb, ' + c.fg + ' 28%, transparent)';
  const arrow = (side) => (
    <button
      type="button"
      aria-label={tx(side < 0 ? 'hero.prev' : 'hero.next')}
      onClick={(ev) => go(at + side, ev)}
      style={{ position: 'absolute', top: '50%', [side < 0 ? 'left' : 'right']: 18, transform: 'translateY(-50%)', zIndex: 4, width: 42, height: 42, borderRadius: 99, border: 'none', background: 'rgba(255,255,255,0.86)', color: '#17180F', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 2px 10px rgba(0,0,0,0.18)', padding: 0 }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d={side < 0 ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} />
      </svg>
    </button>
  );

  return (
    <div
      data-hero-slider={n}
      role="region"
      aria-roledescription="carousel"
      aria-label={tx('hero.banner')}
      onMouseEnter={auto ? () => setHold(true) : undefined}
      onMouseLeave={auto ? () => setHold(false) : undefined}
      onFocus={auto ? () => setHold(true) : undefined}
      onBlur={auto ? () => setHold(false) : undefined}
      onPointerDown={onDown}
      onPointerUp={onUp}
      style={{ position: 'relative', touchAction: 'pan-y' }}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)' }}>
        {slides.map((s) => {
          const on = s.i === at;
          return (
            <div
              key={s.k || 'first'}
              role="group"
              aria-roledescription="slide"
              aria-label={(s.i + 1) + ' / ' + n}
              aria-hidden={on ? undefined : true}
              inert={on ? undefined : true}
              data-hero-slide={s.i}
              style={{ gridArea: '1 / 1', minWidth: 0, position: 'relative', zIndex: on ? 1 : 0, opacity: on ? 1 : 0, pointerEvents: on ? 'auto' : 'none', transition: still ? 'none' : 'opacity 0.7s ease' }}
            >
              <HeroSlide sec={sec} ctx={ctx} slide={{ ...s, active: on, fitAr }} />
            </div>
          );
        })}
      </div>
      {bleed && !mob && arrow(-1)}
      {bleed && !mob && arrow(1)}
      {/* Full-bleed: bottom right, clear of the words (bottom left) and of
          the builder's height handle (bottom centre). Other layouts: centred
          in the section's bottom padding. */}
      <div style={{ position: 'absolute', ...(bleed ? { right: mob ? 16 : 24, bottom: mob ? 14 : 22 } : { left: 0, right: 0, bottom: mob ? 12 : 18, justifyContent: 'center' }), zIndex: 4, display: 'flex', gap: 7, pointerEvents: 'none' }}>
        {slides.map((s) => (
          <button
            key={s.k || 'first'}
            type="button"
            aria-label={tx('hero.slide', { n: s.i + 1 })}
            aria-current={s.i === at ? 'true' : undefined}
            onClick={(ev) => go(s.i, ev)}
            style={{ pointerEvents: 'auto', width: s.i === at ? 22 : 8, height: 8, borderRadius: 99, border: 'none', padding: 0, background: s.i === at ? dotOn : dotOff, boxShadow: bleed ? '0 1px 4px rgba(0,0,0,0.3)' : 'none', cursor: 'pointer', transition: still ? 'none' : 'width 0.25s ease, background 0.25s ease' }}
          />
        ))}
      </div>
    </div>
  );
}
