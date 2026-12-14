'use client';
import Editable from '../Editable';
import ImageSlot from '../ImageSlot';
import { baseStyles, sx } from '../theme';
import { colOf, colCount } from '../catalog';
import { colsIds, colsPerRow, colTileAssets } from '../colsGrid';

// Collection grid — 3up / 4up / 2big tile variants with scrim + name overlay.
// Tiles bind to real collections by id (props.picks: as many as the owner
// picks, in rows of 3 / 4 / 2; none picked = the first row of the catalog).
// Name + live piece count come from the catalog. A picked collection that is
// no longer in it (deleted) is skipped, in the builder as on the live site.
// A tile without its own website photo shows the category's photo.
export default function Cols({ sec, ctx }) {
  const { F, C, mob, preview, assets, cat } = ctx;
  const p = sec.props;
  const { c, pad, h2 } = baseStyles(sec, ctx);

  const ids = colsIds(p, sec.v, cat);
  if (!ids.length) return null;

  const gcols = mob ? 2 : Math.max(2, Math.min(ids.length, colsPerRow(sec.v)));
  const colGrid = 'margin-top:26px; display:grid; grid-template-columns:repeat(' + (sec.v === '2big' ? (mob ? 1 : 2) : gcols) + ',1fr); gap:' + (mob ? 12 : 18) + 'px;';

  const tile = 'position:relative; aspect-ratio:' + (sec.v === '2big' ? '16/10' : '4/5') + '; border-radius:' + C.rs + 'px; overflow:hidden; cursor:pointer; background:' + c.card + ';';
  const tName = 'font-family:' + F.h + '; font-weight:' + Math.max(F.hw, 500) + '; font-size:' + (sec.v === '4up' ? 18 : 22) + 'px; color:#FFFFFF; letter-spacing:' + F.ls + ';';

  return (
    <div style={sx(pad)}>
      <Editable secId={sec.id} k="head" value={p.head} style={h2} preview={preview} />
      <div style={sx(colGrid)}>
        {ids.map((cid) => {
          const c2 = colOf(cat, cid);
          const cnt = colCount(cat, cid);
          return (
            <div
              key={cid}
              style={sx(tile)}
              onClick={preview && ctx.onLink ? (ev) => { ev.stopPropagation(); ctx.onLink({ t: 'col', ref: cid }); } : undefined}
            >
              <div style={{ position: 'absolute', inset: 0 }}>
                <ImageSlot
                  slotId={'st-col-' + cid} assets={colTileAssets(assets, cid, c2)} fit="cover" placeholder="Collection image" preview={preview} toolsTop
                  aspect={sec.v === '2big' ? '16/10' : '4/5'}
                  hint={(sec.v === '2big' ? 'Wide, ~1600×1000px (16:10).' : 'Portrait, ~1000×1250px (4:5).') + ' Also used as this collection’s page banner — keep the subject centered with margin.'}
                />
              </div>
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(10,11,8,0.62), transparent 55%)', pointerEvents: 'none' }} />
              <div style={{ position: 'absolute', left: 16, bottom: 14, pointerEvents: 'none' }}>
                <div style={sx(tName)}>{c2.n}</div>
                <div style={{ fontFamily: "'Hanken Grotesk',sans-serif", fontSize: 11.5, color: 'rgba(255,255,255,0.75)', marginTop: 2 }}>
                  {cnt + (cnt === 1 ? ' piece' : ' pieces')}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
