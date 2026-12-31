import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import dayjs from 'dayjs';
import 'dayjs/locale/ar-ly';
import 'dayjs/locale/en';

// Every locales/<lang>/<area>.json file is loaded under the key <area>, so
// keys read as <area>.some.key, e.g. patient.dashboard.title.
const files = import.meta.glob('./locales/*/*.json', { eager: true });

const resources = {};
for (const [path, mod] of Object.entries(files)) {
  const [, lang, area] = path.match(/\.\/locales\/([^/]+)\/([^/]+)\.json$/);
  resources[lang] ??= { translation: {} };
  resources[lang].translation[area] = mod.default ?? mod;
}

export const SUPPORTED_LANGUAGES = ['en', 'ar'];
const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('language') : null;

i18n.use(initReactI18next).init({
  resources,
  lng: SUPPORTED_LANGUAGES.includes(stored) ? stored : 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});

// Keep dayjs in step with the UI language before any component re-renders.
// ar-ly has Arabic month and day names but Western digits, so dates stay readable and API-safe.
const applyDayjsLocale = (lng) => dayjs.locale(lng === 'ar' ? 'ar-ly' : 'en');
applyDayjsLocale(i18n.language);
i18n.on('languageChanged', applyDayjsLocale);

export default i18n;
