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

  // A row's patient is an account (patientId) or a walk-in's clinic file (clinicPatientId); patientKey ("P12" / "C5")
  // identifies either, and walkIn is true for appointments the clinic booked at the desk.
  // -> { success, appointments: [{ id, patientId, clinicPatientId, patientKey, walkIn, patientName, patientPhone, date, time, reason, notes, status, rejectionReason,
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
  // The same for a walk-in's clinic patient file.
  clinicPatientNotes: (clinicPatientId) =>
    apiClient.get(`/doctor/clinic-patients/${clinicPatientId}/notes`).then((r) => r.data),

  // Walk-ins (patients without an account), booked by the doctor into their own schedule.
  // -> { success, patients: [{ id, name, firstName, lastName, phone, email, dateOfBirth, visits, lastVisitAt }] }
  searchClinicPatients: (search) =>
    apiClient.get('/doctor/clinic-patients', { params: { search } }).then((r) => r.data),
  // date 'YYYY-MM-DD' -> { success, date, appointmentDuration, slots: ['09:00 AM', ...] } (today: only slots not yet over)
  walkInSlots: (date) => apiClient.get('/doctor/walk-in/slots', { params: { date } }).then((r) => r.data),
  // payload { date, time, reason?, clinicPatientId } or { date, time, reason?, patient: { firstName, lastName, phone, email?, dateOfBirth? } }
  // -> 201 { success, appointment }; 409 { code: 'DUPLICATE_PATIENT', patient } when the clinic already has the file.
  bookWalkIn: (payload) => apiClient.post('/doctor/appointments', payload).then((r) => r.data),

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
  // Keyed by patient key ("P12" for an account, "C5" for a walk-in's clinic file).
  patientNotes: (patientKey) => ['doctor-portal', 'patient-notes', String(patientKey)],
  walkInSlots: (date) => ['doctor-portal', 'walk-in-slots', date],
  schedule: (startDate, endDate) => ['doctor-portal', 'schedule', startDate, endDate],
  earnings: () => ['doctor-portal', 'earnings'],
  reviews: (doctorId) => ['doctor-portal', 'reviews', String(doctorId)],
};
