import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import PatientManagementPage from '../../pages/admin/PatientManagementPage';
import { renderWithProviders } from '../renderWithProviders';
import { adminApi } from '../../services/admin';
import { clinicAdmin, noShowReport, setViewportWidth, superAdmin } from './adminTestUtils';

configure({ asyncUtilTimeout: 5000 });

vi.mock('../../services/admin', async (importOriginal) => {
  const actual = await importOriginal();
  const { mockAdminApi } = await import('./adminTestUtils');
  return { ...actual, adminApi: mockAdminApi() };
});

const noShows = (noShowCount, lastNoShowAt = null) => ({ noShowCount, lastNoShowAt, repeatNoShow: noShowCount >= 2 });
const patients = [
  { id: 3, name: 'John Doe', email: 'john.doe@email.com', phone: '+1-555-1001', status: 'ACTIVE', joined: '2026-06-01T10:00:00.000Z', ...noShows(0) },
  { id: 4, name: 'Sarah Williams', email: 'sarah@email.com', phone: '+1-555-1002', status: 'SUSPENDED', joined: '2026-05-01T10:00:00.000Z', ...noShows(3, '2026-11-20T00:00:00.000Z') },
  { id: 5, name: 'Robert Brown', email: 'robert@email.com', phone: '+1-555-1003', status: 'ACTIVE', joined: '2026-03-01T10:00:00.000Z', ...noShows(1, '2026-10-05T00:00:00.000Z') },
  { id: 7, name: 'Deleted User', email: 'deleted+patient7@patients.invalid', phone: '', status: 'DELETED', joined: '2026-04-01T10:00:00.000Z', ...noShows(0) },
];

const logs = [
  { id: 11, action: 'John Doe was suspended', target: 'Patient #3', adminName: 'admin@dams.com', createdAt: '2026-06-03T10:00:00.000Z' },
];

const renderPage = (session = superAdmin) =>
  renderWithProviders(<PatientManagementPage />, { route: '/admin/patients', session });

// Closed dialogs linger mid-animation in jsdom and share the test id: match by visible title.
const confirmDialog = async (title) => {
  const titles = await screen.findAllByText(title);
  return titles[titles.length - 1].closest('[role="dialog"]');
};
const rowOf = (name) => screen.getByText(name).closest('tr');
// Scoped queries: whole-document role queries are slow on antd's large DOM.
const button = (text) => screen.getByText(text).closest('button');
const tableRows = () => [...document.querySelectorAll('.ant-table-tbody tr.ant-table-row')];

