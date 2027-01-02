import prisma from "../lib/prisma.js";
import { notify } from "../lib/notify.js";
import { recordAudit } from "../lib/audit.js";
import { bookAppointment, freeSlots } from "../lib/booking.js";
import { tenantWhere } from "../lib/tenant.js";
import { includePeople, patientFields } from "../lib/patientRef.js";
import { paymentMethod } from "../lib/noShows.js";
import { slotToMinutes } from "../lib/slots.js";

// Walk-in patients: people who come to the clinic without an account on the
// platform. Clinic staff (a doctor for their own schedule, a clinic admin for any
// doctor of the clinic) keep a clinic patient file for them and book their
// appointments through the same rules as online bookings (lib/booking.js).

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME = 50;
const MAX_REASON = 500;
const SEARCH_LIMIT = 20;
const LIST_MAX_DAYS = 62;

const fmtDate = (d) => new Date(d).toISOString().slice(0, 10);

// The staff member acting and the clinic they are locked to. Platform admins
// have no clinic, so they cannot act as a clinic's front desk.
const staffOf = (req) => {
  const { role, id, clinicId, isSuperAdmin } = req.user || {};
  if (!clinicId) return null;
  if (role === "doctor") return { clinicId, type: "DOCTOR", id, doctorId: id };
  if (role === "admin" && !isSuperAdmin) return { clinicId, type: "ADMIN", id, doctorId: null };
  return null;
};

const NOT_STAFF = { success: false, message: "Only clinic staff can manage walk-in patients" };

// A search that is only phone characters, with at least 3 digits.
const isPhoneLike = (text) => /^[\d\s+\-()]+$/.test(text) && text.replace(/\D/g, "").length >= 3;

// Phone numbers are stored as digits (see normalisePhone). A local number
// ("079…") also finds the international form ("+96279…").
const phoneMatch = (text) => {
  const digits = text.replace(/\D/g, "");
  return [
    { phone: { contains: digits } },
    ...(digits.startsWith("0") && digits.length >= 4 ? [{ phone: { contains: digits.slice(1) } }] : []),
  ];
};

// "+962 (79) 123-4567" -> "+962791234567": stored without spaces so searches match.
export const normalisePhone = (value) => {
  const raw = String(value ?? "").trim();
  const digits = raw.replace(/\D/g, "");
  return (raw.startsWith("+") ? "+" : "") + digits;
};

// Validate the fields of a new clinic patient file. Returns { data } or { error }.
export const parsePatientFile = (body = {}) => {
  const firstName = String(body.firstName ?? "").trim();
  const lastName  = String(body.lastName ?? "").trim();
  const phoneRaw  = String(body.phone ?? "").trim();
  const email     = String(body.email ?? "").trim().toLowerCase();
  const dob       = String(body.dateOfBirth ?? "").trim();

  if (!firstName || !lastName) return { error: "First and last name are required" };
  if (firstName.length > MAX_NAME || lastName.length > MAX_NAME) {
    return { error: `Names can be at most ${MAX_NAME} characters` };
  }
  if (!phoneRaw) return { error: "Phone number is required" };
  if (!/^\+?[\d\s\-()]+$/.test(phoneRaw)) return { error: "Phone number can only contain digits, spaces, + - ( )" };
  const phone = normalisePhone(phoneRaw);
  const digitCount = phone.replace(/\D/g, "").length;
  if (digitCount < 7 || digitCount > 15) return { error: "Phone number must have 7 to 15 digits" };
  if (email && (email.length > 254 || !EMAIL_RE.test(email))) return { error: "Invalid email address" };

  let dateOfBirth = null;
  if (dob) {
    if (!DATE_RE.test(dob)) return { error: "Date of birth must be YYYY-MM-DD" };
    dateOfBirth = new Date(`${dob}T00:00:00.000Z`);
    if (Number.isNaN(dateOfBirth.getTime()) || dob < "1900-01-01" || dob > new Date().toISOString().slice(0, 10)) {
      return { error: "Invalid date of birth" };
    }
  }

  return { data: { firstName, lastName, phone, email: email || null, dateOfBirth } };
};

