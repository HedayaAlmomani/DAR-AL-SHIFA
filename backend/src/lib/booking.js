import prisma from "./prisma.js";
import { dayOfWeekUTC, validSlotsForDay, isSlotBlocked, slotToMinutes } from "./slots.js";
import { bookableClinicWhere } from "./subscription.js";

// The one booking path. Patients booking online and clinic staff booking a
// walk-in both go through bookAppointment, so a walk-in can never take a slot
// that is booked, blocked or outside the doctor's hours.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const todayStr = () => new Date().toISOString().slice(0, 10);

export const SLOT_TAKEN = "This time slot is already booked";

// Is the doctor's clinic taking bookings right now (approved, trial or
// subscription running)? Same rule as the public lists.
export const clinicTakesBookings = async (clinicId) =>
  (await prisma.clinic.count({ where: { id: clinicId, ...bookableClinicWhere() } })) > 0;

export const CLINIC_CLOSED = { success: false, code: "CLINIC_UNAVAILABLE", message: "This clinic is not taking online bookings right now" };
const CLINIC_CLOSED_FOR_STAFF = { ...CLINIC_CLOSED, message: "This clinic is not taking bookings right now" };

// The whole stored day of a YYYY-MM-DD string (appointments are stored at UTC midnight).
export const dayRange = (dateStr) => ({
  start: new Date(`${dateStr}T00:00:00.000Z`),
  end:   new Date(`${dateStr}T23:59:59.999Z`),
});

// Validate a requested (date, time) against the doctor's real availability and
// blocked slots. Returns an error object { status, message } or null if valid.
export async function validateSlot(doctorId, doctor, date, time) {
  if (typeof date !== "string" || typeof time !== "string") {
    return { status: 400, message: "Date and time are required" };
  }
  const dateStr = date.split("T")[0];
  if (!DATE_RE.test(dateStr)) {
    return { status: 400, message: "Invalid date format, expected YYYY-MM-DD" };
  }
  if (dateStr < todayStr()) {
    return { status: 400, message: "Cannot book an appointment in the past" };
  }

  const day = dayOfWeekUTC(dateStr);
  if (!day) {
    return { status: 400, message: "Invalid date" };
  }

  const availability = await prisma.availability.findMany({
    where: { doctorId, day, isActive: true },
    select: { startTime: true, endTime: true },
  });
  const valid = validSlotsForDay(availability, doctor.appointmentDuration);
  if (!valid.includes(time)) {
    return { status: 400, message: "The selected time is not available for this doctor" };
  }

  const { start, end } = dayRange(dateStr);
  const blocks = await prisma.blockedSlot.findMany({
    where: { doctorId, date: { gte: start, lte: end } },
    select: { startTime: true, endTime: true },
  });
  if (isSlotBlocked(time, blocks)) {
    return { status: 409, message: "This time slot is not available" };
  }

  return null;
}

// Is another active appointment already in this slot?
export const slotTaken = async (doctorId, dateStr, time, exceptId = null) => {
  const { start, end } = dayRange(dateStr);
  const existing = await prisma.appointment.findFirst({
    where: {
      doctorId,
      date:   { gte: start, lte: end },
      time,
      status: { notIn: ["CANCELLED"] },
      ...(exceptId ? { NOT: { id: exceptId } } : {}),
    },
    select: { id: true },
  });
  return !!existing;
};

