-- SaaS multi-tenancy: a Clinic is the tenant. Existing data is backfilled into
-- a single "Default Clinic" so nothing is lost. Patients stay global; their
-- per-clinic records (appointments, payments, reviews) carry clinicId.

-- 1. Clinic (tenant) table
CREATE TABLE "Clinic" (
  "id"        SERIAL PRIMARY KEY,
  "name"      TEXT NOT NULL,
  "slug"      TEXT NOT NULL,
  "status"    TEXT NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "Clinic_slug_key" ON "Clinic"("slug");

INSERT INTO "Clinic" ("name", "slug", "status", "updatedAt")
VALUES ('Default Clinic', 'default', 'ACTIVE', CURRENT_TIMESTAMP);

-- 2. Doctor.clinicId (required) — backfill to the default clinic
ALTER TABLE "Doctor" ADD COLUMN "clinicId" INTEGER;
UPDATE "Doctor" SET "clinicId" = (SELECT id FROM "Clinic" WHERE slug = 'default');
ALTER TABLE "Doctor" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "Doctor" ADD CONSTRAINT "Doctor_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Doctor_clinicId_idx" ON "Doctor"("clinicId");

-- 3. Admin.clinicId (nullable) + isSuperAdmin. Pre-existing admins become
--    platform super-admins (no clinic, manage every tenant).
ALTER TABLE "Admin" ADD COLUMN "clinicId" INTEGER;
ALTER TABLE "Admin" ADD COLUMN "isSuperAdmin" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Admin" SET "isSuperAdmin" = true WHERE "clinicId" IS NULL;
ALTER TABLE "Admin" ADD CONSTRAINT "Admin_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Admin_clinicId_idx" ON "Admin"("clinicId");

-- 4. Appointment.clinicId (required) — inherit from the doctor
ALTER TABLE "Appointment" ADD COLUMN "clinicId" INTEGER;
UPDATE "Appointment" a SET "clinicId" = d."clinicId" FROM "Doctor" d WHERE d.id = a."doctorId";
UPDATE "Appointment" SET "clinicId" = (SELECT id FROM "Clinic" WHERE slug = 'default') WHERE "clinicId" IS NULL;
ALTER TABLE "Appointment" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Appointment_clinicId_idx" ON "Appointment"("clinicId");

-- 5. Payment.clinicId (required) — inherit from the appointment
ALTER TABLE "Payment" ADD COLUMN "clinicId" INTEGER;
UPDATE "Payment" p SET "clinicId" = a."clinicId" FROM "Appointment" a WHERE a.id = p."appointmentId";
UPDATE "Payment" SET "clinicId" = (SELECT id FROM "Clinic" WHERE slug = 'default') WHERE "clinicId" IS NULL;
ALTER TABLE "Payment" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Payment_clinicId_idx" ON "Payment"("clinicId");

-- 6. Review.clinicId (required) — inherit from the doctor
ALTER TABLE "Review" ADD COLUMN "clinicId" INTEGER;
UPDATE "Review" r SET "clinicId" = d."clinicId" FROM "Doctor" d WHERE d.id = r."doctorId";
UPDATE "Review" SET "clinicId" = (SELECT id FROM "Clinic" WHERE slug = 'default') WHERE "clinicId" IS NULL;
ALTER TABLE "Review" ALTER COLUMN "clinicId" SET NOT NULL;
ALTER TABLE "Review" ADD CONSTRAINT "Review_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Review_clinicId_idx" ON "Review"("clinicId");

-- 7. Notification.clinicId (nullable) — stamped going forward
ALTER TABLE "Notification" ADD COLUMN "clinicId" INTEGER;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Notification_clinicId_idx" ON "Notification"("clinicId");

-- 8. AuditLog.clinicId (nullable) — null for platform/system actions
ALTER TABLE "AuditLog" ADD COLUMN "clinicId" INTEGER;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_clinicId_fkey"
  FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "AuditLog_clinicId_idx" ON "AuditLog"("clinicId");
