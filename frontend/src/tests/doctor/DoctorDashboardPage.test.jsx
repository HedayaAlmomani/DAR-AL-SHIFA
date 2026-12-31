import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import './helpers';
import { renderWithProviders } from '../renderWithProviders';
import DoctorDashboardPage from '../../pages/doctor/DoctorDashboardPage';
import { doctorPortalApi } from '../../services/doctorPortal';

vi.mock('../../services/doctorPortal', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    doctorPortalApi: {
      dashboard: vi.fn(), reviews: vi.fn(), patientNotes: vi.fn(), saveNotes: vi.fn(),
      complete: vi.fn(), noShow: vi.fn(), profile: vi.fn(),
    },
  };
});

const session = { role: 'doctor', user: { id: 7, firstName: 'Arjun', lastName: 'Kumar' } };

const dashboard = {
  success: true,
  data: {
    stats: { today: 3, patients: 12, pending: 2 },
    schedule: [
      // The backend re-formats "10:00 AM" into "10:00 AM AM"; the page must show a clean time.
      { id: 11, patientId: 5, name: 'John Smith', time: '10:00 AM AM', reason: 'Checkup', notes: null, status: 'Confirmed', noShowCount: 2, repeatNoShow: true },
      { id: 12, patientId: 6, name: 'Jane Doe', time: '9:00 AM', reason: 'Follow up', notes: 'Stable, continue meds', status: 'Pending' },
    ],
  },
};

const reviews = {
  success: true,
  averageRating: 4.5,
  reviewCount: 2,
  reviews: [
    { id: 1, rating: 5, comment: 'Great doctor', createdAt: '2026-06-01T00:00:00.000Z', patientName: 'Jane D.' },
    { id: 2, rating: 4, comment: '', createdAt: '2026-06-02T00:00:00.000Z', patientName: 'Omar K.' },
  ],
};

const renderPage = (opts = {}) =>
  renderWithProviders(<DoctorDashboardPage />, { route: '/doctor/dashboard', session, ...opts });

