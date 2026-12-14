'use client';
import { baseStyles, sx } from '../theme';
import Editable from '../Editable';
import ImageSlot from '../ImageSlot';
import { siteText } from '../siteText';
import { footerSocials, SOCIAL_ICONS } from '../socials';
import { canvasCopy } from '../canvasCopy';
import { logoSlotFor } from '../brandLogo';
import { wordmarkCss } from '../brandFont';

// One social link as an icon: the site's drawing, or its first letter.
function SocialIcon({ s }) {
  const d = s.k && SOCIAL_ICONS[s.k];
  if (!d) return <span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1 }}>{s.letter}</span>;
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d.map((p, i) => <path key={i} d={p} />)}
    </svg>
  );
}

export default function Footer({ sec, ctx }) {
  const s = baseStyles(sec, ctx);
  const { c } = s;
  const { F, mob, padX, preview, theme, menus, assets, onLink } = ctx;
  const p = sec.props;
  const tx = siteText(theme?.lang);
  const cols = sec.v !== 'min';

  const footWrap = 'padding:' + (mob ? 44 : 68) + 'px max(' + padX + 'px, calc((100% - 1120px)/2)) ' + (mob ? 26 : 34) + 'px; background:' + c.bg + '; color:' + c.fg + '; font-family:' + F.b + ';';
  const footTop = 'display:flex; gap:' + (mob ? 36 : 48) + 'px; justify-content:space-between; flex-wrap:wrap;' + (cols ? '' : ' justify-content:center; text-align:center;');
  const footBrand = theme.brandFont ? wordmarkCss(theme, F, F.hw) + ' font-size:30px;' : 'font-family:' + F.h + '; font-weight:' + F.hw + '; font-size:30px; letter-spacing:' + F.ls + ';';
  const footTag = 'margin-top:12px; font-size:13.5px; line-height:1.6; color:' + c.sub + '; max-width:300px; white-space:pre-wrap;' + (cols ? '' : ' margin-left:auto; margin-right:auto;');
  const footColH = 'font-size:10.5px; font-weight:800; letter-spacing:1.4px; text-transform:uppercase; color:' + c.sub + ';';
  const footLink = 'font-size:13px; cursor:pointer; opacity:0.88;';
  const footBottom = 'margin-top:' + (mob ? 38 : 56) + 'px; padding-top:20px; border-top:1px solid ' + c.line + '; display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; font-size:12px; color:' + c.sub + ';';
  // Social links (2026-12-15, owner): in place of the payment chips. Names by
  // default; socIcons draws each as its site's icon in a small ring.
  const socials = footerSocials(p);
  const icons = !!p.socIcons;
  const socName = 'font-size:12.5px; font-weight:600; color:' + c.fg + '; opacity:0.88; text-decoration:none;';
  const socRing = 'width:32px; height:32px; border-radius:50%; border:1px solid ' + c.line + '; display:flex; align-items:center; justify-content:center; color:' + c.fg + '; text-decoration:none;';
  const socHint = 'padding:6px 11px; border:1px dashed ' + c.line + '; border-radius:99px; font-size:11px; font-weight:600; color:' + c.sub + ';';
  const fLinks = (menus && menus.footer) || [];
  const footGrid = 'margin-top:14px; display:grid; grid-auto-flow:column; grid-template-rows:repeat(' + Math.max(1, Math.ceil(fLinks.length / 2)) + ', auto); gap:9px ' + (mob ? 40 : 64) + 'px;';
  const brandText = (theme.brandMode ?? 'text') !== 'image';

  return (
    <div style={sx(footWrap)}>
      <div style={sx(footTop)}>
        <div style={{ minWidth: 0, maxWidth: 340 }}>
          {brandText ? (
            <Editable secId="__brand" k="brand" value={theme.brandName ?? 'Shahrqee'} style={footBrand} preview={preview} />
          ) : (
            <div style={{ height: 40, width: 170, maxWidth: '100%', position: 'relative' }}>
              <ImageSlot slotId={logoSlotFor(assets, c.bg)} assets={assets} fit="contain" placeholder="Logo" preview={preview} hint="Wide wordmark or icon, ~4:1 to 5:1, transparent PNG works best." />
            </div>
          )}
          <Editable secId={sec.id} k="tag" value={p.tag} style={footTag} multiline preview={preview} />
        </div>
        {cols && (
          <div style={{ minWidth: 0 }}>
            <div style={sx(footColH)}>{tx('footer.browse')}</div>
            <div style={sx(footGrid)}>
              {fLinks.map((it, i) => (
                <div
                  key={it.id ?? i}
                  style={sx(footLink)}
                  onClick={(e) => {
                    if (preview) { e.stopPropagation(); onLink && onLink(it.link); }
                  }}
                >
                  {it.label}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <div style={sx(footBottom)}>
        <Editable secId={sec.id} k="note" value={p.note} style={'min-width:0;'} preview={preview} />
        {socials.length > 0 ? (
          <div data-studio="footer-socials" style={{ display: 'flex', alignItems: 'center', gap: icons ? 8 : 18, flexWrap: 'wrap' }}>
            {socials.map((s) => (
              <a
                key={s.id}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={s.name}
                title={icons ? s.name : undefined}
                onClick={preview ? undefined : (e) => e.preventDefault()}
                style={sx(icons ? socRing : socName)}
              >
                {icons ? <SocialIcon s={s} /> : s.name}
              </a>
            ))}
          </div>
        ) : !preview ? (
          // Builder only: where the links will go, until the first is added.
          <div style={sx(socHint)}>{canvasCopy('+ Social links', ctx.uiLang)}</div>
        ) : null}
      </div>
    </div>
  );
}
