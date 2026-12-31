-- Specialities move from hardcoded lists into the database, managed by platform admins.

CREATE TABLE "Specialty" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "nameAr" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Specialty_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Specialty_name_key" ON "Specialty"("name");

-- The 15 specialities the app offered until now (same list as backend/src/lib/specialties.js).
INSERT INTO "Specialty" ("name", "nameAr") VALUES
    ('General Surgery', 'الجراحة العامة'),
    ('Cardiology', 'أمراض القلب'),
    ('Dermatology', 'الأمراض الجلدية'),
    ('Neurology', 'طب الأعصاب'),
    ('Orthopedics', 'جراحة العظام'),
    ('Pediatrics', 'طب الأطفال'),
    ('Psychiatry', 'الطب النفسي'),
    ('Ophthalmology', 'طب العيون'),
    ('ENT', 'الأنف والأذن والحنجرة'),
    ('Gynecology', 'أمراض النساء'),
    ('Urology', 'المسالك البولية'),
    ('Oncology', 'الأورام'),
    ('Radiology', 'الأشعة'),
    ('Anesthesiology', 'التخدير'),
    ('General Practice', 'الطب العام')
ON CONFLICT ("name") DO NOTHING;

-- Keep any other speciality a doctor already has, so no doctor is left without one.
INSERT INTO "Specialty" ("name")
SELECT DISTINCT "specialisation" FROM "Doctor"
WHERE "specialisation" IS NOT NULL
ON CONFLICT ("name") DO NOTHING;

CREATE INDEX "Doctor_specialisation_idx" ON "Doctor"("specialisation");

-- Renaming a speciality renames it for its doctors; one still in use cannot be deleted.
ALTER TABLE "Doctor" ADD CONSTRAINT "Doctor_specialisation_fkey"
    FOREIGN KEY ("specialisation") REFERENCES "Specialty"("name") ON DELETE RESTRICT ON UPDATE CASCADE;