describe('DoctorDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    doctorPortalApi.dashboard.mockResolvedValue(dashboard);
    doctorPortalApi.reviews.mockResolvedValue(reviews);
    doctorPortalApi.patientNotes.mockResolvedValue({ success: true, notes: [] });
  });

  it('shows the stats and today\'s schedule from the nested data object', async () => {
    renderPage();

    expect(await screen.findByText('John Smith')).toBeInTheDocument();
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    const statValue = (label) => screen.getByText(label).closest('.stat-card').querySelector('.stat-card__value');
    expect(statValue("Today's Appointments")).toHaveTextContent('3');
    expect(statValue('Total Patients Served')).toHaveTextContent('12');
    expect(statValue('Pending Requests')).toHaveTextContent('2');
    expect(screen.getByText(/You have 2 appointment requests waiting/)).toBeInTheDocument();
    expect(screen.getByText(/Dr\. Arjun Kumar/)).toBeInTheDocument();
    // Clean times, sorted by time of day.
    expect(screen.getAllByText('10:00 AM').length).toBeGreaterThan(0);
    expect(screen.queryByText(/AM AM/)).toBeNull();
    const names = screen.getAllByText(/^(John Smith|Jane Doe)$/).map((n) => n.textContent);
    expect(names.indexOf('Jane Doe')).toBeLessThan(names.indexOf('John Smith'));
    expect(screen.queryByText(/undefined/)).toBeNull();
  });

  it('shows an empty state when nothing is scheduled today', async () => {
    doctorPortalApi.dashboard.mockResolvedValue({ success: true, data: { stats: { today: 0, patients: 0, pending: 0 }, schedule: [] } });
    renderPage();
    expect(await screen.findByText('No appointments scheduled for today')).toBeInTheDocument();
    expect(screen.getByText(/No appointment requests are waiting/)).toBeInTheDocument();
  });

  it('shows an error with a working retry', async () => {
    doctorPortalApi.dashboard.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Internal server error' } } });
    renderPage();
    expect(await screen.findByText('Failed to load dashboard data. Please refresh.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(doctorPortalApi.dashboard).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('John Smith')).toBeInTheDocument();
  });

  it('opens the notes modal with history and saves the session notes', async () => {
    doctorPortalApi.patientNotes.mockResolvedValue({
      success: true,
      notes: [{ id: 3, date: 'Nov 2, 2026', time: '09:00 AM', reason: 'Chest pain', summary: 'ECG normal' }],
      noShowCount: 3,
      repeatNoShow: true,
    });
    doctorPortalApi.saveNotes.mockResolvedValue({ success: true });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Add notes/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Patient Notes - John Smith')).toBeInTheDocument();
    expect(await within(dialog).findByText('ECG normal')).toBeInTheDocument();
    expect(doctorPortalApi.patientNotes).toHaveBeenCalledWith(5);
    // The patient's no-show record is visible while writing notes.
    expect(await within(dialog).findByText('Repeat no-show · 3')).toBeInTheDocument();

    const save = within(dialog).getByRole('button', { name: 'Save changes' });
    expect(save).toBeDisabled();
    fireEvent.change(within(dialog).getByPlaceholderText(/clinical observations/), { target: { value: 'BP 120/80' } });
    fireEvent.click(save);

    await waitFor(() => expect(doctorPortalApi.saveNotes).toHaveBeenCalledWith(11, 'BP 120/80'));
    expect(await screen.findByText('Notes saved')).toBeInTheDocument();
    await waitFor(() => expect(doctorPortalApi.dashboard).toHaveBeenCalledTimes(2));
  });

  it('pre-fills existing notes when viewing them', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /View notes/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByPlaceholderText(/clinical observations/)).toHaveValue('Stable, continue meds');
    expect(doctorPortalApi.patientNotes).toHaveBeenCalledWith(6);
    expect(await within(dialog).findByText('No previous notes found')).toBeInTheDocument();
  });

  it('shows the doctor\'s rating summary and reviews', async () => {
    renderPage();
    expect(await screen.findByText('Great doctor')).toBeInTheDocument();
    expect(screen.getByText('Jane D.')).toBeInTheDocument();
    expect(screen.getByTestId('rating-average')).toHaveTextContent('4.5');
    expect(doctorPortalApi.reviews).toHaveBeenCalledWith(7);
  });

  it('shows the empty rating state and skips the request without a doctor id', async () => {
    doctorPortalApi.reviews.mockResolvedValue({ success: true, averageRating: 0, reviewCount: 0, reviews: [] });
    renderPage({ session: { role: 'doctor', user: { firstName: 'Arjun', lastName: 'Kumar' } } });
    expect(await screen.findByText('No reviews yet.')).toBeInTheDocument();
    expect(screen.getByTestId('rating-average')).toHaveTextContent('—');
    expect(doctorPortalApi.reviews).not.toHaveBeenCalled();
  });

  it('flags repeat no-show patients and records the visit outcome from today\'s schedule', async () => {
    doctorPortalApi.noShow.mockResolvedValue({ success: true, noShowCount: 3, repeatNoShow: true });
    renderPage();
    expect(await screen.findByText('Repeat no-show · 2')).toBeInTheDocument();
    // Only the confirmed visit has outcome actions; the pending request does not.
    expect(screen.getAllByRole('button', { name: /Mark as Completed/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /No-Show/ }));
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Mark No-Show' }).length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByRole('button', { name: 'Mark No-Show' }).at(-1));
    await waitFor(() => expect(doctorPortalApi.noShow).toHaveBeenCalledWith(11));
    await waitFor(() => expect(doctorPortalApi.dashboard).toHaveBeenCalledTimes(2));
  });

  it('completes a visit from the dashboard', async () => {
    doctorPortalApi.profile.mockResolvedValue({ success: true, doctor: { consultationFee: 1800 } });
    doctorPortalApi.complete.mockResolvedValue({ success: true, payment: { amount: 1800, method: 'CASH' } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Mark as Completed/ }));
    const dialog = (await screen.findByText('Complete visit')).closest('.ant-modal');
    await waitFor(() => expect(within(dialog).getByTestId('visit-fee')).toHaveTextContent('Rs. 1,800.00'));
    fireEvent.click(within(dialog).getByRole('button', { name: /Mark as Completed/ }));
    await waitFor(() => expect(doctorPortalApi.complete).toHaveBeenCalledWith(11, 'CASH'));
  });

  it('navigates to the appointments page from the stat cards', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('Pending Requests'));
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
  });
});
