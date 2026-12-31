import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MARK_CROSS, MARK_RATIO, MARK_STROKES, MARK_VIEWBOX } from './brandMark';

// Colours come from CSS (--logo-stroke / --logo-fill), which follow the theme colours in Settings.
export default function Logo({ to = '/', compact = false, size = 34 }) {
  const { t } = useTranslation();
  return (
    <Link to={to} className="app-logo" aria-label={t('common.appName')}>
      <span className="app-logo__mark">
        <svg viewBox={MARK_VIEWBOX} width={Math.round(size * MARK_RATIO)} height={size} aria-hidden="true">
          <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
            <path className="app-logo__cross" d={MARK_CROSS} stroke="none" />
            {MARK_STROKES.map((p) => <path key={p.d} d={p.d} strokeWidth={p.width} />)}
          </g>
        </svg>
      </span>
      {!compact && <span className="app-logo__text">{t('common.appName')}</span>}
    </Link>
  );
}
