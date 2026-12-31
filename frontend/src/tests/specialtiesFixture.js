// What GET /specialties returns on a fresh database (the 15 default specialities),
// served to every test by the mock in setup.js. Sorted by English name, like the API.
export const TEST_SPECIALTIES = [
  ['Anesthesiology', 'التخدير'],
  ['Cardiology', 'أمراض القلب'],
  ['Dermatology', 'الأمراض الجلدية'],
  ['ENT', 'الأنف والأذن والحنجرة'],
  ['General Practice', 'الطب العام'],
  ['General Surgery', 'الجراحة العامة'],
  ['Gynecology', 'أمراض النساء'],
  ['Neurology', 'طب الأعصاب'],
  ['Oncology', 'الأورام'],
  ['Ophthalmology', 'طب العيون'],
  ['Orthopedics', 'جراحة العظام'],
  ['Pediatrics', 'طب الأطفال'],
  ['Psychiatry', 'الطب النفسي'],
  ['Radiology', 'الأشعة'],
  ['Urology', 'المسالك البولية'],
].map(([name, nameAr], i) => ({ id: i + 1, name, nameAr, doctorCount: 0 }));
