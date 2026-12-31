import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import DoctorReviews from '../../components/public/DoctorReviews';
import { reviewsApi } from '../../services/reviews';
import { renderWithProviders } from '../renderWithProviders';
import { emptySummary, summaryWithReviews } from './fixtures';

vi.mock('../../services/reviews', async (importOriginal) => ({
  ...(await importOriginal()),
  reviewsApi: { forDoctor: vi.fn(), eligibility: vi.fn(), submit: vi.fn() },
}));

const patient = { role: 'patient', user: { firstName: 'Pat' } };
const renderReviews = (session) => renderWithProviders(<DoctorReviews doctorId="1" />, { route: '/doctors/1', path: '/doctors/:id', session });

describe('DoctorReviews', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reviewsApi.forDoctor.mockResolvedValue(emptySummary);
  });

  it('shows the real average and lists the reviews', async () => {
    reviewsApi.forDoctor.mockResolvedValue(summaryWithReviews);
    renderReviews();
    expect(await screen.findByText('Jane D.')).toBeInTheDocument();
    expect(screen.getByText('Omar K.')).toBeInTheDocument();
    expect(screen.getByText('Excellent care')).toBeInTheDocument();
    expect(screen.getByText('4.5 (2)')).toBeInTheDocument();
    expect(screen.getByText('Based on 2 reviews')).toBeInTheDocument();
    expect(reviewsApi.forDoctor).toHaveBeenCalledWith('1');
  });

  it('shows an empty state and does not ask a visitor for eligibility', async () => {
    renderReviews();
    expect(await screen.findByText(/Be the first to review/i)).toBeInTheDocument();
    expect(screen.getByText('No reviews yet')).toBeInTheDocument();
    expect(reviewsApi.eligibility).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Submit Review/i })).toBeNull();
  });

  it('lets an eligible patient submit a review', async () => {
    reviewsApi.eligibility.mockResolvedValue({ success: true, canReview: true, hasCompleted: true, alreadyReviewed: false });
    reviewsApi.submit.mockResolvedValue({ success: true });
    renderReviews(patient);

    const submit = await screen.findByRole('button', { name: /Submit Review/i });
    fireEvent.click(screen.getByLabelText('4 stars'));
    fireEvent.change(screen.getByPlaceholderText(/Tell other patients/), { target: { value: 'Very kind' } });
    fireEvent.click(submit);

    await waitFor(() => expect(reviewsApi.submit).toHaveBeenCalled());
    expect(reviewsApi.submit.mock.calls[0][0]).toEqual({ doctorId: 1, rating: 4, comment: 'Very kind' });
    expect((await screen.findAllByText('Thank you! Your review has been posted.')).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.queryByRole('button', { name: /Submit Review/i })).toBeNull());
    expect(reviewsApi.eligibility).toHaveBeenCalledWith('1');
  });

  it('requires a star rating before submitting', async () => {
    reviewsApi.eligibility.mockResolvedValue({ success: true, canReview: true, hasCompleted: true, alreadyReviewed: false });
    renderReviews(patient);
    fireEvent.click(await screen.findByRole('button', { name: /Submit Review/i }));
    expect(await screen.findByText('Please select a star rating.')).toBeInTheDocument();
    expect(reviewsApi.submit).not.toHaveBeenCalled();
  });

  it('shows the server message when the review is rejected', async () => {
    reviewsApi.eligibility.mockResolvedValue({ success: true, canReview: true, hasCompleted: true, alreadyReviewed: false });
    reviewsApi.submit.mockRejectedValue({ response: { status: 409, data: { message: 'You have already reviewed this doctor.' } } });
    renderReviews(patient);
    fireEvent.click(await screen.findByLabelText('5 stars'));
    fireEvent.click(screen.getByRole('button', { name: /Submit Review/i }));
    expect(await screen.findByText('You have already reviewed this doctor.')).toBeInTheDocument();
  });

  it('tells an ineligible patient they can review after an appointment', async () => {
    reviewsApi.eligibility.mockResolvedValue({ success: true, canReview: false, hasCompleted: false, alreadyReviewed: false });
    renderReviews(patient);
    expect(await screen.findByText(/after completing an appointment/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Submit Review/i })).toBeNull();
  });

  it('tells a patient who already reviewed the doctor', async () => {
    reviewsApi.eligibility.mockResolvedValue({ success: true, canReview: false, hasCompleted: true, alreadyReviewed: true });
    renderReviews(patient);
    expect(await screen.findByText('You have already reviewed this doctor.')).toBeInTheDocument();
  });

  it('does not offer the review form to doctors', async () => {
    renderReviews({ role: 'doctor', user: { firstName: 'Doc' } });
    await screen.findByText(/Be the first to review/i);
    expect(reviewsApi.eligibility).not.toHaveBeenCalled();
  });
});
