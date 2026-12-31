import { useId } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../hooks/useLanguage';
import { MARK_GRADIENTS, MARK_RATIO, MARK_SHAPES, MARK_VIEWBOX, WORDMARKS } from './brandMark';

// CSS variables (set in index.css from the Settings colours) for each tone's light / base / dark stop.
const TONE_VARS = {
  primary: ['--logo-p1', '--logo-p2', '--logo-p3'],
  secondary: ['--logo-s1', '--logo-s2', '--logo-s3'],
};

function ToneGradient({ id, x1, y1, x2, y2, tone }) {
  const [light, base, dark] = TONE_VARS[tone];
  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
      <stop offset="0" style={{ stopColor: `var(${light})` }} />
      <stop offset="0.5" style={{ stopColor: `var(${base})` }} />
      <stop offset="1" style={{ stopColor: `var(${dark})` }} />
    </linearGradient>
  );
}

export default function Logo({ to = '/', compact = false, size = 34 }) {
  const { t } = useTranslation();
  const { isRTL } = useLanguage();
  // Gradient ids must be unique per logo: a page can show several (header, footer, drawer).
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const word = WORDMARKS[isRTL ? 'ar' : 'en'];

  return (
    <Link to={to} className="app-logo" aria-label={t('common.appName')}>
      <span className="app-logo__mark">
        <svg viewBox={MARK_VIEWBOX} width={Math.round(size * MARK_RATIO)} height={size} aria-hidden="true">
          <defs>
            {Object.entries(MARK_GRADIENTS).map(([name, g]) => <ToneGradient key={name} id={`${uid}-${name}`} {...g} />)}
          </defs>
          {MARK_SHAPES.map((s) => (
            <path key={s.key} d={s.d} className={s.gradient ? undefined : 'app-logo__pulse'} fill={s.gradient ? `url(#${uid}-${s.gradient})` : undefined} />
          ))}
        </svg>
      </span>
      {!compact && (
        <span className="app-logo__text">
          <svg viewBox={word.viewBox} style={{ height: `${7.8 * word.ratio}em` }} aria-hidden="true">
            <defs><ToneGradient id={`${uid}-leaf`} {...word.leafGradient} tone="secondary" /></defs>
            {word.name.map((p, i) => <path key={i} d={p.d} fillRule={p.evenOdd ? 'evenodd' : undefined} />)}
            <path d={word.leaf} fill={`url(#${uid}-leaf)`} />
          </svg>
        </span>
      )}
    </Link>
  );
}
