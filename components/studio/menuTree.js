// Category tree helpers for Store Studio (header dropdowns + collection pages).
//
// A studio collection is { id, n, slug?, pid? } where `pid` is its parent
// category's id (Prisma Category.parentId), or null/absent for a top category.
// Catalogs made before `pid` existed simply have no tree: every helper here
// then behaves exactly like the old flat lookups.
//
// Decisions (documented in the PR):
// - Header dropdown: a header item linking to a category (link.t === 'col')
//   lists that category's DIRECT children, automatically, unless the merchant
//   turned it off on the item (`sub: false`). Only one level is shown;
//   grandchildren are not listed in the dropdown.
// - Products: a category's page (and its count, and the "collection" rule of a
//   featured-products section) includes the products of every category below
//   it — children and grandchildren. A parent that only holds subcategories
//   never looks empty. This matches the API's /store/:slug/products?category=
//   filter (getDescendantCategoryIds), which already rolls descendants up.
// - The footer menu never gets dropdowns.

// Find the collection a stored link points at: by id, or (pre-Phase-5 docs)
// by display name — the same rule PublicSite's linkHref uses.
export function colForLink(collections, link) {
  if (!link || link.t !== 'col' || !Array.isArray(collections)) return null;
  return collections.find((c) => c.id === link.ref) || collections.find((c) => c.n === link.ref) || null;
}

// Direct children of a category, in the catalog's order (the API sorts by name).
export function colChildren(collections, id) {
  if (!id || !Array.isArray(collections)) return [];
  return collections.filter((c) => c && c.pid === id && c.id !== id);
}

// The category id plus every id below it (any depth). Cycle-safe: bad data
// (a → b → a) stops instead of looping.
export function colDescIds(collections, id) {
  const out = new Set();
  if (!id) return out;
  out.add(id);
  if (!Array.isArray(collections)) return out;
  let level = [id];
  while (level.length) {
    const next = [];
    for (const c of collections) {
      if (c && c.pid && level.includes(c.pid) && !out.has(c.id)) { out.add(c.id); next.push(c.id); }
    }
    level = next;
  }
  return out;
}

// Products of a category and its descendants. `products` are studio products
// ({ col, arch, ... }); archived ones are left to the caller.
export function productsInCol(products, collections, id) {
  const ids = colDescIds(collections, id);
  return (products || []).filter((p) => p && p.col && ids.has(p.col));
}

// The dropdown entries of one header item: [] when it has none.
export function menuChildren(item, collections) {
  if (!item || !item.link || item.sub === false) return [];
  const col = colForLink(collections, item.link);
  return col ? colChildren(collections, col.id) : [];
}

// Header items with their dropdown children attached: [{ ...item, children }].
// Children are collections ({ id, n, slug }) — the renderer turns each into a
// { t: 'col', ref: id } link.
export function headerMenuTree(items, collections) {
  return (items || []).map((it) => ({ ...it, children: menuChildren(it, collections) }));
}
