// Which link a button's text belongs to, for the builder's link icon under a
// clicked button (CanvasActionBar, 2026-12-15). Same sections and keys as the
// Inspector's "Button goes to" boxes: the main button (props.to, or a hero
// slide's own), the second button (props.to2). Null for any other text.
//
// k: the Editable key as text ('cta', 'btn2', 'slides.0.cta' for slide 1, the second).
// Returns { kind: 'sec' | 'sec2', slide, unset }: unset = nothing picked yet,
// except where the button follows the business's main action until a link is
// picked (course, pack, areas, band).

export const LINK_SECS = ['ann', 'hero', 'story', 'course', 'pack', 'areas', 'band'];
const FOLLOWS_MAIN = ['course', 'pack', 'areas', 'band'];

export function linkTargetOf(sec, k) {
  if (!sec || !LINK_SECS.includes(sec.type) || !k) return null;
  const p = sec.props || {};
  const parts = String(k).split('.');
  const last = parts[parts.length - 1];
  const slide = parts[0] === 'slides' && parts.length === 3 ? Number(parts[1]) + 1 : 0;
  if (slide && (sec.type !== 'hero' || !Number.isInteger(slide))) return null;
  const main = sec.type === 'ann' ? last === 'link' : last === 'cta' || last === 'btn';
  if (main) {
    const to = slide ? ((Array.isArray(p.slides) && p.slides[slide - 1]) || {}).to : p.to;
    return { kind: 'sec', slide, unset: !to && !FOLLOWS_MAIN.includes(sec.type) };
  }
  if (!slide && (last === 'cta2' || last === 'btn2')) return { kind: 'sec2', slide: 0, unset: !p.to2 };
  return null;
}
