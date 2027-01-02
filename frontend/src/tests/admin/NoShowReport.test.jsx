import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import PatientManagementPage from '../../pages/admin/PatientManagementPage';
import { renderWithProviders } from '../renderWithProviders';
import { adminApi } from '../../services/admin';
import { noShowReport, setViewportWidth, superAdmin } from './adminTestUtils';

configure({ asyncUtilTimeout: 5000 });

vi.mock('../../services/admin', async (importOriginal) => {
  const actual = await importOriginal();
  const { mockAdminApi } = await import('./adminTestUtils');
  return { ...actual, adminApi: mockAdminApi() };
});

const patients = [
  { id: 3, name: 'John Doe', email: 'john.doe@email.com', phone: '+1-555-1001', status: 'ACTIVE', joined: '2026-06-01T10:00:00.000Z', noShowCount: 0, lastNoShowAt: null, repeatNoShow: false },
  { id: 4, name: 'Sarah Williams', email: 'sarah@email.com', phone: '+1-555-1002', status: 'SUSPENDED', joined: '2026-05-01T10:00:00.000Z', noShowCount: 3, lastNoShowAt: '2026-11-20T00:00:00.000Z', repeatNoShow: true },
  { id: 5, name: 'Robert Brown', email: 'robert@email.com', phone: '+1-555-1003', status: 'ACTIVE', joined: '2026-03-01T10:00:00.000Z', noShowCount: 1, lastNoShowAt: '2026-10-05T00:00:00.000Z', repeatNoShow: false },
];

const emptyReport = {
  success: true,
  threshold: 2,
  clinicId: null,
  summary: { totalNoShows: 0, patients: 0, repeatNoShows: 0 },
  patients: [],
  records: [],
};

const renderReport = (route = '/admin/patients?view=no-shows') =>
  renderWithProviders(<PatientManagementPage />, { route, session: superAdmin });

// Scoped queries: whole-document role queries are slow on antd's large DOM.
const statValue = (label) =>
  screen
    .getAllByText(label)
    .map((el) => el.closest('.stat-card'))
    .find(Boolean)
    .querySelector('.stat-card__value');
const recordRows = () => [...document.querySelectorAll('.ant-table-tbody tr.ant-table-row')];
const rowWith = (text) => screen.getByText(text).closest('tr');

