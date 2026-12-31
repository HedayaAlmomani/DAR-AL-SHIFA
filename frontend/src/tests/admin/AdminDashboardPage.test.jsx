import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor } from '@testing-library/react';
import AdminDashboardPage from '../../pages/admin/AdminDashboardPage';
import { renderWithProviders } from '../renderWithProviders';
import { adminApi } from '../../services/admin';
import { clinicAdmin, noShowReport, setViewportWidth } from './adminTestUtils';

const noRepeatNoShows = { ...noShowReport, summary: { totalNoShows: 1, patients: 1, repeatNoShows: 0 } };

configure({ asyncUtilTimeout: 5000 });

vi.mock('../../services/admin', async (importOriginal) => {
  const actual = await importOriginal();
  const { mockAdminApi } = await import('./adminTestUtils');
  return { ...actual, adminApi: mockAdminApi() };
});

const recent = [
  { id: 1, actorType: 'ADMIN', actorName: 'clinic.admin@dams.com', action: 'DOCTOR_SUSPENDED', targetType: 'Doctor', targetId: 2, details: 'Dr. John Smith was suspended', createdAt: '2026-06-01T10:00:00.000Z' },
];

const renderPage = () =>
  renderWithProviders(<AdminDashboardPage />, { route: '/admin/dashboard', session: clinicAdmin });

describe('AdminDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setViewportWidth(1440);
    adminApi.doctorCounts.mockResolvedValue({ success: true, counts: { pending: 2, approved: 7, rejected: 1, pendingProfiles: 3 } });
    adminApi.auditLogs.mockResolvedValue({ success: true, logs: recent });
    adminApi.noShows.mockResolvedValue(noRepeatNoShows);
  });

  it('shows the doctor counts, highlights pending work and greets the admin', async () => {
    renderPage();
    expect(await screen.findByText('2 doctor registrations are awaiting approval')).toBeInTheDocument();
    expect(screen.getByText('3 submitted profiles are waiting for review')).toBeInTheDocument();
    expect(screen.getByText('Hi, Clinic. Here is what needs your attention today.')).toBeInTheDocument();
    expect(screen.getByText('Pending account requests')).toBeInTheDocument();
    expect(screen.getByText('Pending profile reviews')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.getByText('Clinic administrator')).toBeInTheDocument();
    expect(adminApi.doctorCounts).toHaveBeenCalledTimes(1);
  });

  it('shows recent audit activity', async () => {
    renderPage();
    expect(await screen.findByText('Doctor suspended')).toBeInTheDocument();
    expect(screen.getByText('Dr. John Smith was suspended')).toBeInTheDocument();
    expect(adminApi.auditLogs).toHaveBeenCalledWith(expect.objectContaining({ take: 6 }));
  });

  it('tells the admin when nothing is waiting', async () => {
    adminApi.doctorCounts.mockResolvedValue({ success: true, counts: { pending: 0, approved: 3, rejected: 0, pendingProfiles: 0 } });
    adminApi.auditLogs.mockResolvedValue({ success: true, logs: [] });
    renderPage();
    expect(await screen.findByText("You're all caught up")).toBeInTheDocument();
    expect(screen.queryByText('New')).not.toBeInTheDocument();
    expect(await screen.findByText('No activity recorded yet.')).toBeInTheDocument();
  });

  it('opens doctor management from a stat card', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('Pending account requests'));
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
  });

  it('opens the audit logs', async () => {
    renderPage();
    fireEvent.click((await screen.findByText('Audit logs', { selector: 'button span' })).closest('button'));
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
  });

  it('flags repeat no-show patients and links to the no-show report', async () => {
    adminApi.doctorCounts.mockResolvedValue({ success: true, counts: { pending: 0, approved: 3, rejected: 0, pendingProfiles: 0 } });
    adminApi.noShows.mockResolvedValue({ ...noShowReport, summary: { totalNoShows: 7, patients: 3, repeatNoShows: 2 } });
    renderPage();
    expect(await screen.findByText('2 patients repeatedly miss appointments')).toBeInTheDocument();
    expect(screen.getByText('They have 2 or more no-shows recorded. Review their history in Patient management.')).toBeInTheDocument();
    expect(screen.queryByText("You're all caught up")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Review no-shows').closest('button'));
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
  });

  it('shows no no-show task when nobody repeatedly misses appointments or the report fails', async () => {
    adminApi.noShows.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Server error' } } });
    renderPage();
    expect(await screen.findByText('2 doctor registrations are awaiting approval')).toBeInTheDocument();
    await waitFor(() => expect(adminApi.noShows).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/repeatedly miss/)).not.toBeInTheDocument();
    expect(screen.queryByText('Review no-shows')).not.toBeInTheDocument();
  });

  it('reports a failed count request with retry', async () => {
    adminApi.doctorCounts.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Server error' } } });
    renderPage();
    expect(await screen.findByText("Couldn't load the doctor counts")).toBeInTheDocument();
    fireEvent.click(screen.getByText('Try again').closest('button'));
    expect(await screen.findByText('2 doctor registrations are awaiting approval')).toBeInTheDocument();
  });
});
