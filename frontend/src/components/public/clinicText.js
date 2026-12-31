import { useCallback } from 'react';
import { useLanguage } from '../../hooks/useLanguage';

// Clinics store English text in `field` and Arabic text in `${field}Ar`.
// In Arabic we show the Arabic text when the clinic has it, otherwise English.
export function clinicText(clinic, field, language) {
  if (!clinic) return '';
  const arabic = language === 'ar' ? clinic[`${field}Ar`] : null;
  return (typeof arabic === 'string' && arabic.trim()) || clinic[field] || '';
}

// (clinic, field = 'name') => text in the current language.
export function useClinicText() {
  const { language } = useLanguage();
  return useCallback((clinic, field = 'name') => clinicText(clinic, field, language), [language]);
}

export const clinicPath = (clinic) => `/clinics/${clinic.slug}`;
