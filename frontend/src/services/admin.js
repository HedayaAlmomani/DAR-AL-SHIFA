import apiClient from './api';

// Doctor account statuses the backend filters by (GET /admin/doctors?status=...).
export const DOCTOR_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'];
// Profile review statuses (GET /admin/profiles?profileStatus=...).
export const PROFILE_STATUSES = ['PENDING_REVIEW', 'APPROVED', 'REJECTED'];
// Actor types recorded in the audit trail.
export const ACTOR_TYPES = ['ADMIN', 'DOCTOR', 'PATIENT', 'SYSTEM'];
// How many audit entries the backend may return in one call (it caps `take` at 200).
export const AUDIT_TAKE_OPTIONS = [50, 100, 200];
// Patients with at least this many no-shows are flagged as repeat no-shows
// (the backend sends `repeatNoShow` and, on GET /admin/no-shows, `threshold`).
export const REPEAT_NO_SHOW_THRESHOLD = 2;

export const adminKeys = {
  all: ['admin'],
  counts: () => ['admin', 'doctor-counts'],
  doctors: () => ['admin', 'doctors'],
  profiles: (profileStatus) => ['admin', 'profiles', profileStatus],
  patients: (search) => ['admin', 'patients', { search }],
  activityLogs: () => ['admin', 'activity-logs'],
  noShows: () => ['admin', 'no-shows'],
  auditLogs: (filters) => ['admin', 'audit-logs', filters],
  appointments: (filters) => ['admin', 'appointments', filters],
  walkInSlots: (doctorId, date) => ['admin', 'walk-in-slots', doctorId, date],
};

const data = (res) => res.data;

export const adminApi = {
  // { success, counts: { pending, approved, rejected, pendingProfiles } }
  doctorCounts: () => apiClient.get('/admin/doctors/counts').then(data),

  // { success, doctors: [...] } for one status.
  doctorsByStatus: (status) => apiClient.get('/admin/doctors', { params: { status } }).then(data),

  // The backend lists doctors one status at a time; the console shows them all together.
  allDoctors: async () => {
    const results = await Promise.all(DOCTOR_STATUSES.map((s) => adminApi.doctorsByStatus(s)));
    return results.flatMap((r) => r?.doctors || []);
  },

  // Approve / reject a registration (also used to reactivate a suspended doctor).
  updateDoctorStatus: (id, status) => apiClient.patch(`/admin/doctors/${id}/status`, { status }).then(data),

  // Toggles APPROVED <-> SUSPENDED. Returns { success, message, status }.
  toggleDoctorSuspension: (id) => apiClient.patch(`/admin/doctors/${id}/suspend`).then(data),

  deleteDoctor: (id) => apiClient.delete(`/admin/doctors/${id}`).then(data),

  // { success, doctors: [...] } with bio, qualifications, consultationFee.
  profiles: (profileStatus) => apiClient.get('/admin/profiles', { params: { profileStatus } }).then(data),

  updateProfileStatus: (id, profileStatus) =>
    apiClient.patch(`/admin/doctors/${id}/profileStatus`, { profileStatus }).then(data),

  // { success, patients: [{ id, name, email, phone, status, joined, noShowCount, lastNoShowAt, repeatNoShow }] }
  // No-show figures are scoped to the admin's clinic (all clinics for a super-admin).
  patients: (search) =>
    apiClient.get('/admin/patients', { params: search ? { search } : undefined }).then(data),

  // Appointments doctors marked as no-show (status MISSED), newest first:
  // { success, threshold, clinicId, summary: { totalNoShows, patients, repeatNoShows },
  //   patients: [{ patientId, name, email, phone, status, noShowCount, lastNoShowAt, repeatNoShow }] (most no-shows first),
  //   records: [{ appointmentId, date, time, reason, markedAt, patientId, patientName, patientEmail, patientPhone,
  //               doctorId, doctorName, specialisation }] }
  noShows: () => apiClient.get('/admin/no-shows').then(data),

  // Super-admin only. Toggles ACTIVE <-> SUSPENDED. Returns { success, message, status }.
  togglePatientSuspension: (id) => apiClient.patch(`/admin/patients/${id}/suspend`, {}).then(data),

  // Super-admin only. Anonymizes the patient and keeps medical/financial records.
  deletePatient: (id) => apiClient.delete(`/admin/patients/${id}`).then(data),

  // Latest 50 admin actions: { success, logs: [{ id, action, target, adminName, createdAt }] }
  activityLogs: () => apiClient.get('/admin/patients/logs').then(data),

  // Full audit trail: { success, logs: [{ id, actorType, actorName, action, targetType, targetId, details, createdAt }] }
  auditLogs: ({ actorType, action, take } = {}) => {
    const params = {};
    if (actorType) params.actorType = actorType;
    if (action?.trim()) params.action = action.trim();
    if (take) params.take = take;
    return apiClient.get('/admin/audit-logs', { params }).then(data);
  },

  // The clinic's appointments, online and walk-in, for a date range (default today, at most 62 days):
  // { success, from, to, appointments: [{ id, date, time, reason, status, source, createdByType, doctorId, doctorName,
  //   specialisation, payment, patientId, clinicPatientId, patientKey, walkIn, patientName, patientPhone }] }
  appointments: ({ from, to, doctorId, status } = {}) => {
    const params = {};
    if (from) params.from = from;
    if (to) params.to = to;
    if (doctorId) params.doctorId = doctorId;
    if (status) params.status = status;
    return apiClient.get('/admin/appointments', { params }).then(data);
  },

  // Walk-ins, booked by a clinic admin with any of the clinic's doctors (clinic admins only).
  searchClinicPatients: (search) => apiClient.get('/admin/clinic-patients', { params: { search } }).then(data),
  walkInSlots: (doctorId, date) => apiClient.get('/admin/walk-in/slots', { params: { doctorId, date } }).then(data),
  // payload { doctorId, date, time, reason?, clinicPatientId | patient } -> 201 { success, appointment }
  bookWalkIn: (payload) => apiClient.post('/admin/appointments', payload).then(data),
};