describe('PatientManagementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setViewportWidth(1440);
    adminApi.patients.mockResolvedValue({ success: true, patients });
    adminApi.activityLogs.mockResolvedValue({ success: true, logs });
    adminApi.togglePatientSuspension.mockResolvedValue({ success: true, message: 'Patient suspended successfully', status: 'SUSPENDED' });
    adminApi.deletePatient.mockResolvedValue({ success: true, message: 'Patient deleted successfully' });
    adminApi.noShows.mockResolvedValue(noShowReport);
  });

  it('shows patients, stats and the activity log', async () => {
    renderPage();
    expect(await screen.findByText('John Doe')).toBeInTheDocument();
    expect(screen.getByText('Patient management', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('Total patients')).toBeInTheDocument();
    expect(screen.getByText('Active patients')).toBeInTheDocument();
    expect(screen.getByText('john.doe@email.com')).toBeInTheDocument();
    expect(within(rowOf('Sarah Williams')).getByText('Suspended')).toBeInTheDocument();
    // Deleted (anonymized) accounts have no actions.
    expect(within(rowOf('Deleted User')).getByText('Deleted')).toBeInTheDocument();
    expect(within(rowOf('Deleted User')).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(await screen.findByText('John Doe was suspended')).toBeInTheDocument();
    expect(screen.getByText(/Patient #3/)).toBeInTheDocument();
  });

  it('filters while typing, by status, and resets', async () => {
    renderPage();
    await screen.findByText('John Doe');
    const search = screen.getByPlaceholderText(/search patient/i);
    fireEvent.change(search, { target: { value: 'sarah@' } });
    expect(screen.queryByText('John Doe')).not.toBeInTheDocument();
    expect(screen.getByText('Sarah Williams')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'nobody' } });
    expect(screen.getByText('No patients match your search or filter.')).toBeInTheDocument();

    fireEvent.click(button('Reset'));
    expect(await screen.findByText('John Doe')).toBeInTheDocument();
    await waitFor(() => expect(adminApi.patients).toHaveBeenCalledTimes(2));

    fireEvent.click(within(document.querySelector('.ant-segmented')).getByRole('radio', { name: /Suspended/ }));
    await waitFor(() => expect(screen.queryByText('John Doe')).not.toBeInTheDocument());
    expect(screen.getByText('Sarah Williams')).toBeInTheDocument();
  });

  it('shows each patient’s no-shows with a red flag for repeat no-shows', async () => {
    renderPage();
    await screen.findByText('John Doe');
    const sarah = rowOf('Sarah Williams');
    expect(within(sarah).getByText('3 no-shows').closest('.ant-tag')).toHaveClass('ant-tag-red');
    const flag = within(sarah).getByText('Repeat no-show').closest('.ant-tag');
    expect(flag).toHaveClass('ant-tag-red', 'ant-tag-solid');
    expect(within(sarah).getByText('Last: 20 Nov 2026')).toBeInTheDocument();

    const robert = rowOf('Robert Brown');
    expect(within(robert).getByText('1 no-show').closest('.ant-tag')).toHaveClass('ant-tag-orange');
    expect(within(robert).queryByText('Repeat no-show')).not.toBeInTheDocument();
    expect(within(rowOf('John Doe')).getByText('None')).toBeInTheDocument();

    // The no-show tab shows how many patients are repeat no-shows; its report loads only when opened.
    expect(screen.getByText('No-show records').closest('[role="tab"]')).toHaveTextContent('No-show records1');
    expect(adminApi.noShows).not.toHaveBeenCalled();
  });

  it('filters by no-show history, most no-shows first, and resets', async () => {
    renderPage();
    await screen.findByText('John Doe');
    const filter = screen.getByLabelText('Filter by no-shows');
    fireEvent.click(within(filter).getByRole('radio', { name: /Has no-shows/ }));
    await waitFor(() => expect(screen.queryByText('John Doe')).not.toBeInTheDocument());
    expect(tableRows().map((r) => within(r).getByText(/Sarah Williams|Robert Brown/).textContent)).toEqual([
      'Sarah Williams',
      'Robert Brown',
    ]);

    fireEvent.click(within(filter).getByRole('radio', { name: /Repeat no-shows \(2\+\)/ }));
    await waitFor(() => expect(screen.queryByText('Robert Brown')).not.toBeInTheDocument());
    expect(screen.getByText('Sarah Williams')).toBeInTheDocument();

    // Combined with the status filter.
    fireEvent.click(within(document.querySelector('.ant-segmented')).getByRole('radio', { name: /Active/ }));
    expect(await screen.findByText('No patients match your search or filter.')).toBeInTheDocument();

    fireEvent.click(button('Reset'));
    expect(await screen.findByText('John Doe')).toBeInTheDocument();
    expect(screen.getByText('Robert Brown')).toBeInTheDocument();
  });

  it('sorts patients by no-shows', async () => {
    renderPage();
    await screen.findByText('John Doe');
    expect(within(tableRows()[0]).getByText('John Doe')).toBeInTheDocument();
    const header = () => [...document.querySelectorAll('.ant-table-thead th')].find((th) => th.textContent === 'No-shows');
    fireEvent.click(header());
    await waitFor(() => expect(within(tableRows()[0]).getByText('Sarah Williams')).toBeInTheDocument());
    expect(within(tableRows()[1]).getByText('Robert Brown')).toBeInTheDocument();
    fireEvent.click(header());
    await waitFor(() => expect(within(tableRows()[3]).getByText('Sarah Williams')).toBeInTheDocument());
  });

  it('shows the no-show warning in the drawer and opens the patient’s records', async () => {
    renderPage();
    await screen.findByText('John Doe');
    fireEvent.click(within(rowOf('Sarah Williams')).getByRole('button', { name: 'View details' }));
    const drawer = await confirmDialog('Patient details');
    expect(within(drawer).getByText('This patient repeatedly misses appointments')).toBeInTheDocument();
    expect(within(drawer).getByText(/^3 no-shows recorded/)).toBeInTheDocument();
    expect(within(drawer).getByText('Repeat no-show')).toBeInTheDocument();
    fireEvent.click(within(drawer).getByText('View no-show records').closest('button'));

    // The report opens, searched to this patient.
    const search = await screen.findByPlaceholderText('Search by patient, doctor or reason...');
    expect(search).toHaveValue('sarah@email.com');
    expect(adminApi.noShows).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Follow-up visit')).toBeInTheDocument();
    expect(screen.queryByText('Skin rash')).not.toBeInTheDocument();
  });

  it('offers no record link for patients without no-shows', async () => {
    renderPage();
    await screen.findByText('John Doe');
    fireEvent.click(within(rowOf('John Doe')).getByRole('button', { name: 'View details' }));
    const drawer = await confirmDialog('Patient details');
    expect(within(drawer).getByText('None')).toBeInTheDocument();
    expect(within(drawer).queryByText('View no-show records')).not.toBeInTheDocument();
    expect(within(drawer).queryByText('This patient repeatedly misses appointments')).not.toBeInTheDocument();
  });

  it('suspends and reactivates patients after confirmation', async () => {
    renderPage();
    await screen.findByText('John Doe');
    fireEvent.click(within(rowOf('John Doe')).getByRole('button', { name: 'Suspend' }));
    const dialog = await confirmDialog('Suspend John Doe?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Suspend' }));
    await waitFor(() => expect(adminApi.togglePatientSuspension).toHaveBeenCalledWith(3));
    expect(await screen.findByText('John Doe has been suspended.')).toBeInTheDocument();
    // Patients and the activity log are refreshed.
    await waitFor(() => expect(adminApi.activityLogs).toHaveBeenCalledTimes(2));

    fireEvent.click(within(rowOf('Sarah Williams')).getByRole('button', { name: 'Activate' }));
    fireEvent.click(within(await confirmDialog('Activate Sarah Williams?')).getByRole('button', { name: 'Activate' }));
    await waitFor(() => expect(adminApi.togglePatientSuspension).toHaveBeenCalledWith(4));
  });

  it('deletes a patient after confirmation', async () => {
    renderPage();
    await screen.findByText('John Doe');
    fireEvent.click(within(rowOf('John Doe')).getByRole('button', { name: 'Delete' }));
    const dialog = await confirmDialog('Permanently delete John Doe?');
    expect(within(dialog).getByText(/Medical and payment records are kept/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(adminApi.deletePatient).toHaveBeenCalledWith(3));
    expect(await screen.findByText('John Doe has been deleted.')).toBeInTheDocument();
  });

  it('disables patient actions for clinic admins and explains why', async () => {
    renderPage(clinicAdmin);
    await screen.findByText('John Doe');
    expect(screen.getByText('Patient accounts are managed by platform administrators')).toBeInTheDocument();
    expect(within(rowOf('John Doe')).getByRole('button', { name: 'Suspend' })).toBeDisabled();
    expect(within(rowOf('John Doe')).getByRole('button', { name: 'Delete' })).toBeDisabled();
    // Viewing details is still allowed.
    expect(within(rowOf('John Doe')).getByRole('button', { name: 'View details' })).toBeEnabled();
  });

  it('shows a clear message when the server refuses (403) for an admin of unknown scope', async () => {
    adminApi.togglePatientSuspension.mockRejectedValueOnce({
      response: { status: 403, data: { message: 'Access denied. Platform administrators only.' } },
    });
    renderPage({ role: 'admin', user: { id: 9, firstName: 'Someone' } });
    await screen.findByText('John Doe');
    fireEvent.click(within(rowOf('John Doe')).getByRole('button', { name: 'Suspend' }));
    fireEvent.click(within(await confirmDialog('Suspend John Doe?')).getByRole('button', { name: 'Suspend' }));
    expect(await screen.findByText('Only platform administrators can manage patient accounts.')).toBeInTheDocument();
  });

  it('opens the patient drawer with details and actions', async () => {
    renderPage();
    await screen.findByText('John Doe');
    fireEvent.click(within(rowOf('John Doe')).getByRole('button', { name: 'View details' }));
    const drawer = await confirmDialog('Patient details');
    expect(within(drawer).getByText('+1-555-1001')).toBeInTheDocument();
    expect(within(drawer).getByText('#3')).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole('button', { name: /Delete/ }));
    fireEvent.click(within(await confirmDialog('Permanently delete John Doe?')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(adminApi.deletePatient).toHaveBeenCalledWith(3));
  });

  it('shows empty and error states', async () => {
    adminApi.patients.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Server error' } } });
    adminApi.activityLogs.mockResolvedValue({ success: true, logs: [] });
    renderPage();
    expect(await screen.findByText('Failed to load patients')).toBeInTheDocument();
    expect(await screen.findByText('No actions yet')).toBeInTheDocument();
    adminApi.patients.mockResolvedValue({ success: true, patients: [] });
    fireEvent.click(button('Try again'));
    expect(await screen.findByText('No patients found')).toBeInTheDocument();
  });

  it('paginates long lists', async () => {
    const many = Array.from({ length: 14 }, (_, i) => ({
      id: 100 + i,
      name: `Patient ${String(i + 1).padStart(2, '0')}`,
      email: `p${i}@mail.com`,
      phone: '',
      status: 'ACTIVE',
      joined: '2026-06-01T10:00:00.000Z',
    }));
    adminApi.patients.mockResolvedValue({ success: true, patients: many });
    renderPage();
    expect(await screen.findByText('Patient 01')).toBeInTheDocument();
    expect(screen.queryByText('Patient 11')).not.toBeInTheDocument();
    expect(screen.getByText('Showing 14 records')).toBeInTheDocument();
    fireEvent.click(document.querySelector('.ant-pagination-item-2 a'));
    expect(await screen.findByText('Patient 11')).toBeInTheDocument();
    expect(screen.queryByText('Patient 01')).not.toBeInTheDocument();
  });

  it('uses stacked cards on phones', async () => {
    setViewportWidth(375);
    renderPage();
    const list = await screen.findByLabelText('Patients');
    expect(document.querySelector('.ant-table')).toBeNull();
    expect(within(list).getByText('john.doe@email.com')).toBeInTheDocument();
    // No-shows on the cards, with the red flag next to the repeat no-show's name.
    const sarah = within(list).getByText('Sarah Williams').closest('[role="listitem"]');
    expect(within(sarah).getByText('Repeat no-show')).toBeInTheDocument();
    expect(within(sarah).getByText('3 no-shows')).toBeInTheDocument();
    expect(within(sarah).getByText('Last: 20 Nov 2026')).toBeInTheDocument();
    const robert = within(list).getByText('Robert Brown').closest('[role="listitem"]');
    expect(within(robert).getByText('1 no-show')).toBeInTheDocument();
    expect(within(robert).queryByText('Repeat no-show')).not.toBeInTheDocument();
    setViewportWidth(1440);
  });
});
