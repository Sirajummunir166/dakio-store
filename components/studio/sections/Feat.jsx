'use client';
import { useEffect } from 'react';
import Editable from '../Editable';
import ProductCard from '../ProductCard';
import { baseStyles, sx } from '../theme';
import { pickFeat } from '../catalog';

// Featured products — grid or horizontally scrolling row of live catalog cards.
// The list comes from pickFeat (by-rule or hand-picked); deleted/hidden picks
// render as dashed placeholders in the editor and are filtered on public pages.
// Where a card goes when tapped: the product's own choice (hand-picked grids,
// `linkOf[id]`: 'prod' | 'cat' | 'sub' | 'col:<id>'), else the section's "A card
// opens": its product (the default), the product's main category, its own
// subcategory, or one category the merchant picked. A missing category falls
// back to the product.
function cardLinkFor(p, pr, cat) {
  const cols = cat?.collections || [];
  // Only a hand-picked grid: switched back to By rule, every card follows the grid again.
  const mine = p.src === 'manual' && p.linkOf && typeof p.linkOf[pr.id] === 'string' ? p.linkOf[pr.id] : '';
  const mode = mine.startsWith('col:') ? 'pick' : (mine || p.cardLink || 'prod');
  const pickId = mine.startsWith('col:') ? mine.slice(4) : p.cardCol;
  if (mode === 'pick' && pickId && cols.some((c) => c.id === pickId)) return { t: 'col', ref: pickId };
  const own = cols.find((c) => c.id === pr.col);
  if (mode === 'sub' && own) return { t: 'col', ref: own.id };
  if (mode === 'cat' && own) {
    let top = own;
    for (let i = 0; i < 20 && top.pid; i++) {
      const up = cols.find((c) => c.id === top.pid);
      if (!up) break;
      top = up;
    }
    return { t: 'col', ref: top.id };
  }
  return { t: 'prod', ref: pr.id };
}

export default function Feat({ sec, ctx }) {
  const { F, mob, preview, cat, isPublic } = ctx;
  const p = sec.props;
  const { c, pad, h2 } = baseStyles(sec, ctx);

  let picked = pickFeat(sec, cat);
  if (isPublic) picked = picked.filter((pr) => !pr.gone && !pr.empty);
  const list = picked.length ? picked : (isPublic ? [] : [{ empty: true }]);
  // A product list on the live store: viewed once, each card a select_item.
  const listInfo = { id: 'feat_' + sec.id, name: p.head || 'Featured products' };
  const real = list.filter((pr) => !pr.gone && !pr.empty);
  useEffect(() => {
    if (ctx.trackList && real.length) ctx.trackList(listInfo, real);
  }, [real.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  if (isPublic && !list.length) return null;

  const n = Math.max(2, Math.min(8, list.length || 2));
  const viewAll = 'font-family:' + F.b + '; font-size:13px; font-weight:700; color:' + c.sub + '; cursor:pointer; white-space:nowrap; flex-shrink:0;';
  const cols = mob ? 2 : (n <= 4 ? n : 3);
  const row = sec.v === 'row';
  const prodGrid = row
    ? 'margin-top:26px; display:flex; gap:' + (mob ? 14 : 20) + 'px; overflow-x:auto; padding-bottom:10px;'
    : 'margin-top:26px; display:grid; grid-template-columns:repeat(' + cols + ',1fr); gap:' + (mob ? '18px 14px' : '30px 20px') + ';';
  const showPrice = p.prices !== false;

  return (
    <div style={sx(pad)}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 20 }}>
        <Editable secId={sec.id} k="head" value={p.head} style={h2} preview={preview} />
        <div style={sx(viewAll)} onClick={preview && ctx.onShop ? (ev) => { ev.stopPropagation(); ctx.onShop(); } : undefined}>View all →</div>
      </div>
      <div style={sx(prodGrid)}>
        {list.map((pr, pi) => (
          <ProductCard
            key={pr.gone || pr.empty ? 'x' + pi : pr.id}
            pr={pr}
            ctx={ctx}
            c={c}
            row={row}
            showPrice={showPrice}
            onClick={(p2) => {
              if (ctx.trackSelect) ctx.trackSelect(listInfo, p2, real.indexOf(p2));
              if (ctx.onLink) ctx.onLink(cardLinkFor(p, p2, cat));
            }}
          />
        ))}
      </div>
    </div>
  );
}
