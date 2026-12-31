import { describe, expect, it } from 'vitest';
import en from '../../i18n/locales/en/public.json';
import ar from '../../i18n/locales/ar/public.json';
import i18n from '../../i18n/config';
import { JORDAN_CITIES, cityLabel, isJordanCity } from '../../components/public/cities';
import { JORDAN_CITIES as BACKEND_CITIES } from '../../../../backend/src/lib/jordanCities.js';

describe('Jordanian cities', () => {
  it('matches the list the API accepts, in the same order', () => {
    expect(JORDAN_CITIES.map((c) => c.value)).toEqual(BACKEND_CITIES);
  });

  it('includes the main cities', () => {
    ['Amman', 'Zarqa', 'Irbid', 'Aqaba', 'Salt', 'Madaba', 'Mafraq', 'Jerash', 'Ajloun', 'Karak', 'Tafilah', "Ma'an"]
      .forEach((city) => expect(isJordanCity(city)).toBe(true));
    expect(isJordanCity('Atlantis')).toBe(false);
    expect(isJordanCity('amman')).toBe(false); // URLs and the API use the exact name
  });

  it('has an English and an Arabic name for every city, and no extra ones', () => {
    const keys = JORDAN_CITIES.map((c) => c.key).sort();
    expect(Object.keys(en.cities).sort()).toEqual(keys);
    expect(Object.keys(ar.cities).sort()).toEqual(keys);
    Object.values(ar.cities).forEach((name) => expect(name).toMatch(/[\u0600-\u06FF]/));
  });

  it('shows the name in the current language and an unknown value as it is', async () => {
    const t = i18n.getFixedT('en');
    expect(cityLabel(t, 'Irbid')).toBe('Irbid');
    expect(cityLabel(i18n.getFixedT('ar'), 'Irbid')).toBe('إربد');
    expect(cityLabel(t, 'Somewhere')).toBe('Somewhere');
    expect(cityLabel(t, '')).toBe('');
  });
});
