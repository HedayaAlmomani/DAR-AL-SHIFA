import dayjs from 'dayjs';
import { toLocalDateStr } from '../../utils/booking';
import { feeBreakdown, invoiceNumber } from '../billing/billingUtils';

// Business rules for patient appointments. They mirror the backend checks in
// appointment.controller.js / payment.controller.js so the UI never offers an
// action the server will refuse. Visits are paid at the clinic, never online.

export const statusKey = (status) => String(status || '').trim().toUpperCase();

// Appointment dates are stored at UTC midnight; use the calendar day as written by the server.
export function appointmentDay(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const d = dayjs(value);
  return d.isValid() ? toLocalDateStr(d) : '';
}

export const isIsoDay = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value);

export const todayStr = () => toLocalDateStr(dayjs());
export const tomorrowStr = () => toLocalDateStr(dayjs().add(1, 'day'));

// Visits that are over whatever their date: cancelled, completed (the doctor records the clinic payment)
// or a no-show. Doctors close a visit on the day, so these belong under Past straight away.
const CLOSED = ['CANCELLED', 'COMPLETED', 'MISSED'];

export const isUpcoming = (appt, today = todayStr()) =>
  appointmentDay(appt.date) >= today && !CLOSED.includes(statusKey(appt.status));

export const isPast = (appt, today = todayStr()) =>
  appointmentDay(appt.date) < today || CLOSED.includes(statusKey(appt.status));

// Appointment history: anything in the past, plus cancelled / completed / missed visits.
export const isHistory = (appt, today = todayStr()) =>
  appointmentDay(appt.date) < today || CLOSED.includes(statusKey(appt.status));

// A no-show is an appointment the doctor marked as not attended (stored as the MISSED status,
// sent as noShow: true by GET /appointments/my).
export const isNoShow = (appt) => !!appt?.noShow || statusKey(appt?.status) === 'MISSED';

const ACTIVE = ['PENDING', 'CONFIRMED'];

// Backend: only PENDING or CONFIRMED appointments can be cancelled.
export const canCancel = (appt, today = todayStr()) => isUpcoming(appt, today) && ACTIVE.includes(statusKey(appt.status));

// Backend: PENDING / CONFIRMED and the visit date must still be in the future (not today).
// Returns 'none' (no button), 'sameDay' (shown disabled with an explanation) or 'allowed'.
export function rescheduleAccess(appt, today = todayStr()) {
  if (!canCancel(appt, today)) return 'none';
  return appointmentDay(appt.date) === today ? 'sameDay' : 'allowed';
}

// Payment badge for an appointment, from its payment (GET /appointments/my sends it with each appointment):
// 'PAID' / 'REFUNDED' once a payment exists, 'PAY_AT_CLINIC' for a confirmed visit still to be paid at the
// clinic, otherwise null (pending, cancelled, no-show or a visit closed without a payment).
export function paymentStatus(appt, payment = appt?.payment) {
  const status = statusKey(appt.status);
  const paid = statusKey(payment?.status);
  if (paid === 'REFUNDED') return 'REFUNDED';
  if (['CANCELLED', 'MISSED'].includes(status)) return null;
  if (status === 'PAID' || paid === 'SUCCESS') return 'PAID';
  if (status === 'CONFIRMED') return 'PAY_AT_CLINIC';
  return null;
}

// "09:00 AM" or "14:30" -> minutes since midnight, for sorting.
export function slotMinutes(time) {
  const m = String(time || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return 0;
  let h = Number(m[1]);
  const suffix = m[3]?.toUpperCase();
  if (suffix === 'PM' && h !== 12) h += 12;
  if (suffix === 'AM' && h === 12) h = 0;
  return h * 60 + Number(m[2]);
}

export const compareAppointments = (a, b) =>
  appointmentDay(a.date).localeCompare(appointmentDay(b.date)) || slotMinutes(a.time) - slotMinutes(b.time);

// "Dr. John Smith" -> { firstName: 'John', lastName: 'Smith' } for avatar initials.
export function personFromName(name) {
  const clean = String(name || '').replace(/^Dr\.?\s+/i, '').trim();
  const [firstName = '', ...rest] = clean.split(/\s+/);
  return { firstName, lastName: rest.join(' ') };
}

// Total actually charged for a payment record: clinic payments are the consultation fee, older online
// rows without a stored `total` get the old service fee added.
export const paymentTotal = (payment) => feeBreakdown(payment).total;

export { invoiceNumber };
