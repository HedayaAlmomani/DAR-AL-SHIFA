import prisma from "./prisma.js";

// Patients pay face-to-face at the clinic, and the doctor records the outcome of
// each visit: COMPLETED (patient attended and paid) or a no-show. A no-show is
// stored with the existing MISSED appointment status, so no schema change is needed.
export const NO_SHOW_STATUS = "MISSED";

// Patients with at least this many no-shows are flagged as repeat no-shows.
export const REPEAT_NO_SHOW_THRESHOLD = 2;

// Clinic payments are stored in the existing Payment table. They are marked by
// cardName = CLINIC_PAYMENT, and cardLast4 holds the method (CASH or CARD).
export const CLINIC_PAYMENT = "CLINIC";
export const CLINIC_PAYMENT_METHODS = ["CASH", "CARD"];

export const isClinicPayment = (payment) => payment?.cardName === CLINIC_PAYMENT;

// "Online card" for payments made through the old online checkout, otherwise CASH / CARD.
export const paymentMethod = (payment) =>
  isClinicPayment(payment) ? payment.cardLast4 || "CASH" : "ONLINE_CARD";

// Map of patientId -> { count, lastAt } for no-show appointments.
// Pass a clinicId to count only that clinic's records (tenant isolation).
export const getNoShowStats = async (patientIds, clinicId = null) => {
  const ids = [...new Set((patientIds || []).filter((id) => Number.isInteger(id)))];
  if (!ids.length) return new Map();

  const rows = await prisma.appointment.groupBy({
    by: ["patientId"],
    where: {
      patientId: { in: ids },
      status: NO_SHOW_STATUS,
      ...(clinicId ? { clinicId } : {}),
    },
    _count: { _all: true },
    _max: { date: true },
  });

  return new Map(rows.map((r) => [r.patientId, { count: r._count._all, lastAt: r._max.date }]));
};

// The same, for the patients of a list of appointments: accounts and clinic
// patient files alike. The map is keyed by patientKeyOf ("P12" / "C5").
export const getNoShowStatsForAppointments = async (appointments, clinicId = null) => {
  const unique = (ids) => [...new Set(ids.filter((id) => Number.isInteger(id)))];
  const patientIds = unique((appointments || []).map((a) => a.patientId));
  const fileIds    = unique((appointments || []).map((a) => a.clinicPatientId));

  const count = (field, ids) => ids.length
    ? prisma.appointment.groupBy({
        by: [field],
        where: { [field]: { in: ids }, status: NO_SHOW_STATUS, ...(clinicId ? { clinicId } : {}) },
        _count: { _all: true },
        _max: { date: true },
      })
    : [];

  const [byAccount, byFile] = await Promise.all([count("patientId", patientIds), count("clinicPatientId", fileIds)]);
  return new Map([
    ...byAccount.map((r) => [`P${r.patientId}`, { count: r._count._all, lastAt: r._max.date }]),
    ...byFile.map((r) => [`C${r.clinicPatientId}`, { count: r._count._all, lastAt: r._max.date }]),
  ]);
};

// The public shape added to patient rows: noShowCount, lastNoShowAt, repeatNoShow.
// `patientId` is whatever the stats map is keyed by (an account id, or a patient key).
export const noShowFields = (stats, patientId) => {
  const s = stats.get(patientId);
  const count = s?.count ?? 0;
  return {
    noShowCount:  count,
    lastNoShowAt: s?.lastAt ?? null,
    repeatNoShow: count >= REPEAT_NO_SHOW_THRESHOLD,
  };
};

// True when the appointment's date (stored as UTC midnight of the booked day)
// is today or earlier in the server's local calendar.
export const isTodayOrPast = (date) => {
  const day   = new Date(date).toISOString().slice(0, 10);
  const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
  return day <= today;
};
