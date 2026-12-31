import { StarFilled } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import './public.css';

const STARS = [1, 2, 3, 4, 5];

// A doctor's real, database-derived rating. With no reviews yet it says so
// instead of inventing stars (same rule as the original component).
export default function RatingStars({ rating = 0, count = 0, size = 14, showCount = true }) {
  const { t } = useTranslation();
  const value = Number(rating) || 0;
  const filled = Math.round(value);
  const label = count > 0 ? t('public.rating.rated', { rating: value.toFixed(1) }) : t('public.rating.none');

  return (
    <span className="pub-stars">
      <span className="pub-stars__icons" role="img" aria-label={label} style={{ fontSize: size }}>
        {STARS.map((star) => (
          <StarFilled key={star} aria-hidden="true" className={star <= filled ? 'is-on' : undefined} />
        ))}
      </span>
      {showCount &&
        (count > 0 ? (
          <span className="pub-stars__text text-ltr">{`${value.toFixed(1)} (${count})`}</span>
        ) : (
          <span className="pub-stars__text">{t('public.rating.noReviews')}</span>
        ))}
    </span>
  );
}
