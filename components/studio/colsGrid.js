// The Collection grid's tiles (sections/Cols.jsx). One helper for the
// builder canvas, the builder Preview and the live site; dakio-merchant
// src/store-studio/colsGrid.js is the builder's copy (the picker).
//
// props.picks = the collection ids the owner picked, in order, as many as
// they like (dakio-api studioValidation allows 60). The layout only sets how
// many sit in a row: '3up' 3, '4up' 4, '2big' 2. None picked: the first row
// of the catalog. An id no longer in the catalog (the category was deleted)
// is skipped, the same in the builder and on the live site, and the picker
// lists it so the owner can take it out.
import { colOf } from './catalog.js';

export function colsPerRow(v) {
  return v === '4up' ? 4 : v === '2big' ? 2 : 3;
}

// The picked ids still in the catalog.
export function livePicks(p, cat) {
  const picks = p && Array.isArray(p.picks) ? p.picks : [];
  return picks.filter((cid) => colOf(cat, cid));
}

// Picked ids no longer in the catalog.
export function deadPicks(p, cat) {
  const picks = p && Array.isArray(p.picks) ? p.picks : [];
  return picks.filter((cid) => !colOf(cat, cid));
}

// The tiles to draw, in order.
export function colsIds(p, v, cat) {
  const live = livePicks(p, cat);
  if (live.length) return live;
  return ((cat && cat.collections) || []).slice(0, colsPerRow(v)).map((x) => x.id);
}

// A tile's photo: the website's own (assets['st-col-<id>']), else the
// category's photo (Category.image, sent as the collection's img).
export function colTileAssets(assets, cid, col) {
  const a = assets || {};
  const slot = 'st-col-' + cid;
  if (a[slot] || !col || !col.img) return a;
  return { ...a, [slot]: col.img };
}
