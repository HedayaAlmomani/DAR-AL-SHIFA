import dayjs from 'dayjs';
import { doctorName as formatDoctorName, formatDate } from '../../utils/format';

// Service fee charged by the old online checkout (backend/src/lib/fees.js). Only used to rebuild the
// totals of legacy online payments saved before the backend stored them; clinic payments have no fee.
const LEGACY_SERVICE_FEE = 500;

// "INV-000042", the invoice number format of the original app.
export function invoiceNumber(id) {
  return id == null ? '' : `INV-${String(id).padStart(6, '0')}`;
}

export const normalizeStatus = (status) => String(status || '').trim().toUpperCase();
export const isRefunded = (payment) => normalizeStatus(payment?.status) === 'REFUNDED';

// 'CASH' | 'CARD' (paid at the clinic) or 'ONLINE_CARD' (the old online checkout).
// Accepts the GET /payments/my and /appointments/my shapes ({ method }) and the raw payment row of
// GET /payments/appointment/:id, where clinic payments carry cardName 'CLINIC' and cardLast4 'CASH' | 'CARD'.
export function paymentMethod(payment) {
  if (!payment) return null;
  const method = normalizeStatus(payment.method);
  if (['CASH', 'CARD', 'ONLINE_CARD'].includes(method)) return method;
  if (normalizeStatus(payment.cardName) === 'CLINIC') return normalizeStatus(payment.cardLast4) === 'CARD' ? 'CARD' : 'CASH';
  return 'ONLINE_CARD';
}

export const isOnlinePayment = (payment) => paymentMethod(payment) === 'ONLINE_CARD';
export const isClinicPayment = (payment) => !!payment && !isOnlinePayment(payment);

// Consultation fee, service fee and total of a payment. Uses the totals stored by the backend.
// Clinic payments are the consultation fee only; legacy online records saved before the backend
// stored fees get the old rule (consultation fee + Rs. 500).
export function feeBreakdown(record) {
  const amount = Number(record?.amount) || 0;
  const total = Number(record?.total);
  if (isClinicPayment(record)) {
    const paid = Number.isFinite(total) && total > 0 ? total : amount;
    return { amount, serviceFee: Math.max(paid - amount, 0), total: paid };
  }
  if (Number.isFinite(total) && total > 0) {
    return { amount, serviceFee: Math.max(total - amount, 0), total };
  }
  return { amount, serviceFee: LEGACY_SERVICE_FEE, total: amount + LEGACY_SERVICE_FEE };
}

// Refunds are offered for online card payments only (clinic payments are refunded at the clinic),
// with the rules of DELETE /payments/:id/refund: not twice, and not after the visit took place.
// Returns null when a refund can be requested, otherwise why not.
export function refundBlockReason(payment, appointmentStatus) {
  if (!isOnlinePayment(payment)) return 'clinic';
  if (isRefunded(payment)) return 'refunded';
  if (['COMPLETED', 'MISSED'].includes(normalizeStatus(appointmentStatus))) return 'visitTookPlace';
  return null;
}

// Accepts the appointment shapes other pages pass in navigation state ({ doctorName } or a nested
// { doctor }) and the GET /appointments/my shape.
export function normalizeAppointment(appointment) {
  if (!appointment) return null;
  const doctor = appointment.doctor || {};
  const fee = appointment.consultationFee ?? doctor.consultationFee;
  const status = appointment.status ? normalizeStatus(appointment.status) : undefined;
  return {
    id: Number(appointment.id),
    doctorName: appointment.doctorName || formatDoctorName(doctor),
    specialisation: appointment.specialisation ?? doctor.specialisation ?? '',
    profilePhoto: appointment.profilePhoto ?? doctor.profilePhoto,
    consultationFee: Number(fee) || 0,
    date: appointment.date,
    time: appointment.time,
    status,
    noShow: !!appointment.noShow || status === 'MISSED',
    payment: appointment.payment ?? null,
  };
}

// "Dr. Jane Doe" -> { firstName: 'Jane', lastName: 'Doe' } so DoctorAvatar can show initials.
export function personFromDoctorName(name) {
  const parts = String(name || '').replace(/^Dr\.?\s*/i, '').trim().split(/\s+/);
  return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') };
}

// ---------- Search ----------

// Matches doctor, speciality, invoice number, card digits, the method (cash / card / online) or the
// payment date in several common formats.
export function paymentMatches(payment, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  const paid = payment.paidAt ? dayjs(payment.paidAt) : null;
  const method = paymentMethod(payment);
  const haystack = [
    payment.doctorName,
    payment.specialisation,
    invoiceNumber(payment.id),
    payment.cardLast4,
    method && method.replace('_', ' '),
    method && method !== 'ONLINE_CARD' ? 'clinic' : 'online',
    paid && formatDate(paid, 'DD MMM YYYY'),
    paid && paid.format('YYYY-MM-DD'),
    paid && paid.format('DD/MM/YYYY'),
    paid && paid.format('MM/DD/YYYY'),
    paid && paid.toDate().toLocaleDateString(),
  ];
  return haystack.some((v) => v && String(v).toLowerCase().includes(q));
}

export const byPaidAtDesc = (a, b) => new Date(b.paidAt || 0) - new Date(a.paidAt || 0);
