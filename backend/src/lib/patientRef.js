// An appointment belongs to either a platform account (appointment.patient,
// booked online) or a clinic patient file (appointment.clinicPatient, e.g. a
// walk-in). These helpers read whichever one is set, so lists never assume an
// account is attached.

export const PERSON_SELECT = { id: true, firstName: true, lastName: true, phone: true };

// Prisma `include` fragment loading both possible patients of an appointment.
export const includePeople = (select = PERSON_SELECT) => ({
  patient:       { select },
  clinicPatient: { select },
});

export const personOf = (appt) => appt?.patient ?? appt?.clinicPatient ?? null;

export const personName = (person) =>
  person ? `${person.firstName ?? ""} ${person.lastName ?? ""}`.trim() : "";

// One id across both kinds of patient: "P12" for account 12, "C5" for clinic file 5.
export const patientKeyOf = (appt) => {
  if (appt?.patientId) return `P${appt.patientId}`;
  if (appt?.clinicPatientId) return `C${appt.clinicPatientId}`;
  return null;
};

export const isWalkIn = (appt) => appt?.source === "WALK_IN" || (!!appt?.clinicPatientId && !appt?.patientId);

// The patient fields every staff-facing appointment row carries.
export const patientFields = (appt) => {
  const person = personOf(appt);
  return {
    patientId:       appt.patientId ?? null,
    clinicPatientId: appt.clinicPatientId ?? null,
    patientKey:      patientKeyOf(appt),
    walkIn:          isWalkIn(appt),
    patientName:     personName(person),
    patientPhone:    person?.phone ?? null,
  };
};
