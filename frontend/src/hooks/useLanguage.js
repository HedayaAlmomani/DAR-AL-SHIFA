import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

export function useLanguage() {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage || i18n.language || 'en';

  const setLanguage = useCallback(
    (lang) => {
      localStorage.setItem('language', lang);
      i18n.changeLanguage(lang);
    },
    [i18n]
  );

  return {
    language,
    isRTL: language === 'ar',
    setLanguage,
    toggleLanguage: () => setLanguage(language === 'ar' ? 'en' : 'ar'),
  };
}
