import apiClient from './api';

const data = (r) => r.data;

// Medical specialities, stored in the database. Anyone can read the list;
// platform admins add, rename and delete them (Admin → Specialities).
export const specialtiesApi = {
  // -> { specialties: [{ id, name, nameAr, doctorCount }] } sorted by English name
  list: () => apiClient.get('/specialties').then(data),
  // -> same, with doctorCount = doctor accounts (a clinic admin counts only their clinic)
  adminList: () => apiClient.get('/admin/specialties').then(data),
  // super-admin only -> { specialty }
  create: (body) => apiClient.post('/admin/specialties', body).then(data),
  update: (id, body) => apiClient.patch(`/admin/specialties/${id}`, body).then(data),
  remove: (id) => apiClient.delete(`/admin/specialties/${id}`).then(data),
};

export const specialtyKeys = {
  all: ['specialties'],
  list: () => ['specialties', 'list'],
  admin: () => ['specialties', 'admin'],
};
