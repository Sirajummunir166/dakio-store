// The wordmark: the store's name drawn as its logo, in the brand kit's own
// font (DAKIO_BRAND_KIT_LOGO_PLAN.md, cut L1). theme.brandFont names one of the
// kit's fonts (dakio-api lib/brandKit/kit.js FONTS), theme.brandWeight is
// 'regular' or 'bold', theme.brandCase 'as' (as typed) or 'upper'. With no
// brandFont the name is drawn in the font pairing's heading font, as before.

const sans = 'sans-serif';
const serif = 'serif';
export const BRAND_FONTS = {
  'instrument-serif': { family: 'Instrument Serif', kind: serif, g: 'Instrument+Serif', only400: true },
  cormorant: { family: 'Cormorant Garamond', kind: serif, g: 'Cormorant+Garamond:wght@400;700' },
  playfair: { family: 'Playfair Display', kind: serif, g: 'Playfair+Display:wght@400;700' },
  archivo: { family: 'Archivo', kind: sans, g: 'Archivo:wght@400;700' },
  hanken: { family: 'Hanken Grotesk', kind: sans, g: 'Hanken+Grotesk:wght@400;700' },
  karla: { family: 'Karla', kind: sans, g: 'Karla:wght@400;700' },
  inter: { family: 'Inter', kind: sans, g: 'Inter:wght@400;700' },
  poppins: { family: 'Poppins', kind: sans, g: 'Poppins:wght@400;700' },
  'hind-siliguri': { family: 'Hind Siliguri', kind: sans, g: 'Hind+Siliguri:wght@400;700', bn: true },
  'noto-sans-bn': { family: 'Noto Sans Bengali', kind: sans, g: 'Noto+Sans+Bengali:wght@400;700', bn: true },
  'anek-bn': { family: 'Anek Bangla', kind: sans, g: 'Anek+Bangla:wght@400;700', bn: true },
  'baloo-da': { family: 'Baloo Da 2', kind: sans, g: 'Baloo+Da+2:wght@400;700', bn: true },
  'noto-serif-bn': { family: 'Noto Serif Bengali', kind: serif, g: 'Noto+Serif+Bengali:wght@400;700', bn: true },
  'tiro-bn': { family: 'Tiro Bangla', kind: serif, g: 'Tiro+Bangla', only400: true, bn: true },
};

/** The stylesheet for the wordmark's font, or null when the theme names none. */
export function brandFontHref(theme) {
  const f = BRAND_FONTS[theme && theme.brandFont];
  return f ? `https://fonts.googleapis.com/css2?family=${f.g}&display=swap` : null;
}

/**
 * How the name is drawn: { family, weight, ls, transform }. `F` is the font
 * pairing (theme.js FON), `weight` the weight the place uses without a
 * wordmark font (the header draws a little heavier than the pairing).
 */
export function wordmarkLook(theme, F, weight) {
  const f = BRAND_FONTS[theme && theme.brandFont];
  if (!f) return { family: F.h, weight, ls: F.ls, transform: 'none' };
  const upper = theme.brandCase === 'upper';
  return {
    family: `'${f.family}',${f.kind}`,
    weight: f.only400 || theme.brandWeight === 'regular' ? 400 : 700,
    // Bangla letters join into one shape: tracking pulls them apart.
    ls: f.bn ? '0em' : upper ? '0.06em' : '-0.01em',
    transform: upper ? 'uppercase' : 'none',
  };
}

/** The same, as a CSS text for Editable's style. */
export function wordmarkCss(theme, F, weight) {
  const w = wordmarkLook(theme, F, weight);
  return 'font-family:' + w.family + '; font-weight:' + w.weight + '; letter-spacing:' + w.ls + ';' + (w.transform !== 'none' ? ' text-transform:' + w.transform + ';' : '');
}
