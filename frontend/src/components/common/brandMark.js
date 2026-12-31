// The Dar Al Shifa mark (house, cross and heart with a pulse line), cropped to the icon.
// Full logos with the wordmark live in public/brand/.
// The outlines take the theme's primary colour and the cross its secondary colour.

export const MARK_VIEWBOX = '-226 -166 452 372';
export const MARK_RATIO = 452 / 372;

export const MARK_STROKES = [
  { d: 'M-210 10 L0 -150 L210 10', width: 22 },
  { d: 'M-160 0 V145 Q-160 165 -140 165 H-92', width: 18 },
  { d: 'M160 0 V58', width: 18 },
  { d: 'M80 103 C80 55 137 29 178 58 C228 94 210 155 145 194 C91 160 60 129 65 96', width: 15 },
  { d: 'M88 119 H119 L137 98 L155 146 L174 83 L192 119 H211', width: 9 },
];

export const MARK_CROSS = 'M-62 -10 H-8 V42 H44 V96 H-8 V148 H-62 V96 H-114 V42 H-62 Z';

// Square SVG of the mark, used as the browser tab icon.
export function markFaviconSvg(primary, secondary) {
  const strokes = MARK_STROKES.map((p) => `<path d="${p.d}" stroke-width="${p.width}"/>`).join('');
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-226 -206 452 452">' +
    `<g fill="none" stroke="${primary}" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${MARK_CROSS}" fill="${secondary}" stroke="none"/>${strokes}</g></svg>`
  );
}
