import apiClient from './api';

// Public clinic directory (no login needed).
export const clinicsApi = {
  // -> { clinics: [{ id, slug, name, nameAr, city, ..., doctorCount, specialisations, averageRating, reviewCount }] }
  list: () => apiClient.get('/clinics').then((r) => r.data),
  // -> { clinic: {...same fields}, doctors: [...same shape as GET /doctors] }
  get: (slug) => apiClient.get(`/clinics/${encodeURIComponent(slug)}`).then((r) => r.data),
  // The doctor registration picker: approved clinics with a running trial or subscription,
  // with or without approved doctors -> { clinics: [{ id, slug, name, nameAr, city }] }
  forDoctorSignup: () => apiClient.get('/auth/doctor/clinics').then((r) => r.data),
};

export const clinicKeys = {
  all: ['clinics'],
  list: () => ['clinics', 'list'],
  detail: (slug) => ['clinics', 'detail', String(slug).toLowerCase()],
  doctorSignup: () => ['clinics', 'doctor-signup'],
};