// The slots still free on a day: inside the doctor's hours, not booked, not
// blocked and, for today, not already over (server local time).
export const freeSlots = async (doctor, dateStr, now = new Date()) => {
  const day = dayOfWeekUTC(dateStr);
  if (!day) return [];

  const { start, end } = dayRange(dateStr);
  const [availability, blocks, booked] = await Promise.all([
    prisma.availability.findMany({
      where: { doctorId: doctor.id, day, isActive: true },
      select: { startTime: true, endTime: true },
    }),
    prisma.blockedSlot.findMany({
      where: { doctorId: doctor.id, date: { gte: start, lte: end } },
      select: { startTime: true, endTime: true },
    }),
    prisma.appointment.findMany({
      where: { doctorId: doctor.id, date: { gte: start, lte: end }, status: { notIn: ["CANCELLED"] } },
      select: { time: true },
    }),
  ]);

  const taken = new Set(booked.map((a) => a.time));
  const localToday = now.toLocaleDateString("en-CA"); // YYYY-MM-DD
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const duration = doctor.appointmentDuration || 30;

  return [...new Set(validSlotsForDay(availability, duration))]
    .filter((slot) => !taken.has(slot) && !isSlotBlocked(slot, blocks))
    .filter((slot) => dateStr !== localToday || slotToMinutes(slot) + duration > nowMinutes)
    .sort((a, b) => slotToMinutes(a) - slotToMinutes(b));
};

const fail = (status, body) => ({ ok: false, status, body });
const failMessage = (status, message) => fail(status, { success: false, message });

// Book an appointment after every rule has passed. For exactly one patient:
//   patientId          a platform account (online booking), or
//   clinicPatientId    an existing clinic patient file, or
//   newClinicPatient   the data for a new clinic patient file, created with the
//                      appointment in one transaction (so a failed booking
//                      leaves no file behind).
// clinicId, when given, is the staff member's clinic: the doctor must belong to it.
// Returns { ok: true, appointment } or { ok: false, status, body }.
export async function bookAppointment({
  doctorId,
  date,
  time,
  reason = null,
  patientId = null,
  clinicPatientId = null,
  newClinicPatient = null,
  clinicId = null,
  status = "PENDING",
  source = "ONLINE",
  createdBy = null,
  include,
}) {
  const docId = parseInt(doctorId);
  if (!Number.isInteger(docId) || docId <= 0) {
    return failMessage(400, "Invalid doctor ID");
  }

  const doctor = await prisma.doctor.findUnique({ where: { id: docId } });
  // Staff never learn about another clinic's doctors.
  if (!doctor || (clinicId != null && doctor.clinicId !== clinicId)) {
    return failMessage(404, "Doctor not found");
  }

  if (doctor.status !== "APPROVED" || doctor.profileStatus !== "APPROVED") {
    return failMessage(400, "Doctor is not available");
  }

  if (!(await clinicTakesBookings(doctor.clinicId))) {
    return fail(400, source === "ONLINE" ? CLINIC_CLOSED : CLINIC_CLOSED_FOR_STAFF);
  }

  if (clinicPatientId != null) {
    const file = await prisma.clinicPatient.findFirst({
      where: { id: clinicPatientId, clinicId: doctor.clinicId },
      select: { id: true },
    });
    if (!file) return failMessage(404, "Patient file not found");
  }

  const slotError = await validateSlot(docId, doctor, date, time);
  if (slotError) return failMessage(slotError.status, slotError.message);

  const dateStr = date.split("T")[0];
  if (await slotTaken(docId, dateStr, time)) {
    return failMessage(409, SLOT_TAKEN);
  }

  const data = {
    clinicId:      doctor.clinicId, // derived from the doctor, never from input
    doctorId:      docId,
    date:          dayRange(dateStr).start,
    time,
    reason:        reason || null,
    status,
    source,
    createdByType: createdBy?.type ?? null,
    createdById:   createdBy?.id ?? null,
  };

  try {
    const appointment = await prisma.$transaction(async (tx) => {
      let fileId = clinicPatientId;
      if (newClinicPatient) {
        const file = await tx.clinicPatient.create({
          data: {
            ...newClinicPatient,
            clinicId:      doctor.clinicId,
            createdByType: createdBy?.type,
            createdById:   createdBy?.id,
          },
        });
        fileId = file.id;
      }
      return tx.appointment.create({
        data: { ...data, patientId, clinicPatientId: fileId ?? null },
        include,
      });
    });
    return { ok: true, appointment, doctor };
  } catch (err) {
    // The partial unique index rejects a concurrent duplicate booking.
    if (err.code === "P2002") return failMessage(409, SLOT_TAKEN);
    throw err;
  }
}
