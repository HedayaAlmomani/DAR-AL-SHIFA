import apiClient from './api';

// Patient dashboard, appointments and booking endpoints. Shapes match backend/src/controllers.
// Visits are paid at the clinic (cash or card); the doctor records the payment when completing the visit.
export const patientApi = {
  // -> { success, data: { stats: { upcoming, completed, cancelled }, nextAppointment, recentAppointments } }
  dashboard: () => apiClient.get('/patient/dashboard').then((r) => r.data),

  // Confirmed visits still to be paid at the clinic (nothing is paid online):
  // -> { success, payAtClinic: true, totalOutstanding, unpaidAppointments: [{ id, doctorName, specialisation,
  //      consultationFee, totalAmount, date, time, status: 'CONFIRMED', payAtClinic: true, daysUntilVisit }] }
  outstanding: () => apiClient.get('/appointments/outstanding').then((r) => r.data),

  // -> { success, appointments: [{ id, doctorId, doctorName, specialisation, profilePhoto, consultationFee,
  //      date, time, reason, status: 'Pending' | 'Confirmed' | 'Paid' | 'Completed' | 'Cancelled' | 'Missed',
  //      rejectionReason, noShow: boolean, payment: null | { amount, method: 'CASH' | 'CARD' | 'ONLINE_CARD',
  //      status: 'SUCCESS' | 'REFUNDED', paidAt } }] }
  myAppointments: () => apiClient.get('/appointments/my').then((r) => r.data),

  // -> { success, payments: [{ id, appointmentId, total, method, status: 'SUCCESS' | 'REFUNDED', ... }] }
  myPayments: () => apiClient.get('/payments/my').then((r) => r.data),

  // -> { success, payment } (raw row: clinic payments have cardName 'CLINIC' and cardLast4 'CASH' | 'CARD')
  //    or 404 when no payment was recorded for the appointment
  paymentForAppointment: (appointmentId) => apiClient.get(`/payments/appointment/${appointmentId}`).then((r) => r.data),

  // -> { success, message, appointment: { id, date, time, status, doctor: { firstName, lastName, ... } } }
  bookAppointment: ({ doctorId, date, time, reason }) =>
    apiClient.post('/appointments', { doctorId, date, time, reason }).then((r) => r.data),

  cancelAppointment: (id) => apiClient.patch(`/appointments/${id}/cancel`, {}).then((r) => r.data),

  rescheduleAppointment: (id, { date, time }) =>
    apiClient.patch(`/appointments/${id}/reschedule`, { date, time }).then((r) => r.data),
};

export const patientKeys = {
  all: ['patient'],
  dashboard: () => ['patient', 'dashboard'],
  outstanding: () => ['patient', 'outstanding'],
  appointments: () => ['patient', 'appointments'],
  payments: () => ['patient', 'payments'],
  appointmentPayment: (appointmentId) => ['patient', 'appointment-payment', String(appointmentId)],
};
