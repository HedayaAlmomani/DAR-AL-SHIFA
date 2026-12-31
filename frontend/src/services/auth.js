import apiClient from './api';

// Sign-in, registration and password-reset endpoints.
// The login paths must stay exactly as written: the api client recognises them
// and does not treat a wrong-password 401 as an expired session.
export const LOGIN_ENDPOINT = {
  patient: '/auth/login',
  doctor: '/auth/doctor/login',
  admin: '/admin/login',
};

// The user object each login response carries, by role.
export const LOGIN_USER_FIELD = {
  patient: 'patient',
  doctor: 'doctor',
  admin: 'admin',
};

export const authApi = {
  // { email, password } -> { token, patient | doctor | admin }
  login: (role, credentials) => apiClient.post(LOGIN_ENDPOINT[role], credentials).then((res) => res.data),

  // { firstName, lastName, email, password, phone } -> { message, patient } (no token)
  registerPatient: (body) => apiClient.post('/auth/register', body).then((res) => res.data),

  // { firstName, lastName, email, password, phone, specialisation } -> { message, doctor } (status PENDING)
  registerDoctor: (body) => apiClient.post('/auth/doctor/register', body).then((res) => res.data),

  // Always answers success for unknown emails (the backend avoids user enumeration).
  forgotPassword: (email) =>
    apiClient.post('/auth/forgot-password', { email }).then((res) => {
      if (res.data?.success === false) throw Object.assign(new Error(res.data.message), { response: res });
      return res.data;
    }),

  // { token, password } -> 400 "Invalid or expired reset token" when the link is stale.
  resetPassword: ({ token, password }) =>
    apiClient.post('/auth/reset-password', { token, password }).then((res) => {
      if (res.data?.success === false) throw Object.assign(new Error(res.data.message), { response: res });
      return res.data;
    }),
};
