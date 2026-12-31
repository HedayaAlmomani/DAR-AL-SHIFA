// Dar Al Shifa logo, laid out for the app: the mark (house, cross, heart with pulse, swoosh)
// beside the name drawn in the logo's own lettering (English or Arabic).
// Shapes come from the brand files in public/brand/ (see brandLogoData.js).
// Colours follow the theme: the primary colour shades the house, heart, swoosh and name,
// the secondary colour shades the cross and the leaf.

import { LOGO } from './brandLogoData';

// Tight box around the mark, in the logo files' units.
export const MARK_VIEWBOX = '64.8 35.85 225 143';
export const MARK_RATIO = 225 / 143;

export const MARK_SHAPES = [
  { key: 'house', d: LOGO.mark.house, gradient: 'roof' },
  { key: 'plus', d: LOGO.mark.plus, gradient: 'cross' },
  { key: 'heart', d: LOGO.mark.heart, gradient: 'heart' },
  { key: 'pulse', d: LOGO.mark.pulse },
  { key: 'ground', d: LOGO.mark.ground, gradient: 'swoosh' },
];

// Which theme colour each gradient is made from; geometry is the logo's own.
export const MARK_GRADIENTS = {
  roof: { ...LOGO.markGradients.roof, tone: 'primary' },
  cross: { ...LOGO.markGradients.cross, tone: 'secondary' },
  heart: { ...LOGO.markGradients.heart, tone: 'primary' },
  swoosh: { ...LOGO.markGradients.swoosh, tone: 'primary' },
};

// The box hugs the letters so they centre on the mark; the leaf may sit above it.
export const WORDMARKS = {
  en: { viewBox: '24.2 203.3 313.6 32.9', ratio: 32.9 / 313.6, ...LOGO.wordmarks.en },
  ar: { viewBox: '24.2 187.9 313.6 67', ratio: 67 / 313.6, ...LOGO.wordmarks.ar },
};

// Mixes two #rrggbb colours; t = share of `b`.
function mixHex(a, b, t) {
  const parse = (hex) => {
    const h = hex.replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  };
  const ca = parse(a);
  const cb = parse(b);
  if ([...ca, ...cb].some(Number.isNaN)) return a;
  return `#${ca.map((v, i) => Math.round(v + (cb[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

// Tone stops for one theme colour: light, base, dark.
export function toneStops(color) {
  return [mixHex(color, '#ffffff', 0.38), color, mixHex(color, '#000000', 0.42)];
}

// Square SVG of the mark, used as the browser tab icon.
export function markFaviconSvg(primary, secondary) {
  const tones = { primary: toneStops(primary), secondary: toneStops(secondary) };
  const defs = Object.entries(MARK_GRADIENTS)
    .map(([id, g]) => {
      const [light, base, dark] = tones[g.tone];
      return (
        `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}">` +
        `<stop offset="0" stop-color="${light}"/><stop offset="0.5" stop-color="${base}"/><stop offset="1" stop-color="${dark}"/></linearGradient>`
      );
    })
    .join('');
  const pulse = mixHex(primary, '#000000', 0.35);
  const shapes = MARK_SHAPES.map((s) => `<path d="${s.d}" fill="${s.gradient ? `url(#${s.gradient})` : pulse}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="64.8 -5.15 225 225"><defs>${defs}</defs>${shapes}</svg>`;
}
