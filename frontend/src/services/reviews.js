import apiClient from './api';

// Doctor reviews: public list + average, patient eligibility and submission.
export const reviewsApi = {
  // -> { averageRating, reviewCount, reviews: [{ id, rating, comment, createdAt, patientName }] }
  forDoctor: (doctorId) => apiClient.get(`/reviews/doctor/${doctorId}`).then((r) => r.data),
  // patient only -> { canReview, hasCompleted, alreadyReviewed }
  eligibility: (doctorId) => apiClient.get(`/reviews/doctor/${doctorId}/eligibility`).then((r) => r.data),
  // patient only; body { doctorId: number, rating: 1..5, comment }
  submit: (body) => apiClient.post('/reviews', body).then((r) => r.data),
};

export const reviewKeys = {
  all: ['reviews'],
  doctor: (doctorId) => ['reviews', 'doctor', String(doctorId)],
  eligibility: (doctorId) => ['reviews', 'eligibility', String(doctorId)],
};
