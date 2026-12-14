// A crop under 100% shrinks the whole photo, not the framed (cropped) one
// (owner, 2026-12-14). It needs the photo's and the frame's shapes, so it
// is laid out in percentages of the frame: the photo's size at 100% (cover,
// or contain), times the zoom, placed by x/y like object-position. At 100%
// and above this is the same picture cropStyle draws, so it is used only
// under 100%; null until both shapes are known.
export function zoomOutLayout(crop, fit, nat, box) {
  const c = crop || {};
  const z = typeof c.z === 'number' && c.z > 0 ? c.z : 1;
  if (z >= 1 || !nat || !box || !nat.w || !nat.h || !box.w || !box.h) return null;
  const x = typeof c.x === 'number' ? c.x : 50;
  const y = typeof c.y === 'number' ? c.y : 50;
  const rImg = nat.w / nat.h;
  const rBox = box.w / box.h;
  // Size at 100%, in % of the frame: cover fills both sides, contain fits inside.
  const widthLimited = fit === 'contain' ? rImg >= rBox : rImg <= rBox;
  const w = (widthLimited ? 100 : 100 * rImg / rBox) * z;
  const h = (widthLimited ? 100 * rBox / rImg : 100) * z;
  return { w, h, left: (100 - w) * x / 100, top: (100 - h) * y / 100 };
}
