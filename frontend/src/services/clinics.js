import apiClient from './api';

// Public clinic directory (no login needed).
export const clinicsApi = {
  // -> { clinics: [{ id, slug, name, nameAr, city, cityAr, ..., doctorCount, specialisations, averageRating, reviewCount }] }
  list: () => apiClient.get('/clinics').then((r) => r.data),
  // -> { clinic: {...same fields}, doctors: [...same shape as GET /doctors] }
  get: (slug) => apiClient.get(`/clinics/${encodeURIComponent(slug)}`).then((r) => r.data),
};

export const clinicKeys = {
  all: ['clinics'],
  list: () => ['clinics', 'list'],
  detail: (slug) => ['clinics', 'detail', String(slug).toLowerCase()],
};
