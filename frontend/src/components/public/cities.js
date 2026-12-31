// Jordanian cities a clinic can be in. `value` is what the API stores and
// filters on (Clinic.city); the name shown comes from public.cities.<key>.
// Keep this in step with backend/src/lib/jordanCities.js.
export const JORDAN_CITIES = [
  { value: 'Amman', key: 'amman' },
  { value: 'Zarqa', key: 'zarqa' },
  { value: 'Irbid', key: 'irbid' },
  { value: 'Russeifa', key: 'russeifa' },
  { value: 'Aqaba', key: 'aqaba' },
  { value: 'Salt', key: 'salt' },
  { value: 'Madaba', key: 'madaba' },
  { value: 'Mafraq', key: 'mafraq' },
  { value: 'Jerash', key: 'jerash' },
  { value: 'Ajloun', key: 'ajloun' },
  { value: 'Karak', key: 'karak' },
  { value: 'Tafilah', key: 'tafilah' },
  { value: "Ma'an", key: 'maan' },
  { value: 'Sahab', key: 'sahab' },
  { value: 'Ramtha', key: 'ramtha' },
  { value: 'Fuheis', key: 'fuheis' },
  { value: 'Ain Al-Basha', key: 'ainAlBasha' },
  { value: 'Al-Hashimiyya', key: 'hashimiyya' },
  { value: 'Deir Alla', key: 'deirAlla' },
  { value: 'Kufranja', key: 'kufranja' },
  { value: 'Wadi Musa', key: 'wadiMusa' },
  { value: "Mu'tah", key: 'mutah' },
];

const BY_VALUE = new Map(JORDAN_CITIES.map((c) => [c.value, c]));

export const isJordanCity = (value) => BY_VALUE.has(value);

// City name in the current language; an unknown value is shown as it is.
export function cityLabel(t, value) {
  const city = BY_VALUE.get(value);
  return city ? t(`public.cities.${city.key}`) : value || '';
}
