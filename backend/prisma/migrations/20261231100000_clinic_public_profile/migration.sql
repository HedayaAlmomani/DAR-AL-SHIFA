-- Public clinic profile: what patients see on /clinics and /clinics/:slug.
-- All optional, so existing clinics keep working. The *Ar columns hold the
-- Arabic text; the UI falls back to the English value when they are empty.
ALTER TABLE "Clinic"
  ADD COLUMN "nameAr"        TEXT,
  ADD COLUMN "description"   TEXT,
  ADD COLUMN "descriptionAr" TEXT,
  ADD COLUMN "city"          TEXT,
  ADD COLUMN "cityAr"        TEXT,
  ADD COLUMN "address"       TEXT,
  ADD COLUMN "addressAr"     TEXT,
  ADD COLUMN "phone"         TEXT,
  ADD COLUMN "email"         TEXT;
