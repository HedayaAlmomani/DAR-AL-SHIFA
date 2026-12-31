-- Every clinic has a city, one of the Jordanian cities in src/lib/jordanCities.js.
-- Clinics without one are placed in Amman; change it for any clinic where that is wrong.
UPDATE "Clinic" SET "city" = 'Amman' WHERE "city" IS NULL OR btrim("city") = '';
ALTER TABLE "Clinic" ALTER COLUMN "city" SET NOT NULL;

-- City names are now translated from that fixed list, so the free-text Arabic
-- copy of the city is no longer used.
ALTER TABLE "Clinic" DROP COLUMN "cityAr";

-- Doctors are filtered by their clinic's city.
CREATE INDEX "Clinic_city_idx" ON "Clinic"("city");
