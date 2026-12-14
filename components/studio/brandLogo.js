import { lum } from './theme.js';

// The website's logo: one for light backgrounds (st-brand-logo) and, when the
// owner gives one, one made for dark backgrounds (st-brand-logo-dark, from the
// brand kit's "For dark backgrounds"). A dark footer or header shows the dark
// one (owner, 2026-12-15: the dark footer still showed the light logo).
export const LOGO = 'st-brand-logo';
export const LOGO_DARK = 'st-brand-logo-dark';

export const isDarkBg = (bg) => lum(bg) < 0.4;

/** The logo slot for a background colour (#rrggbb). Pure. */
export function logoSlotFor(assets, bg) {
  return assets && assets[LOGO_DARK] && isDarkBg(bg) ? LOGO_DARK : LOGO;
}