const fileShape = (f) => ({
  id:          f.id,
  firstName:   f.firstName,
  lastName:    f.lastName,
  name:        `${f.firstName} ${f.lastName}`.trim(),
  phone:       f.phone,
  email:       f.email,
  dateOfBirth: f.dateOfBirth,
  createdAt:   f.createdAt,
  ...(f._count ? { visits: f._count.appointments } : {}),
  ...(f.appointments ? { lastVisitAt: f.appointments[0]?.date ?? null } : {}),
});

// The clinic's existing file for the same person (same phone and name), if any.
const findDuplicate = (clinicId, { firstName, lastName, phone }) =>
  prisma.clinicPatient.findFirst({
    where: {
      clinicId,
      phone,
      firstName: { equals: firstName, mode: "insensitive" },
      lastName:  { equals: lastName, mode: "insensitive" },
    },
    include: {
      _count:       { select: { appointments: true } },
      appointments: { orderBy: { date: "desc" }, take: 1, select: { date: true } },
    },
  });

const duplicateBody = (file) => ({
  success: false,
  code:    "DUPLICATE_PATIENT",
  message: "This clinic already has a file for this patient",
  patient: fileShape(file),
});

// GET /clinic-patients?search=   (doctor and clinic admin)
// The clinic's own files, searched by phone number or name.
export const searchClinicPatients = async (req, res) => {
  const staff = staffOf(req);
  if (!staff) return res.status(403).json(NOT_STAFF);

  const query = String(req.query.search ?? "").trim().slice(0, 100);
  const matchName = (term) => [
    { firstName: { contains: term, mode: "insensitive" } },
    { lastName:  { contains: term, mode: "insensitive" } },
  ];

  let match = {};
  if (isPhoneLike(query)) {
    // The whole query is a phone number, however it is spaced.
    match = { OR: phoneMatch(query) };
  } else if (query) {
    // Every word must match a name (or, for a number, the phone).
    const terms = query.split(/\s+/).slice(0, 4);
    match = { AND: terms.map((term) => ({ OR: [...matchName(term), ...(isPhoneLike(term) ? phoneMatch(term) : [])] })) };
  }

  try {
    const files = await prisma.clinicPatient.findMany({
      where: { clinicId: staff.clinicId, ...match },
      include: {
        _count:       { select: { appointments: true } },
        appointments: { orderBy: { date: "desc" }, take: 1, select: { date: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: SEARCH_LIMIT,
    });

    return res.status(200).json({ success: true, patients: files.map(fileShape) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// POST /clinic-patients   (doctor and clinic admin)
// Body: { firstName, lastName, phone, email?, dateOfBirth? }
export const createClinicPatient = async (req, res) => {
  const staff = staffOf(req);
  if (!staff) return res.status(403).json(NOT_STAFF);

  const { data, error } = parsePatientFile(req.body);
  if (error) return res.status(400).json({ success: false, message: error });

  try {
    const existing = await findDuplicate(staff.clinicId, data);
    if (existing) return res.status(409).json(duplicateBody(existing));

    const file = await prisma.clinicPatient.create({
      data: { ...data, clinicId: staff.clinicId, createdByType: staff.type, createdById: staff.id },
    });

    await recordAudit({
      actorType:  staff.type,
      actorId:    staff.id,
      action:     "CLINIC_PATIENT_CREATED",
      targetType: "CLINIC_PATIENT",
      targetId:   file.id,
      details:    `Patient file for ${file.firstName} ${file.lastName}`,
      clinicId:   staff.clinicId,
    });

    return res.status(201).json({ success: true, patient: fileShape(file) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// The doctor a request books for: a doctor books for themselves; a clinic admin
// names one of the clinic's doctors (doctorId in the body or query).
const bookingDoctorId = (staff, source) => staff.doctorId ?? parseInt(source?.doctorId);

// GET /walk-in/slots?date=YYYY-MM-DD[&doctorId=]   (doctor and clinic admin)
// The doctor's slots still free that day; today's slots that are already over are left out.
export const getWalkInSlots = async (req, res) => {
  const staff = staffOf(req);
  if (!staff) return res.status(403).json(NOT_STAFF);

  const date = String(req.query.date ?? "");
  if (!DATE_RE.test(date)) {
    return res.status(400).json({ success: false, message: "Invalid date format, expected YYYY-MM-DD" });
  }

  const doctorId = bookingDoctorId(staff, req.query);
  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid doctor ID" });
  }

  try {
    const doctor = await prisma.doctor.findFirst({
      where:  { id: doctorId, clinicId: staff.clinicId },
      select: { id: true, appointmentDuration: true },
    });
    if (!doctor) return res.status(404).json({ success: false, message: "Doctor not found" });

    const slots = date < new Date().toLocaleDateString("en-CA") ? [] : await freeSlots(doctor, date);
    return res.status(200).json({
      success:             true,
      date,
      appointmentDuration: doctor.appointmentDuration,
      slots,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// POST /appointments   (doctor: own schedule; clinic admin: any doctor of the clinic)
// Body: { doctorId (admin only), date, time, reason?, clinicPatientId | patient: { firstName, lastName, phone, email?, dateOfBirth? } }
// Staff book at the desk, so the appointment starts CONFIRMED.
export const createWalkInAppointment = async (req, res) => {
  const staff = staffOf(req);
  if (!staff) return res.status(403).json(NOT_STAFF);

  const { date, time } = req.body ?? {};
  const reason = String(req.body?.reason ?? "").trim();
  if (reason.length > MAX_REASON) {
    return res.status(400).json({ success: false, message: `Reason can be at most ${MAX_REASON} characters` });
  }

  const hasFileId = req.body?.clinicPatientId != null && req.body.clinicPatientId !== "";
  const clinicPatientId = hasFileId ? Number(req.body.clinicPatientId) : null;
  if (hasFileId && (!Number.isInteger(clinicPatientId) || clinicPatientId <= 0)) {
    return res.status(400).json({ success: false, message: "Invalid patient ID" });
  }
  if (hasFileId === !!req.body?.patient) {
    return res.status(400).json({ success: false, message: "Choose an existing patient file or enter a new patient" });
  }

  let newClinicPatient = null;
  if (!hasFileId) {
    const { data, error } = parsePatientFile(req.body.patient);
    if (error) return res.status(400).json({ success: false, message: error });
    newClinicPatient = data;
  }

  try {
    if (newClinicPatient) {
      const existing = await findDuplicate(staff.clinicId, newClinicPatient);
      if (existing) return res.status(409).json(duplicateBody(existing));
    }

    const result = await bookAppointment({
      doctorId:  bookingDoctorId(staff, req.body),
      clinicId:  staff.clinicId,
      date,
      time,
      reason,
      clinicPatientId,
      newClinicPatient,
      status:    "CONFIRMED",
      source:    "WALK_IN",
      createdBy: { type: staff.type, id: staff.id },
      include: {
        ...includePeople(),
        doctor: { select: { id: true, firstName: true, lastName: true, specialisation: true } },
      },
    });
    if (!result.ok) return res.status(result.status).json(result.body);

    const appt = result.appointment;
    const ref  = patientFields(appt);

    if (newClinicPatient) {
      await recordAudit({
        actorType:  staff.type,
        actorId:    staff.id,
        action:     "CLINIC_PATIENT_CREATED",
        targetType: "CLINIC_PATIENT",
        targetId:   appt.clinicPatientId,
        details:    `Patient file for ${ref.patientName}`,
        clinicId:   appt.clinicId,
      });
    }
    await recordAudit({
      actorType:  staff.type,
      actorId:    staff.id,
      action:     "WALK_IN_BOOKED",
      targetType: "APPOINTMENT",
      targetId:   appt.id,
      details:    `Walk-in for ${ref.patientName} with Dr. ${appt.doctor.firstName} ${appt.doctor.lastName} on ${fmtDate(appt.date)} at ${appt.time}`,
      clinicId:   appt.clinicId,
    });

    // A clinic admin booked into a doctor's schedule: let the doctor know.
    if (staff.type === "ADMIN") {
      await notify({
        userType: "DOCTOR",
        userId:   appt.doctorId,
        clinicId: appt.clinicId,
        type:     "WALK_IN_BOOKED",
        title:    "Walk-in appointment added",
        message:  `The clinic booked ${ref.patientName} on ${fmtDate(appt.date)} at ${appt.time}.`,
        link:     "/doctor/appointments",
      });
    }

    return res.status(201).json({
      success:     true,
      message:     "Walk-in appointment booked",
      appointment: {
        id:         appt.id,
        date:       appt.date,
        time:       appt.time,
        reason:     appt.reason,
        status:     appt.status,
        source:     appt.source,
        doctorId:   appt.doctorId,
        doctorName: `Dr. ${appt.doctor.firstName} ${appt.doctor.lastName}`,
        ...ref,
      },
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// GET /api/admin/appointments?from=YYYY-MM-DD&to=YYYY-MM-DD[&doctorId=][&status=]
// The clinic's appointments for a date range (default today), online and walk-in.
export const getClinicAppointments = async (req, res) => {
  const today = new Date().toLocaleDateString("en-CA");
  const from  = String(req.query.from || today);
  const to    = String(req.query.to || from);
  if (!DATE_RE.test(from) || !DATE_RE.test(to) || to < from) {
    return res.status(400).json({ success: false, message: "Invalid date range, expected YYYY-MM-DD" });
  }
  const days = (new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000;
  if (Number.isNaN(days) || days > LIST_MAX_DAYS) {
    return res.status(400).json({ success: false, message: `The date range can be at most ${LIST_MAX_DAYS} days` });
  }

  const doctorId = req.query.doctorId ? parseInt(req.query.doctorId) : null;
  if (req.query.doctorId && (!Number.isInteger(doctorId) || doctorId <= 0)) {
    return res.status(400).json({ success: false, message: "Invalid doctor ID" });
  }
  const STATUSES = ["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED", "MISSED", "PAID"];
  const status = req.query.status ? String(req.query.status).toUpperCase() : null;
  if (status && !STATUSES.includes(status)) {
    return res.status(400).json({ success: false, message: "Invalid status" });
  }

  try {
    const appointments = await prisma.appointment.findMany({
      where: {
        ...tenantWhere(req),
        date: { gte: new Date(`${from}T00:00:00.000Z`), lte: new Date(`${to}T23:59:59.999Z`) },
        ...(doctorId ? { doctorId } : {}),
        ...(status ? { status } : {}),
      },
      include: {
        ...includePeople(),
        doctor:  { select: { id: true, firstName: true, lastName: true, specialisation: true } },
        payment: { select: { amount: true, cardName: true, cardLast4: true, status: true, paidAt: true } },
      },
      orderBy: { date: "asc" },
    });
    // Times are "hh:mm AM/PM" labels, so order them by the clock, not as text.
    appointments.sort((a, b) => a.date - b.date || (slotToMinutes(a.time) ?? 0) - (slotToMinutes(b.time) ?? 0));

    return res.status(200).json({
      success: true,
      from,
      to,
      appointments: appointments.map((a) => ({
        id:             a.id,
        date:           a.date,
        time:           a.time,
        reason:         a.reason,
        status:         a.status,
        source:         a.source,
        createdByType:  a.createdByType,
        clinicId:       a.clinicId,
        doctorId:       a.doctorId,
        doctorName:     `Dr. ${a.doctor.firstName} ${a.doctor.lastName}`,
        specialisation: a.doctor.specialisation,
        payment:        a.payment && a.payment.status === "SUCCESS"
          ? { amount: a.payment.amount, method: paymentMethod(a.payment), paidAt: a.payment.paidAt }
          : null,
        ...patientFields(a),
      })),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
