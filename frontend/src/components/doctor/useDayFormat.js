import { useCallback } from 'react';
import dayjs from 'dayjs';
import { useLanguage } from '../../hooks/useLanguage';
import { appointmentDay } from './doctorUtils';

// Formats dates in the current UI language. The app switches dayjs' global locale in an effect
// after the render that follows a language change, so pages format with an explicit locale to
// avoid one render of stale month and day names.
export function useDayFormat() {
  const { language } = useLanguage();
  const locale = language === 'ar' ? 'ar-ly' : 'en';

  const format = useCallback(
    (value, pattern = 'DD MMM YYYY') => {
      if (!value) return '—';
      const d = dayjs(value);
      return d.isValid() ? d.locale(locale).format(pattern) : '—';
    },
    [locale]
  );

  // Appointment dates are stored at UTC midnight: format their calendar day without a timezone shift.
  const formatDay = useCallback(
    (value, pattern = 'ddd, DD MMM YYYY') => {
      const day = appointmentDay(value);
      return day ? format(day, pattern) : '—';
    },
    [format]
  );

  return { locale, format, formatDay };
}
