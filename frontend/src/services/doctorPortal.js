import apiClient from './api';

// Endpoints of the signed-in doctor's portal (all need the doctor token, which apiClient adds).
export const doctorPortalApi = {
  // -> { success, data: { stats: { today, patients, pending },
  //      schedule: [{ id, patientId, name, date, time, reason, notes, status, noShowCount, lastNoShowAt, repeatNoShow }] } }
  dashboard: () => apiClient.get('/doctor/dashboard').then((r) => r.data),

  // -> { success, doctor: { id, firstName, lastName, email, phone, specialisation, status, profileStatus, profilePhoto,
  //      bio, qualifications, experience, consultationFee, createdAt, updatedAt } }
  profile: () => apiClient.get('/doctor/profile').then((r) => r.data),
  // payload { bio, qualifications, experience, consultationFee, specialisation, profilePhoto? } -> { success, message, doctor }
  updateProfile: (payload) => apiClient.put('/doctor/profile', payload).then((r) => r.data),
  // payload { currentPassword, newPassword } -> { success, message }
  changePassword: (payload) => apiClient.put('/doctor/password', payload).then((r) => r.data),

  // -> { success, appointmentDuration, availability: [{ id, day, startTime: 'HH:mm', endTime, isActive }] }
  availability: () => apiClient.get('/doctor/availability').then((r) => r.data),
  // payload { availability: [{ day, startTime, endTime, isActive }], appointmentDuration }
  updateAvailability: (payload) => apiClient.put('/doctor/availability', payload).then((r) => r.data),

  // -> { success, appointments: [{ id, patientId, patientName, patientPhone, date, time, reason, notes, status, rejectionReason,
  //      payment: null | { amount, method: 'CASH' | 'CARD' | 'ONLINE_CARD', paidAt }, noShowCount, lastNoShowAt, repeatNoShow }] }
  appointments: () => apiClient.get('/doctor/appointments').then((r) => r.data),
  // payload { status: 'CONFIRMED' } or { status: 'CANCELLED', rejectionReason }
  updateStatus: (id, payload) => apiClient.patch(`/doctor/appointments/${id}/status`, payload).then((r) => r.data),
  // The patient attended and paid at the clinic; the payment is recorded with the given method.
  // -> { success, appointment, payment: { amount, method } }
  complete: (id, paymentMethod = 'CASH') =>
    apiClient.patch(`/doctor/appointments/${id}/complete`, { paymentMethod }).then((r) => r.data),
  // The patient did not attend (stored as MISSED). -> { success, appointment, noShowCount, repeatNoShow }
  noShow: (id) => apiClient.patch(`/doctor/appointments/${id}/no-show`).then((r) => r.data),
  saveNotes: (id, notes) => apiClient.patch(`/doctor/appointments/${id}/notes`, { notes }).then((r) => r.data),
  // -> { success, notes: [{ id, date: 'Dec 31, 2026', time, reason, summary }], noShowCount, lastNoShowAt, repeatNoShow }
  patientNotes: (patientId) => apiClient.get(`/doctor/patients/${patientId}/notes`).then((r) => r.data),

  // dates are 'YYYY-MM-DD' -> { success, appointments: [...], blockedSlots: [{ id, date, startTime: 'HH:mm', endTime, reason }] }
  schedule: (startDate, endDate) =>
    apiClient.get('/doctor/schedule', { params: { startDate, endDate } }).then((r) => r.data),
  // payload { date: 'YYYY-MM-DD', startTime: 'HH:00', endTime: 'HH:00', reason }
  blockSlot: (payload) => apiClient.post('/doctor/schedule/block', payload).then((r) => r.data),
  unblockSlot: (blockId) => apiClient.delete(`/doctor/schedule/block/${blockId}`).then((r) => r.data),

  // Paid visits (at the clinic, or earlier online payments).
  // -> { success, total, data: [{ appointmentId, patientName, date: 'Dec 31, 2026', amount, method, status: 'Paid' }] }
  earnings: () => apiClient.get('/doctor/earnings').then((r) => r.data),

  // Public: -> { success, averageRating, reviewCount, reviews: [{ id, rating, comment, createdAt, patientName }] }
  reviews: (doctorId) => apiClient.get(`/reviews/doctor/${doctorId}`).then((r) => r.data),
};

export const doctorPortalKeys = {
  all: ['doctor-portal'],
  dashboard: () => ['doctor-portal', 'dashboard'],
  profile: () => ['doctor-portal', 'profile'],
  availability: () => ['doctor-portal', 'availability'],
  appointments: () => ['doctor-portal', 'appointments'],
  patientNotes: (patientId) => ['doctor-portal', 'patient-notes', String(patientId)],
  schedule: (startDate, endDate) => ['doctor-portal', 'schedule', startDate, endDate],
  earnings: () => ['doctor-portal', 'earnings'],
  reviews: (doctorId) => ['doctor-portal', 'reviews', String(doctorId)],
};
