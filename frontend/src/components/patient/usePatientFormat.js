import { useMemo } from 'react';
import dayjs from 'dayjs';
import { useLanguage } from '../../hooks/useLanguage';
import { appointmentDay } from './appointmentRules';

// Date formatting in the current UI language. The locale is applied per call, so dates
// switch language in the same render as the rest of the text.
export function usePatientFormat() {
  const { isRTL } = useLanguage();
  const locale = isRTL ? 'ar-ly' : 'en';

  return useMemo(() => {
    const format = (d, pattern) => (d.isValid() ? d.locale(locale).format(pattern) : '—');
    return {
      // Appointment calendar day (stored at UTC midnight) without any time-zone shift.
      day: (value, pattern = 'ddd, D MMM YYYY') => {
        const iso = appointmentDay(value);
        return iso ? format(dayjs(iso), pattern) : '—';
      },
      // A real timestamp, e.g. paidAt, or "now".
      moment: (value, pattern = 'D MMM YYYY') => (value ? format(dayjs(value), pattern) : '—'),
    };
  }, [locale]);
}
