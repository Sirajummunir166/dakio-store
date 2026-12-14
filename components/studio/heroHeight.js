// The full-bleed hero's height (px), set per device: `h` on a computer, `hm`
// on a phone. A hero with neither keeps the old fixed 580 / 460, so sites made
// before this look the same. Every value is clamped where it is read, so a bad
// or hand-edited doc can never draw a 0px or 5000px banner. dakio-api
// (studioValidation) and dakio-merchant (constants HERO_H) keep the same range.
export const HERO_H = {
  desk: { key: 'h', def: 580, min: 320, max: 1000 },
  mob: { key: 'hm', def: 460, min: 260, max: 800 },
};

export function heroHeightRange(mob) {
  return mob ? HERO_H.mob : HERO_H.desk;
}

// Any value → a whole number in range; anything that isn't a number → the default.
export function clampHeroHeight(v, mob) {
  const r = heroHeightRange(mob);
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n)) return r.def;
  return Math.min(r.max, Math.max(r.min, Math.round(n)));
}

// The height this hero draws at on this device.
export function heroHeight(props, mob) {
  const r = heroHeightRange(mob);
  return clampHeroHeight(props ? props[r.key] : undefined, mob);
}
