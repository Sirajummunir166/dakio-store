'use client';
import { useEffect, useRef, useState } from 'react';
import Editable from '../Editable';
import ImageSlot from '../ImageSlot';
import HeroResize from '../HeroResize';
import { heroHeight, heroHeightRange } from '../heroHeight';
import { cleanAr, fitOn, fitScope, heroFitCss, manualFromFit, ratioOf, sameAr, HERO_REF_W } from '../heroFit';
import { send } from '../bridge';
import { baseStyles, sx } from '../theme';
import { BadgeChip, Cta2Btn, TrustRow } from '../blocks';

// Hero — split (text + image), bleed (full-bleed image with scrim) or min (centered) variants.
export default function Hero({ sec, ctx }) {
  const { F, C, mob, padX, preview, assets } = ctx;
  const p = sec.props;
  const base = baseStyles(sec, ctx);
  const { c, headFont, accCol, btn: baseBtn, padCenter, hz, sh, denM } = base;

  const split = sec.v === 'split';
  const bleed = sec.v === 'bleed';
  const min = sec.v === 'min';
  const imgId = 'st-hero-' + sec.id;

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
  const ar = storedAr ?? natAr;
  const fitting = bleed && fitOn(p) && !!src && ar != null;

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
  const edit = bleed && !ctx.isPublic && !preview;
  const fitAsked = fitOn(p);
  useEffect(() => {
    if (!bleed || !fitAsked || ctx.isPublic || !src || natAr == null) return;
    if (!sameAr(p.ar, natAr)) send('prop', { id: sec.id, key: 'ar', val: natAr });
  }, [bleed, fitAsked, ctx.isPublic, src, natAr, p.ar, sec.id]);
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
  const bleedText = 'position:absolute; left:' + padX + 'px; right:' + padX + 'px; bottom:' + (mob ? 36 : 56) + 'px; z-index:2; max-width:640px;';
  const bleedEyebrow = 'font-family:' + F.b + '; font-size:11.5px; font-weight:800; letter-spacing:2px; text-transform:uppercase; color:rgba(255,255,255,0.8);';
  const bleedHead = headFont + 'font-size:' + hz(mob ? 36 : 58) + 'px; line-height:1.04; margin-top:12px; color:#FFFFFF;';
  const btn = bleed
    ? 'display:inline-flex; align-items:center; padding:' + (mob ? '12px 22px' : '14px 28px') + '; border-radius:' + C.btn + '; background:rgba(255,255,255,0.96); color:#17180F; font-family:' + F.b + '; font-weight:600; font-size:' + (mob ? 13.5 : 14.5) + 'px; cursor:pointer;'
    : baseBtn;
  const cta2Bleed = 'display:inline-flex; align-items:center; padding:' + (mob ? '11px 20px' : '13px 26px') + '; border-radius:' + C.btn + '; border:1.5px solid rgba(255,255,255,0.65); color:#FFFFFF; font-family:' + F.b + '; font-weight:600; font-size:' + (mob ? 13 : 14) + 'px; cursor:pointer;';
  // Fit mode's text: white on the photo by default; the CSS variables switch
  // it to the section's own colours when it moves below the photo (heroFit.js).
  const fitEyebrow = 'font-family:' + F.b + '; font-size:11.5px; font-weight:800; letter-spacing:2px; text-transform:uppercase; color:var(--hf-eb, rgba(255,255,255,0.8));';
  const fitHead = headFont + 'font-size:' + hz(mob ? 36 : 58) + 'px; line-height:1.04; margin-top:12px; color:var(--hf-fg, #FFFFFF); overflow-wrap:break-word;';
  const fitBtn = 'display:inline-flex; align-items:center; padding:' + (mob ? '12px 22px' : '14px 28px') + '; border-radius:' + C.btn + '; background:var(--hf-btn-bg, rgba(255,255,255,0.96)); color:var(--hf-btn-fg, #17180F); font-family:' + F.b + '; font-weight:600; font-size:' + (mob ? 13.5 : 14.5) + 'px; cursor:pointer;';
  const fitCta2 = 'display:inline-flex; align-items:center; padding:' + (mob ? '11px 20px' : '13px 26px') + '; border-radius:' + C.btn + '; border:1.5px solid var(--hf-c2, rgba(255,255,255,0.65)); color:var(--hf-c2fg, #FFFFFF); font-family:' + F.b + '; font-weight:600; font-size:' + (mob ? 13 : 14) + 'px; cursor:pointer;';
  const minHead = headFont + 'font-size:' + hz(mob ? 40 : 68) + 'px; line-height:1.03; margin-top:14px; overflow-wrap:break-word;';
  const minSub = 'font-family:' + F.b + '; font-size:' + (mob ? 14.5 : 17) + 'px; line-height:1.6; color:' + c.sub + '; margin-top:18px; max-width:520px; margin-left:auto; margin-right:auto; white-space:pre-wrap;';

  const ctaRow = (mt, center) => ({ marginTop: mt, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', ...(center ? { justifyContent: 'center' } : {}) });

  return (
    <>
      {split && (
        <div style={sx(pad)}>
          <div style={sx(heroGrid)}>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0 }}>
              <BadgeChip sec={sec} ctx={ctx} base={base} />
              <Editable secId={sec.id} k="eyebrow" value={p.eyebrow} style={eyebrow} preview={preview} />
              <Editable secId={sec.id} k="head" value={p.head} style={heroHead} preview={preview} />
              <Editable secId={sec.id} k="sub" value={p.sub} style={heroSub} multiline preview={preview} />
              <div style={ctaRow(26)}>
                <div style={sx(btn)} onClick={preview ? (ev) => { ev.stopPropagation(); ctx.onLink && ctx.onLink(p.to); } : undefined}>
                  <Editable secId={sec.id} k="cta" value={p.cta} style={''} preview={preview} tag="span" />
                </div>
                <Cta2Btn sec={sec} ctx={ctx} base={base} />
              </div>
              <TrustRow sec={sec} ctx={ctx} base={base} />
            </div>
            <div style={sx(heroImgWrap)}>
              <ImageSlot slotId={imgId} assets={assets} fit="cover" placeholder="Hero image — your best product shot" preview={preview} priority sizes={mob ? '100vw' : '50vw'} aspect={mob ? '4/3' : '4/5'} hint={'Portrait, ~1200×1500px (4:5 desktop, 4:3 mobile). Center the subject with margin on all sides.'} />
            </div>
          </div>
        </div>
      )}
      {bleed && fitDraw && (() => {
        // Match image shape (heroFit.js). The section is a size container;
        // the grid's row 1 is the photo area: the sizer gives it the photo's
        // exact shape (capped at the device max), the text sits on it, or
        // under it (row 2) when the banner would be too short — chosen by the
        // drawn width alone, so the builder and the live site agree.
        const range = heroHeightRange(mob);
        const scope = fitScope(sec.id);
        const css = draft != null ? '' : heroFitCss(scope, ar, mob, { fg: c.fg, sub: c.sub, eyebrow: accCol, acc: accCol, btnBg: base.B.bg, btnFg: base.B.fg }, padX);
        return (
          <div className={'hf ' + scope} data-hero-fit="" style={{ containerType: 'inline-size', position: 'relative' }}>
            {css ? <style>{css}</style> : null}
            <div className="hf-g" style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', background: c.bg }}>
              <div ref={mediaRef} className="hf-m" style={{ gridArea: '1 / 1', position: 'relative', overflow: 'hidden', minWidth: 0 }}>
                <div style={{ position: 'absolute', inset: 0 }}>
                  <ImageSlot slotId={imgId} assets={assets} fit="contain" backdrop onNat={(w, h) => setNatAr(ratioOf(w, h))} placeholder="Full-bleed hero image" preview={preview} priority hint={'The banner takes your photo\'s shape, so the whole photo shows. Any size works.'} />
                </div>
                <div className="hf-scrim" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(12,13,9,0.72), rgba(12,13,9,0.08) 60%)', pointerEvents: 'none' }} />
                {edit && <HeroResize secId={sec.id} imgId={imgId} mob={mob} saved={boxH ?? savedH} draft={draft} setDraft={setDraft} sel={!!ctx.isSel} fitting other={{ key: heroHeightRange(!mob).key, val: manualFromFit(ar, mob ? HERO_REF_W.desk : HERO_REF_W.mob, !mob) }} />}
              </div>
              <div className="hf-s" aria-hidden="true" style={{ gridArea: '1 / 1', alignSelf: 'start', width: '100%', ...(draft != null ? { height: draft + 'px' } : { aspectRatio: String(ar), maxHeight: range.max + 'px' }), visibility: 'hidden', pointerEvents: 'none' }} />
              <div className="hf-t" style={{ gridArea: '1 / 1', alignSelf: 'end', position: 'relative', zIndex: 2, padding: '24px ' + padX + 'px ' + (mob ? 36 : 56) + 'px', boxSizing: 'border-box', minWidth: 0, pointerEvents: 'none' }}>
                <div style={{ maxWidth: 640, pointerEvents: 'auto' }}>
                  <BadgeChip sec={sec} ctx={ctx} base={base} />
                  <Editable secId={sec.id} k="eyebrow" value={p.eyebrow} style={fitEyebrow} preview={preview} />
                  <Editable secId={sec.id} k="head" value={p.head} style={fitHead} preview={preview} />
                  <div style={ctaRow(20)}>
                    <div style={sx(fitBtn)} onClick={preview ? (ev) => { ev.stopPropagation(); ctx.onLink && ctx.onLink(p.to); } : undefined}>
                      <Editable secId={sec.id} k="cta" value={p.cta} style={''} preview={preview} tag="span" />
                    </div>
                    <Cta2Btn sec={sec} ctx={ctx} base={base} style={fitCta2} />
                  </div>
                  <TrustRow sec={sec} ctx={ctx} base={{ ...base, c: { ...c, sub: 'var(--hf-sub, rgba(255,255,255,0.85))' }, accCol: 'var(--hf-acc, rgba(255,255,255,0.9))' }} />
                </div>
              </div>
            </div>
          </div>
        );
      })()}
      {bleed && !fitDraw && (
        <div ref={mediaRef} style={sx(bleedWrap)}>
          <div style={{ position: 'absolute', inset: 0 }}>
            <ImageSlot slotId={imgId} assets={assets} fit="cover" onNat={(w, h) => setNatAr(ratioOf(w, h))} placeholder="Full-bleed hero image" preview={preview} priority hint={fitAsked ? 'The banner takes your photo\'s shape, so the whole photo shows. Any size works.' : 'Wide landscape, at least 1800px wide, ~' + bleedH + 'px tall. Center the subject — very wide screens crop the sides.'} />
          </div>
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(12,13,9,0.72), rgba(12,13,9,0.08) 60%)', pointerEvents: 'none' }} />
          <div style={sx(bleedText)}>
            <BadgeChip sec={sec} ctx={ctx} base={base} />
            <Editable secId={sec.id} k="eyebrow" value={p.eyebrow} style={bleedEyebrow} preview={preview} />
            <Editable secId={sec.id} k="head" value={p.head} style={bleedHead} preview={preview} />
            <div style={ctaRow(20)}>
              <div style={sx(btn)} onClick={preview ? (ev) => { ev.stopPropagation(); ctx.onLink && ctx.onLink(p.to); } : undefined}>
                <Editable secId={sec.id} k="cta" value={p.cta} style={''} preview={preview} tag="span" />
              </div>
              <Cta2Btn sec={sec} ctx={ctx} base={base} style={cta2Bleed} />
            </div>
            <TrustRow sec={sec} ctx={ctx} base={{ ...base, c: { ...c, sub: 'rgba(255,255,255,0.85)' }, accCol: 'rgba(255,255,255,0.9)' }} />
          </div>
          {!preview && <HeroResize secId={sec.id} imgId={imgId} mob={mob} saved={savedH} draft={draft} setDraft={setDraft} sel={!!ctx.isSel} fitting={fitting} other={fitting ? { key: heroHeightRange(!mob).key, val: manualFromFit(ar, mob ? HERO_REF_W.desk : HERO_REF_W.mob, !mob) } : null} />}
        </div>
      )}
      {min && (
        <div style={sx(padCenter)}>
          {p.badgeOn && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <BadgeChip sec={sec} ctx={ctx} base={base} />
            </div>
          )}
          <Editable secId={sec.id} k="eyebrow" value={p.eyebrow} style={eyebrow} preview={preview} />
          <Editable secId={sec.id} k="head" value={p.head} style={minHead} preview={preview} />
          <Editable secId={sec.id} k="sub" value={p.sub} style={minSub} multiline preview={preview} />
          <div style={ctaRow(28, true)}>
            <div style={sx(btn)} onClick={preview ? (ev) => { ev.stopPropagation(); ctx.onLink && ctx.onLink(p.to); } : undefined}>
              <Editable secId={sec.id} k="cta" value={p.cta} style={''} preview={preview} tag="span" />
            </div>
            <Cta2Btn sec={sec} ctx={ctx} base={base} />
          </div>
          {p.trustOn && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <TrustRow sec={sec} ctx={ctx} base={base} />
            </div>
          )}
        </div>
      )}
    </>
  );
}
