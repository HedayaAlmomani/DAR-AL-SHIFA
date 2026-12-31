// Cities a clinic can be in. Clinic.city stores the English name below; the
// frontend translates it (frontend/src/components/public/cities.js keeps the
// same list with English and Arabic names). To add a city, add it to both.
// The 12 governorate centres come first-ish by size, then other large towns.
export const JORDAN_CITIES = [
  "Amman", "Zarqa", "Irbid", "Russeifa", "Aqaba", "Salt", "Madaba", "Mafraq", "Jerash", "Ajloun",
  "Karak", "Tafilah", "Ma'an", "Sahab", "Ramtha", "Fuheis", "Ain Al-Basha", "Al-Hashimiyya",
  "Deir Alla", "Kufranja", "Wadi Musa", "Mu'tah",
];

const BY_LOWER = new Map(JORDAN_CITIES.map((c) => [c.toLowerCase(), c]));

// "  amman " -> "Amman"; anything not in the list -> null.
export const normaliseCity = (value) =>
  typeof value === "string" ? BY_LOWER.get(value.trim().toLowerCase()) ?? null : null;
