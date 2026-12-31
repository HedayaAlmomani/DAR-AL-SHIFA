import prisma from "./prisma.js";

// Medical specialities live in the Specialty table and are managed by platform
// admins (Admin → Specialities). Doctors store the English `name`.

// What a new database starts with: the 15 specialities the app has always offered.
// The migration that created the table inserts the same list.
export const DEFAULT_SPECIALTIES = [
  { name: "General Surgery", nameAr: "الجراحة العامة" },
  { name: "Cardiology", nameAr: "أمراض القلب" },
  { name: "Dermatology", nameAr: "الأمراض الجلدية" },
  { name: "Neurology", nameAr: "طب الأعصاب" },
  { name: "Orthopedics", nameAr: "جراحة العظام" },
  { name: "Pediatrics", nameAr: "طب الأطفال" },
  { name: "Psychiatry", nameAr: "الطب النفسي" },
  { name: "Ophthalmology", nameAr: "طب العيون" },
  { name: "ENT", nameAr: "الأنف والأذن والحنجرة" },
  { name: "Gynecology", nameAr: "أمراض النساء" },
  { name: "Urology", nameAr: "المسالك البولية" },
  { name: "Oncology", nameAr: "الأورام" },
  { name: "Radiology", nameAr: "الأشعة" },
  { name: "Anesthesiology", nameAr: "التخدير" },
  { name: "General Practice", nameAr: "الطب العام" },
];

export const NAME_MAX = 60;

// Trims a submitted name and collapses runs of spaces; anything but a string is "".
export const cleanName = (value) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");

// The stored speciality with this name, ignoring case and extra spaces; null if none.
export const findSpecialty = async (name, db = prisma) => {
  const wanted = cleanName(name);
  if (!wanted) return null;
  return db.specialty.findFirst({ where: { name: { equals: wanted, mode: "insensitive" } } });
};

// Fills an empty table with the defaults (a fresh database). Once admins have a
// list, running the seed again leaves it alone, so deleted ones stay deleted.
export const seedSpecialtiesIfEmpty = async (db = prisma) => {
  if (await db.specialty.count()) return 0;
  return (await db.specialty.createMany({ data: DEFAULT_SPECIALTIES, skipDuplicates: true })).count;
};

// Makes sure these specialities exist (for doctors a seed script creates), with
// their Arabic name when they are default ones.
export const ensureSpecialties = (names, db = prisma) => {
  const arabic = new Map(DEFAULT_SPECIALTIES.map((s) => [s.name, s.nameAr]));
  const data = [...new Set(names)].map((name) => ({ name, nameAr: arabic.get(name) ?? null }));
  return db.specialty.createMany({ data, skipDuplicates: true });
};

// The 400 response for a doctor form whose speciality is not in the list.
export const unknownSpecialtyResponse = {
  success: false,
  message: "Please choose a speciality from the list",
  errors: [{ field: "specialisation", message: "Please choose a speciality from the list" }],
};
