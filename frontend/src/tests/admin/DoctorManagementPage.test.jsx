import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import DoctorManagementPage from '../../pages/admin/DoctorManagementPage';
import { renderWithProviders } from '../renderWithProviders';
import { adminApi } from '../../services/admin';
import { clinicAdmin, setViewportWidth } from './adminTestUtils';

// The suite runs alongside other heavy suites; give async queries more time.
configure({ asyncUtilTimeout: 5000 });

vi.mock('../../services/admin', async (importOriginal) => {
  const actual = await importOriginal();
  const { mockAdminApi } = await import('./adminTestUtils');
  return { ...actual, adminApi: mockAdminApi() };
});

const doctors = [
  { id: 1, clinicId: 1, firstName: 'John', lastName: 'Doe', email: 'john@example.com', phone: '+1-555-0001', specialisation: 'Cardiology', experience: '5 years', status: 'PENDING', profilePhoto: null, createdAt: '2026-06-01T10:00:00.000Z', clinic: { id: 1, name: 'Default Clinic' } },
  { id: 2, clinicId: 1, firstName: 'Jane', lastName: 'Smith', email: 'jane@example.com', phone: '+1-555-0002', specialisation: 'Neurology', experience: '8 years', status: 'APPROVED', profilePhoto: null, createdAt: '2026-05-01T10:00:00.000Z', clinic: { id: 1, name: 'Default Clinic' } },
  { id: 4, clinicId: 1, firstName: 'Sam', lastName: 'Lee', email: 'sam@example.com', phone: '', specialisation: 'Dermatology', experience: null, status: 'SUSPENDED', profilePhoto: null, createdAt: '2026-04-01T10:00:00.000Z', clinic: { id: 1, name: 'Default Clinic' } },
  { id: 5, clinicId: 1, firstName: 'Deleted', lastName: 'Doctor', email: 'deleted+doctor5@doctors.invalid', phone: '', specialisation: 'ENT', experience: null, status: 'SUSPENDED', profilePhoto: null, createdAt: '2026-03-01T10:00:00.000Z', clinic: { id: 1, name: 'Default Clinic' } },
];

const profiles = [
  { id: 3, clinicId: 1, firstName: 'Bob', lastName: 'Johnson', email: 'bob@example.com', phone: '+1-555-0003', specialisation: 'Orthopedics', experience: '3 years', profileStatus: 'PENDING_REVIEW', profilePhoto: null, bio: 'Experienced orthopedist', qualifications: 'MBBS', consultationFee: 2000, createdAt: '2026-06-01T10:00:00.000Z', updatedAt: '2026-06-02T10:00:00.000Z' },
];

const renderPage = (route = '/admin/doctors') =>
  renderWithProviders(<DoctorManagementPage />, { route, path: '/admin/doctors', session: clinicAdmin });

// The dialog (modal or drawer) showing this title. In jsdom closed dialogs linger
// mid-animation and every dialog shares the test id, so match by visible title.
const dialogWithTitle = async (title) => {
  const titles = await screen.findAllByText(title);
  return titles[titles.length - 1].closest('[role="dialog"]');
};
const confirmDialog = dialogWithTitle;
// Scoped queries: whole-document role queries are slow on antd's large DOM.
const segmented = (index = 0) => within(document.querySelectorAll('.ant-segmented')[index]);
const button = (text) => screen.getByText(text).closest('button');

