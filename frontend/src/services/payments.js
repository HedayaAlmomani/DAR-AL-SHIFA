import apiClient from './api';

// Patients pay face-to-face at the clinic (cash or card): there is no online checkout any more.
// The doctor records the clinic payment when completing the visit; older online payments stay
// in the history with method 'ONLINE_CARD' and can still be refunded under the old rules.
export const paymentsApi = {
  // -> { payments: [{ id, appointmentId, doctorName, specialisation, date, time, amount, serviceFee,
  //      total, method: 'CASH' | 'CARD' | 'ONLINE_CARD', cardLast4, cardName, status: 'SUCCESS' | 'REFUNDED',
  //      paidAt, refundedAt }] } (newest first). Clinic payments have cardLast4 / cardName null and serviceFee 0.
  listMine: () => apiClient.get('/payments/my').then((r) => r.data),

  // Only for 'ONLINE_CARD' payments: marks the payment REFUNDED and cancels its appointment. -> { message }
  // Clinic payments are refused (400) and are refunded at the clinic.
  refund: (paymentId) => apiClient.delete(`/payments/${paymentId}/refund`).then((r) => r.data),

  // -> { appointments: [{ id, doctorId, doctorName, specialisation, profilePhoto, consultationFee, date, time,
  //      reason, status: 'Pending' | 'Confirmed' | 'Paid' | 'Cancelled' | 'Completed' | 'Missed', noShow,
  //      payment: null | { amount, method, status, paidAt } }] }
  myAppointments: () => apiClient.get('/appointments/my').then((r) => r.data),

  // Confirmed visits still to be paid at the clinic:
  // -> { payAtClinic: true, totalOutstanding, unpaidAppointments: [{ id, doctorName, specialisation,
  //      consultationFee, totalAmount, date, time, status: 'CONFIRMED', payAtClinic: true, daysUntilVisit }] }
  outstanding: () => apiClient.get('/appointments/outstanding').then((r) => r.data),
};

export const paymentKeys = {
  all: ['payments'],
  mine: () => ['payments', 'mine'],
  appointments: () => ['payments', 'appointments'],
  outstanding: () => ['payments', 'outstanding'],
};
