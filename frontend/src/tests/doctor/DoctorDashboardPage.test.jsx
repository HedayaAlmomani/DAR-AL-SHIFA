import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import dayjs from 'dayjs';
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
      complete: vi.fn(), noShow: vi.fn(), profile: vi.fn(), appointments: vi.fn(),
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

// The doctor's appointment list feeds the practice statistics. Dates are relative to today and sent
// like the backend does (UTC midnight of the calendar day).
const onDay = (offset) => `${dayjs().add(offset, 'day').format('YYYY-MM-DD')}T00:00:00.000Z`;
const lastMonth = dayjs().subtract(1, 'month');
const lastMonthDay = `${lastMonth.format('YYYY-MM-DD')}T00:00:00.000Z`;
const appointmentList = {
  success: true,
  appointments: [
    { id: 21, patientId: 5, status: 'COMPLETED', date: onDay(0), payment: { amount: 3000, method: 'CASH', paidAt: dayjs().toISOString() } },
    { id: 22, patientId: 5, status: 'COMPLETED', date: lastMonthDay, payment: { amount: 2000, method: 'CASH', paidAt: lastMonth.toISOString() } },
    { id: 23, patientId: 6, status: 'COMPLETED', date: lastMonthDay, payment: null },
    { id: 24, patientId: 7, status: 'MISSED', date: lastMonthDay },
    { id: 25, patientId: 8, status: 'CANCELLED', date: onDay(0) },
    { id: 26, patientId: 9, status: 'CONFIRMED', date: onDay(1), repeatNoShow: true },
    { id: 27, patientId: 10, status: 'PENDING', date: onDay(2) },
    { id: 28, patientId: 11, status: 'CONFIRMED', date: onDay(-1) },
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
    doctorPortalApi.appointments.mockResolvedValue(appointmentList);
  });

  it('shows practice statistics computed from the appointment list', async () => {
    renderPage();

    expect(await screen.findByTestId('attendance-rate')).toHaveTextContent('75%');
    const earnings = screen.getByText('Earnings This Month').closest('.stat-card');
    expect(earnings.querySelector('.stat-card__value')).toHaveTextContent('Rs. 3,000.00');
    expect(within(earnings).getByText('Last month: Rs. 2,000.00')).toBeInTheDocument();

    const outcome = (key) => within(screen.getByTestId(`outcome-${key}`));
    expect(outcome('completed').getByText('3')).toBeInTheDocument();
    expect(outcome('booked').getByText('3')).toBeInTheDocument();
    expect(outcome('noShow').getByText('1')).toBeInTheDocument();
    expect(outcome('cancelled').getByText('1')).toBeInTheDocument();

    expect(screen.getByTestId('patients-seen')).toHaveTextContent('2');
    expect(screen.getByText('1 of 2 seen more than once')).toBeInTheDocument();

    // Bookings for the next 7 days, one column per day.
    const tomorrow = dayjs().add(1, 'day').format('dddd, D MMMM');
    expect(screen.getByRole('listitem', { name: `${tomorrow}: Booked 1` })).toBeInTheDocument();
    expect(screen.getByRole('listitem', { name: `${dayjs().format('dddd, D MMMM')}: Booked 0` })).toBeInTheDocument();
  });

  it('lists what needs attention and opens the related page', async () => {
    renderPage();
    const outcomeRow = await screen.findByRole('button', { name: /Past visits without an outcome/ });
    expect(outcomeRow).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: /Appointment requests to answer/ })).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: /repeated no-shows booked this week/ })).toHaveTextContent('1');
    fireEvent.click(outcomeRow);
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
  });

  it('shows a chart as a table on request', async () => {
    renderPage();
    const card = (await screen.findByText('Appointments per Month')).closest('.ant-card');
    fireEvent.click(await within(card).findByRole('button', { name: 'Show as table' }));
    const table = within(card).getByRole('table');
    expect(within(table).getByText('Month')).toBeInTheDocument();
    expect(within(table).getByText('Cancelled')).toBeInTheDocument();
    expect(within(table).getByText(dayjs().format('MMMM YYYY'))).toBeInTheDocument();
    fireEvent.click(within(card).getByRole('button', { name: 'Show as chart' }));
    expect(within(card).queryByRole('table')).toBeNull();
  });

  it('shows empty states and nothing to follow up without appointments', async () => {
    doctorPortalApi.dashboard.mockResolvedValue({ success: true, data: { stats: { today: 0, patients: 0, pending: 0 }, schedule: [] } });
    doctorPortalApi.appointments.mockResolvedValue({ success: true, appointments: [] });
    renderPage();
    expect(await screen.findByText('No appointments in the last 6 months')).toBeInTheDocument();
    expect(screen.getAllByText('No appointments yet')).toHaveLength(2);
    expect(screen.getByText('Nothing booked for the next 7 days')).toBeInTheDocument();
    expect(screen.getByText('No paid visits in the last 6 months')).toBeInTheDocument();
    expect(screen.getByText("You're all caught up")).toBeInTheDocument();
    expect(screen.getByText('No earnings last month')).toBeInTheDocument();
  });

  it('keeps the rest of the dashboard when the statistics fail to load', async () => {
    doctorPortalApi.appointments.mockRejectedValue({ response: { status: 500, data: { message: 'Internal server error' } } });
    renderPage();
    expect(await screen.findByText("Couldn't load your practice statistics.")).toBeInTheDocument();
    expect(screen.getByText('John Smith')).toBeInTheDocument();
    expect(screen.getByText('Earnings This Month').closest('.stat-card').querySelector('.stat-card__value')).toHaveTextContent('—');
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
