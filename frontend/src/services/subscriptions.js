import apiClient from './api';

const data = (r) => r.data;

// Plans, clinic registration and subscriptions. Prices come in fils
// (1 JOD = 1000 fils); a null price means "on request" and a null maxDoctors
// means the doctor limit is agreed per clinic.
export const subscriptionsApi = {
  // public -> { trialDays, plans: [{ id, code, name, nameAr, description, descriptionAr, maxDoctors, monthlyPriceFils, yearlyPriceFils }] }
  plans: () => apiClient.get('/plans').then(data),
  // public: clinic + first admin + 14-day trial -> { token, admin, clinic, trialEndsAt } (same as admin login)
  registerClinic: (body) => apiClient.post('/clinics/register', body).then(data),
  // public: the clinic a doctor's join link points to -> { clinic: { slug, name, nameAr, city } }
  joinableClinic: (slug) => apiClient.get(`/clinics/join/${encodeURIComponent(slug)}`).then(data),

  // doctors and clinic admins -> { clinic, plan, status, access } (platform admins: { platformAdmin: true })
  clinicAccess: () => apiClient.get('/clinic-access').then(data),

  // clinic admin -> { clinic, subscription, access, seats, plans, events, trialDays }
  mine: () => apiClient.get('/admin/subscription').then(data),
  changeTrialPlan: (planCode) => apiClient.patch('/admin/subscription/plan', { planCode }).then(data),
  request: (body) => apiClient.post('/admin/subscription/request', body).then(data),
  withdrawRequest: () => apiClient.delete('/admin/subscription/request').then(data),
};

// Platform admins only.
export const platformApi = {
  plans: () => apiClient.get('/admin/plans').then(data),
  createPlan: (body) => apiClient.post('/admin/plans', body).then(data),
  updatePlan: (id, body) => apiClient.patch(`/admin/plans/${id}`, body).then(data),
  deletePlan: (id) => apiClient.delete(`/admin/plans/${id}`).then(data),

  clinics: () => apiClient.get('/admin/clinics').then(data),
  clinic: (id) => apiClient.get(`/admin/clinics/${id}`).then(data),
  setClinicStatus: (id, status) => apiClient.patch(`/admin/clinics/${id}/status`, { status }).then(data),
  updateSubscription: (id, body) => apiClient.patch(`/admin/clinics/${id}/subscription`, body).then(data),
  activate: (id, body) => apiClient.post(`/admin/clinics/${id}/subscription/activate`, body).then(data),
};

export const subscriptionKeys = {
  all: ['subscriptions'],
  plans: () => ['subscriptions', 'plans'],
  access: () => ['subscriptions', 'access'],
  mine: () => ['subscriptions', 'mine'],
  platformPlans: () => ['subscriptions', 'platform', 'plans'],
  clinics: () => ['subscriptions', 'platform', 'clinics'],
  clinic: (id) => ['subscriptions', 'platform', 'clinic', id],
};
