import apiClient from './api';

// The signed-in patient's own account: profile, password and deletion.
export const accountKeys = {
  all: ['account'],
  patientProfile: () => ['account', 'patient-profile'],
};

export const accountApi = {
  // -> { id, firstName, lastName, email, phone, address, dateOfBirth, createdAt }
  getPatientProfile: () => apiClient.get('/patient/profile').then((res) => res.data.patient),

  // { firstName, lastName, phone, address, dateOfBirth: 'YYYY-MM-DD' } -> { message, patient }
  updatePatientProfile: (body) => apiClient.put('/patient/profile', body).then((res) => res.data),

  // { currentPassword, newPassword } -> { message }. Every existing session is invalidated.
  changePatientPassword: (body) => apiClient.put('/patient/password', body).then((res) => res.data),

  // Anonymises the account, cancels upcoming appointments and invalidates sessions.
  deletePatientAccount: () => apiClient.delete('/patient/account').then((res) => res.data),
};