describe('No-show report (Patient management, no-show tab)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setViewportWidth(1440);
    adminApi.patients.mockResolvedValue({ success: true, patients });
    adminApi.activityLogs.mockResolvedValue({ success: true, logs: [] });
    adminApi.noShows.mockResolvedValue(noShowReport);
  });

  it('shows the summary, the repeat no-show patients and every record', async () => {
    renderReport();
    expect(await screen.findByText('Follow-up visit')).toBeInTheDocument();
    expect(statValue('Total no-shows')).toHaveTextContent('4');
    expect(statValue('Patients with no-shows')).toHaveTextContent('2');
    expect(statValue('Repeat no-show patients')).toHaveTextContent('1');
    expect(screen.getByText(/Appointments your clinic's doctors marked as no-show/)).toBeInTheDocument();

    // Only repeat no-shows (2+) are listed, with their count and last no-show.
    const repeatList = screen.getByLabelText('Repeat no-show patients');
    expect(within(repeatList).getByText('Sarah Williams')).toBeInTheDocument();
    expect(within(repeatList).getByText('3 no-shows')).toBeInTheDocument();
    expect(within(repeatList).getByText('Last: 20 Nov 2026')).toBeInTheDocument();
    expect(within(repeatList).queryByText('Robert Brown')).not.toBeInTheDocument();

    // Records: newest first, with date, time, patient, doctor, specialisation and reason.
    const rows = recordRows();
    expect(rows).toHaveLength(4);
    const first = rows[0];
    expect(first).toHaveTextContent('20 Nov 2026');
    expect(within(first).getByText('09:00 AM')).toBeInTheDocument();
    expect(within(first).getByText('Sarah Williams')).toBeInTheDocument();
    expect(within(first).getByText('sarah@email.com')).toBeInTheDocument();
    expect(within(first).getByText('+1-555-1002')).toBeInTheDocument();
    expect(within(first).getByText('Dr. John Smith')).toBeInTheDocument();
    expect(within(first).getByText('Cardiology')).toBeInTheDocument();
    expect(within(first).getByText('Follow-up visit')).toBeInTheDocument();
    expect(within(rowWith('Chest pain')).getByText('02:30 PM')).toBeInTheDocument();
    // A record without a reason says so.
    expect(within(rows[3]).getByText('No reason given')).toBeInTheDocument();
    expect(adminApi.noShows).toHaveBeenCalledTimes(1);
  });

  it('flags the records of repeat no-show patients in red', async () => {
    renderReport();
    await screen.findByText('Follow-up visit');
    const flag = within(rowWith('Follow-up visit')).getByText('Repeat no-show').closest('.ant-tag');
    expect(flag).toHaveClass('ant-tag-red', 'ant-tag-solid');
    expect(within(rowWith('Chest pain')).getByText('Repeat no-show')).toBeInTheDocument();
    // Robert missed one appointment: no flag.
    expect(within(rowWith('Skin rash')).queryByText('Repeat no-show')).not.toBeInTheDocument();
  });

  it('searches the records by patient, doctor or reason', async () => {
    renderReport();
    await screen.findByText('Follow-up visit');
    const search = screen.getByPlaceholderText('Search by patient, doctor or reason...');

    fireEvent.change(search, { target: { value: 'dermatology' } });
    await waitFor(() => expect(recordRows()).toHaveLength(2));
    expect(screen.getByText('Skin rash')).toBeInTheDocument();
    expect(screen.queryByText('Follow-up visit')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'robert@' } });
    await waitFor(() => expect(recordRows()).toHaveLength(1));

    fireEvent.change(search, { target: { value: 'chest' } });
    await waitFor(() => expect(screen.queryByText('Skin rash')).not.toBeInTheDocument());
    expect(screen.getByText('Chest pain')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'nobody' } });
    expect(await screen.findByText('No no-show records match your search.')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Clear search').closest('button'));
    await waitFor(() => expect(recordRows()).toHaveLength(4));
  });

  it('shows an empty state when no no-shows are recorded', async () => {
    adminApi.noShows.mockResolvedValue(emptyReport);
    renderReport();
    expect(await screen.findByText('No no-shows recorded')).toBeInTheDocument();
    expect(screen.getByText('When a doctor marks a visit as a no-show, it will appear here.')).toBeInTheDocument();
    expect(statValue('Total no-shows')).toHaveTextContent('0');
    expect(statValue('Repeat no-show patients')).toHaveTextContent('0');
    // Super-admin (no clinic): the report covers every clinic.
    expect(screen.getByText(/across all clinics/)).toBeInTheDocument();
    expect(document.querySelector('.ant-table')).toBeNull();
  });

  it('reports a failed load and retries', async () => {
    adminApi.noShows.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Server error' } } });
    renderReport();
    expect(await screen.findByText("Couldn't load the no-show records")).toBeInTheDocument();
    expect(screen.getByText('Server error')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Try again').closest('button'));
    expect(await screen.findByText('Follow-up visit')).toBeInTheDocument();
    expect(adminApi.noShows).toHaveBeenCalledTimes(2);
  });

  it('loads when its tab is opened from the patients list', async () => {
    renderReport('/admin/patients');
    await screen.findByText('John Doe');
    expect(adminApi.noShows).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('No-show records').closest('[role="tab"]'));
    expect(await screen.findByText('Follow-up visit')).toBeInTheDocument();
    expect(adminApi.noShows).toHaveBeenCalledTimes(1);
  });

  it('opens a repeat no-show patient in the patients list', async () => {
    renderReport();
    await screen.findByText('Follow-up visit');
    const repeatList = screen.getByLabelText('Repeat no-show patients');
    fireEvent.click(within(repeatList).getByTitle('Show Sarah Williams in the patient list'));
    const search = await screen.findByPlaceholderText(/search patient/i);
    expect(search).toHaveValue('sarah@email.com');
    await waitFor(() => expect(screen.queryByText('John Doe')).not.toBeInTheDocument());
    expect(screen.getByText('Patient accounts').closest('[role="tab"]')).toHaveAttribute('aria-selected', 'true');
  });

  it('opens a patient from a record', async () => {
    renderReport();
    await screen.findByText('Skin rash');
    fireEvent.click(within(rowWith('Skin rash')).getByText('Robert Brown'));
    expect(await screen.findByPlaceholderText(/search patient/i)).toHaveValue('robert@email.com');
  });

  it('lists walk-in patients (no account) without a link to the patients list', async () => {
    const walkIn = { patientId: null, clinicPatientId: 9, patientKey: 'C9', walkIn: true };
    adminApi.noShows.mockResolvedValue({
      ...noShowReport,
      summary: { totalNoShows: 2, patients: 1, repeatNoShows: 1 },
      patients: [{ ...walkIn, name: 'Huda Saleh', email: null, phone: '+962795551234', status: null, noShowCount: 2, lastNoShowAt: '2026-11-20T00:00:00.000Z', repeatNoShow: true }],
      records: [
        { ...walkIn, appointmentId: 71, date: '2026-11-20T00:00:00.000Z', time: '09:00 AM', reason: 'Fever', markedAt: '2026-11-20T10:00:00.000Z', patientName: 'Huda Saleh', patientEmail: null, patientPhone: '+962795551234', doctorId: 2, doctorName: 'Dr. John Smith', specialisation: 'Cardiology' },
        { ...walkIn, appointmentId: 72, date: '2026-11-02T00:00:00.000Z', time: '10:00 AM', reason: 'Cough', markedAt: '2026-11-02T10:00:00.000Z', patientName: 'Huda Saleh', patientEmail: null, patientPhone: '+962795551234', doctorId: 2, doctorName: 'Dr. John Smith', specialisation: 'Cardiology' },
      ],
    });
    renderReport();
    const row = rowWith(await screen.findByText('Fever').then((el) => el.textContent));
    expect(within(row).getByText('Huda Saleh').closest('button')).toBeNull();
    expect(within(row).getByTestId('walk-in-tag')).toBeInTheDocument();
    // Both records belong to the same clinic file, so both carry the repeat flag.
    expect(within(row).getByText('Repeat no-show')).toBeInTheDocument();
    expect(within(rowWith('Cough')).getByText('Repeat no-show')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: /repeat/i });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).queryByRole('button')).toBeNull();
  });

  it('uses stacked cards on phones', async () => {
    setViewportWidth(375);
    renderReport();
    await screen.findByText('Follow-up visit');
    // The tab panel is labelled "No-show records" too: pick the card list itself.
    const list = document.querySelector('[role="list"][aria-label="No-show records"]');
    expect(document.querySelector('.ant-table')).toBeNull();
    expect(list.querySelectorAll(':scope > [role="listitem"]')).toHaveLength(4);
    const card = within(list).getByText('Follow-up visit').closest('[role="listitem"]');
    expect(within(card).getByText('Sarah Williams')).toBeInTheDocument();
    expect(within(card).getByText('Repeat no-show')).toBeInTheDocument();
    expect(within(card).getByText('No-Show')).toBeInTheDocument();
    expect(within(card).getByText('Dr. John Smith')).toBeInTheDocument();
    expect(within(card).getByText('09:00 AM')).toBeInTheDocument();
    setViewportWidth(1440);
  });
});