describe('DoctorManagementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setViewportWidth(1440);
    adminApi.allDoctors.mockResolvedValue(doctors);
    adminApi.profiles.mockResolvedValue({ success: true, doctors: profiles });
    adminApi.doctorCounts.mockResolvedValue({ success: true, counts: { pending: 1, approved: 1, rejected: 0, pendingProfiles: 1 } });
    adminApi.updateDoctorStatus.mockResolvedValue({ success: true });
    adminApi.toggleDoctorSuspension.mockResolvedValue({ success: true, message: 'Doctor suspended successfully', status: 'SUSPENDED' });
    adminApi.deleteDoctor.mockResolvedValue({ success: true, message: 'Doctor deleted successfully' });
    adminApi.updateProfileStatus.mockResolvedValue({ success: true });
  });

  afterEach(() => setViewportWidth(1440));

  it('lists doctors of every status with stats, status tags and filter tabs', async () => {
    renderPage();
    expect(await screen.findByText('Dr. John Doe')).toBeInTheDocument();
    expect(screen.getByText('Doctor management', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('Dr. Jane Smith')).toBeInTheDocument();
    expect(screen.getByText('Total doctors')).toBeInTheDocument();
    expect(screen.getByText('Pending approval')).toBeInTheDocument();
    // Status tags from the shared StatusTag.
    const table = document.querySelector('.ant-table');
    expect(within(table).getAllByText('Pending').length).toBeGreaterThan(0);
    expect(within(table).getByText('Approved')).toBeInTheDocument();
    // Deleted (anonymized) doctors are marked and offer no account actions.
    expect(within(table).getByText('Deleted')).toBeInTheDocument();
    const deletedRow = screen.getByText('Dr. Deleted Doctor').closest('tr');
    expect(within(deletedRow).queryByRole('button', { name: 'Activate' })).not.toBeInTheDocument();
    expect(within(deletedRow).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    // Filter tabs of the original page.
    ['All', 'Pending', 'Active', 'Suspended', 'Rejected'].forEach((label) =>
      expect(screen.getAllByText(label).length).toBeGreaterThan(0)
    );
    expect(screen.getByText('Showing 4 records')).toBeInTheDocument();
  });

  it('shows the right actions for each status', async () => {
    renderPage();
    const pendingRow = (await screen.findByText('Dr. John Doe')).closest('tr');
    expect(within(pendingRow).getByRole('button', { name: 'Approve' })).toBeInTheDocument();
    expect(within(pendingRow).getByRole('button', { name: 'Reject' })).toBeInTheDocument();
    const approvedRow = screen.getByText('Dr. Jane Smith').closest('tr');
    expect(within(approvedRow).getByRole('button', { name: 'Suspend' })).toBeInTheDocument();
    expect(within(approvedRow).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
    const suspendedRow = screen.getByText('Dr. Sam Lee').closest('tr');
    expect(within(suspendedRow).getByRole('button', { name: 'Activate' })).toBeInTheDocument();
  });

  it('filters by search text and by status tab', async () => {
    renderPage();
    await screen.findByText('Dr. John Doe');
    fireEvent.change(screen.getByPlaceholderText(/search by name/i), { target: { value: 'neuro' } });
    expect(screen.queryByText('Dr. John Doe')).not.toBeInTheDocument();
    expect(screen.getByText('Dr. Jane Smith')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/search by name/i), { target: { value: '' } });
    fireEvent.click(segmented().getByRole('radio', { name: /Pending/ }));
    await waitFor(() => expect(screen.queryByText('Dr. Jane Smith')).not.toBeInTheDocument());
    expect(screen.getByText('Dr. John Doe')).toBeInTheDocument();
  });

  it('shows an empty state with a way to clear the filters', async () => {
    renderPage('/admin/doctors?status=rejected');
    expect(await screen.findByText('No doctors match your search or filter.')).toBeInTheDocument();
    fireEvent.click(button('Clear filters'));
    expect(await screen.findByText('Dr. John Doe')).toBeInTheDocument();
  });

  it('approves a pending doctor after confirmation', async () => {
    renderPage();
    const row = (await screen.findByText('Dr. John Doe')).closest('tr');
    fireEvent.click(within(row).getByRole('button', { name: 'Approve' }));
    const dialog = await confirmDialog('Approve Dr. John Doe?');
    expect(within(dialog).getByText(/able to sign in, complete their profile/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(adminApi.updateDoctorStatus).toHaveBeenCalledWith(1, 'APPROVED'));
    expect(await screen.findByText('Dr. John Doe has been approved.')).toBeInTheDocument();
    // Every admin query is refreshed afterwards.
    await waitFor(() => expect(adminApi.allDoctors).toHaveBeenCalledTimes(2));
  });

  // Row action -> confirmation -> the endpoint the original page used.
  const runAction = async (doctorName, action, title) => {
    renderPage();
    const row = (await screen.findByText(doctorName)).closest('tr');
    fireEvent.click(within(row).getByRole('button', { name: action }));
    fireEvent.click(within(await confirmDialog(title)).getByRole('button', { name: action }));
  };

  it('rejects a registration', async () => {
    await runAction('Dr. John Doe', 'Reject', "Reject Dr. John Doe's registration?");
    await waitFor(() => expect(adminApi.updateDoctorStatus).toHaveBeenCalledWith(1, 'REJECTED'));
    expect(await screen.findByText("Dr. John Doe's registration was rejected.")).toBeInTheDocument();
  });

  it('suspends an active doctor', async () => {
    await runAction('Dr. Jane Smith', 'Suspend', 'Suspend Dr. Jane Smith?');
    await waitFor(() => expect(adminApi.toggleDoctorSuspension).toHaveBeenCalledWith(2));
    expect(await screen.findByText('Dr. Jane Smith has been suspended.')).toBeInTheDocument();
  });

  it('activates a suspended doctor', async () => {
    await runAction('Dr. Sam Lee', 'Activate', 'Activate Dr. Sam Lee?');
    await waitFor(() => expect(adminApi.updateDoctorStatus).toHaveBeenCalledWith(4, 'APPROVED'));
  });

  it('deletes a doctor', async () => {
    await runAction('Dr. Jane Smith', 'Delete', 'Permanently delete Dr. Jane Smith?');
    await waitFor(() => expect(adminApi.deleteDoctor).toHaveBeenCalledWith(2));
    expect(await screen.findByText('Dr. Jane Smith has been deleted.')).toBeInTheDocument();
  });

  it('does nothing when the confirmation is cancelled and reports failures', async () => {
    adminApi.deleteDoctor.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Server error' } } });
    renderPage();
    const row = (await screen.findByText('Dr. Jane Smith')).closest('tr');

    fireEvent.click(within(row).getByRole('button', { name: 'Suspend' }));
    fireEvent.click(within(await confirmDialog('Suspend Dr. Jane Smith?')).getByRole('button', { name: 'Cancel' }));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(adminApi.toggleDoctorSuspension).not.toHaveBeenCalled();

    fireEvent.click(within(row).getByRole('button', { name: 'Delete' }));
    const dialog = await confirmDialog('Permanently delete Dr. Jane Smith?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Server error')).toBeInTheDocument();
  });

  it('opens the doctor detail drawer', async () => {
    renderPage();
    const row = (await screen.findByText('Dr. Jane Smith')).closest('tr');
    fireEvent.click(within(row).getByRole('button', { name: 'View details' }));
    const drawer = await dialogWithTitle('Doctor details');
    expect(within(drawer).getByText('+1-555-0002')).toBeInTheDocument();
    expect(within(drawer).getByRole('button', { name: /Suspend/ })).toBeInTheDocument();
  });

  it('shows an error with retry when the doctors cannot be loaded', async () => {
    adminApi.allDoctors.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Server error' } } });
    renderPage();
    expect(await screen.findByText('Failed to load doctors')).toBeInTheDocument();
    fireEvent.click(button('Try again'));
    expect(await screen.findByText('Dr. John Doe')).toBeInTheDocument();
  });

  describe('profile approvals', () => {
    it('lists submitted profiles and approves one from the review drawer', async () => {
      renderPage();
      await screen.findByText('Dr. John Doe');
      // The banner points to the waiting profile.
      expect(screen.getByText('1 doctor profile is waiting for review')).toBeInTheDocument();
      fireEvent.click(screen.getByText('Profile approvals'));

      expect(await screen.findByText('Dr. Bob Johnson')).toBeInTheDocument();
      expect(adminApi.profiles).toHaveBeenCalledWith('PENDING_REVIEW');
      fireEvent.click(button('View profile'));

      const drawer = await dialogWithTitle('Profile review');
      expect(within(drawer).getByText('Experienced orthopedist')).toBeInTheDocument();
      expect(within(drawer).getByText('MBBS')).toBeInTheDocument();

      fireEvent.click(within(drawer).getByRole('button', { name: /Approve profile/ }));
      const dialog = await confirmDialog("Approve Dr. Bob Johnson's profile?");
      fireEvent.click(within(dialog).getByRole('button', { name: 'Approve profile' }));
      await waitFor(() => expect(adminApi.updateProfileStatus).toHaveBeenCalledWith(3, 'APPROVED'));
      expect(await screen.findByText("Dr. Bob Johnson's profile is now live.")).toBeInTheDocument();
    });

    it('rejects a profile and switches profile tabs', async () => {
      renderPage('/admin/doctors?view=profiles');
      fireEvent.click((await screen.findByText('View profile')).closest('button'));
      const drawer = await dialogWithTitle('Profile review');
      fireEvent.click(within(drawer).getByRole('button', { name: /Reject profile/ }));
      fireEvent.click(within(await confirmDialog("Reject Dr. Bob Johnson's profile?")).getByRole('button', { name: 'Reject profile' }));
      await waitFor(() => expect(adminApi.updateProfileStatus).toHaveBeenCalledWith(3, 'REJECTED'));

      adminApi.profiles.mockResolvedValue({ success: true, doctors: [] });
      fireEvent.click(segmented().getByRole('radio', { name: 'Approved' }));
      await waitFor(() => expect(adminApi.profiles).toHaveBeenCalledWith('APPROVED'));
      expect(await screen.findByText('No approved profiles found.')).toBeInTheDocument();
    });

    it('closes the review drawer', async () => {
      renderPage('/admin/doctors?view=profiles');
      fireEvent.click((await screen.findByText('View profile')).closest('button'));
      const drawer = await dialogWithTitle('Profile review');
      fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(drawer.closest('.ant-drawer')).not.toHaveClass('ant-drawer-open'));
    });
  });

  it('shows stacked cards with labelled actions on phones', async () => {
    setViewportWidth(375);
    renderPage();
    const list = await screen.findByLabelText('Doctor accounts');
    expect(document.querySelector('.ant-table')).toBeNull();
    const card = within(list).getByText('Dr. John Doe').closest('[role="listitem"]');
    fireEvent.click(within(card).getByRole('button', { name: /Approve/ }));
    fireEvent.click(within(await confirmDialog('Approve Dr. John Doe?')).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(adminApi.updateDoctorStatus).toHaveBeenCalledWith(1, 'APPROVED'));
  });
});
