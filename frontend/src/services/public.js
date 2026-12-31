import apiClient from './api';

// Public-site endpoints that are not doctor listings (those live in services/doctors.js).
export const publicApi = {
  // body { symptoms: string[] } -> { success, analysis: { specialisation, confidence, urgency,
  //   possibleConditions[], whatToExpect, dos[], donts[] } }
  analyseSymptoms: (symptoms) => apiClient.post('/symptom-checker', { symptoms }).then((r) => r.data),
};
