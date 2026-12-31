import { recordAudit } from "./audit.js";

// Account deletion that respects data-retention duties. We never hard-delete a
// patient or doctor, because their appointments and payments are medical and
// financial records that must be retained. Instead we scrub personal data in
// place (anonymize), mark the account deleted, and invalidate its sessions.

// Anonymize a patient: scrub PII, mark DELETED, cancel only still-upcoming
// appointments, and bump tokenVersion so existing tokens stop working.
export const anonymizePatient = async (prisma, patientId, actor, { selfInitiated = false } = {}) => {
  await prisma.$transaction([
    prisma.appointment.updateMany({
      where: { patientId, status: { in: ["PENDING", "CONFIRMED"] } },
      data:  { status: "CANCELLED" },
    }),
    prisma.patient.update({
      where: { id: patientId },
      data: {
        firstName:    "Deleted",
        lastName:     "User",
        email:        `deleted+patient${patientId}@patients.invalid`,
        phone:        "",
        address:      null,
        dateOfBirth:  null,
        resetToken:   null,
        resetTokenExpiry: null,
        status:       "DELETED",
        deletedAt:    new Date(),
        tokenVersion: { increment: 1 },
      },
    }),
  ]);

  await recordAudit({
    actorType:  actor.actorType,
    actorId:    actor.actorId ?? null,
    actorName:  actor.actorName ?? null,
    action:     selfInitiated ? "PATIENT_SELF_DELETED" : "PATIENT_DELETED",
    targetType: "Patient",
    targetId:   patientId,
    details:    "Patient personal data anonymized; medical and financial records retained",
  });
};

// Anonymize a doctor: scrub PII, suspend the account (blocks login), hide the
// profile, drop their availability, and cancel upcoming appointments. Past
// appointments, payments and reviews are retained.
export const anonymizeDoctor = async (prisma, doctorId, actor) => {
  await prisma.$transaction([
    prisma.appointment.updateMany({
      where: { doctorId, status: { in: ["PENDING", "CONFIRMED"] } },
      data:  { status: "CANCELLED" },
    }),
    prisma.availability.deleteMany({ where: { doctorId } }),
    prisma.doctor.update({
      where: { id: doctorId },
      data: {
        firstName:     "Deleted",
        lastName:      "Doctor",
        email:         `deleted+doctor${doctorId}@doctors.invalid`,
        phone:         "",
        bio:           null,
        qualifications: null,
        experience:    null,
        profilePhoto:  null,
        resetToken:    null,
        resetTokenExpiry: null,
        status:        "SUSPENDED",
        profileStatus: "REJECTED",
        deletedAt:     new Date(),
        tokenVersion:  { increment: 1 },
      },
    }),
  ]);

  await recordAudit({
    actorType:  actor.actorType,
    actorId:    actor.actorId ?? null,
    actorName:  actor.actorName ?? null,
    action:     "DOCTOR_DELETED",
    targetType: "Doctor",
    targetId:   doctorId,
    details:    "Doctor personal data anonymized; appointment and payment records retained",
  });
};

export default { anonymizePatient, anonymizeDoctor };
