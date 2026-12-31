import apiClient from './api';

// Public doctor endpoints shared by the public site and the patient booking flow.
export const doctorsApi = {
  list: (params) => apiClient.get('/doctors', { params }).then((r) => r.data),
  get: (id) => apiClient.get(`/doctors/${id}`).then((r) => r.data),
  // -> { availability: [{ day: 'MONDAY', startTime: '09:00', endTime: '17:00' }], appointmentDuration }
  availability: (id) => apiClient.get(`/doctors/${id}/availability`).then((r) => r.data),
  // date is 'YYYY-MM-DD' -> { bookedSlots: ['09:00 AM', ...] }
  bookedSlots: (doctorId, date) =>
    apiClient.get(`/appointments/booked-slots/${doctorId}/${date}`).then((r) => r.data),
};

export const doctorKeys = {
  all: ['doctors'],
  list: (params) => ['doctors', 'list', params ?? {}],
  detail: (id) => ['doctors', 'detail', String(id)],
  availability: (id) => ['doctors', 'availability', String(id)],
  bookedSlots: (id, date) => ['doctors', 'booked-slots', String(id), date],
};
