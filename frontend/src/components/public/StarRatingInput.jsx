import { useState } from 'react';
import { StarFilled } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import './public.css';

const STARS = [1, 2, 3, 4, 5];

// Five star buttons for choosing a 1-5 rating; each has a spoken label ("4 stars").
export default function StarRatingInput({ value = 0, onChange, disabled = false }) {
  const { t } = useTranslation();
  const [hover, setHover] = useState(0);
  const shown = hover || value;

  return (
    <div className="pub-star-input" role="radiogroup" aria-label={t('public.reviews.yourRating')} onMouseLeave={() => setHover(0)}>
      {STARS.map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={t('public.reviews.starLabel', { count: star })}
          className={star <= shown ? 'is-on' : undefined}
          disabled={disabled}
          onMouseEnter={() => setHover(star)}
          onFocus={() => setHover(star)}
          onBlur={() => setHover(0)}
          onClick={() => onChange?.(star)}
        >
          <StarFilled aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
