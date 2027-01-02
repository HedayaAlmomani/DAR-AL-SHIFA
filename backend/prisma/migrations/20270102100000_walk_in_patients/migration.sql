-- Walk-in patients: a clinic's own patient files for people who visit without
-- an account, and appointments/payments that belong to either an account
-- (patientId) or such a file (clinicPatientId).

-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "clinicPatientId" INTEGER,
ADD COLUMN     "createdById" INTEGER,
ADD COLUMN     "createdByType" TEXT,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'ONLINE',
ALTER COLUMN "patientId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "clinicPatientId" INTEGER,
ALTER COLUMN "patientId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "ClinicPatient" (
    "id" SERIAL NOT NULL,
    "clinicId" INTEGER NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "dateOfBirth" TIMESTAMP(3),
    "createdByType" TEXT NOT NULL,
    "createdById" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicPatient_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClinicPatient_clinicId_phone_idx" ON "ClinicPatient"("clinicId", "phone");

-- CreateIndex
CREATE INDEX "ClinicPatient_clinicId_lastName_idx" ON "ClinicPatient"("clinicId", "lastName");

-- CreateIndex
CREATE INDEX "Appointment_clinicPatientId_idx" ON "Appointment"("clinicPatientId");

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_clinicPatientId_fkey" FOREIGN KEY ("clinicPatientId") REFERENCES "ClinicPatient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClinicPatient" ADD CONSTRAINT "ClinicPatient_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_clinicPatientId_fkey" FOREIGN KEY ("clinicPatientId") REFERENCES "ClinicPatient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Every appointment and payment belongs to exactly one of the two.
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_one_patient_check"
  CHECK (("patientId" IS NULL) <> ("clinicPatientId" IS NULL));
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_one_patient_check"
  CHECK (("patientId" IS NULL) <> ("clinicPatientId" IS NULL));
