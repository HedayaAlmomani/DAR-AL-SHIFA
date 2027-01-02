import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import dayjs from 'dayjs';
import AdminAppointmentsPage from '../../pages/admin/AdminAppointmentsPage';
import { renderWithProviders } from '../renderWithProviders';
import { adminApi } from '../../services/admin';
import { toLocalDateStr } from '../../utils/booking';
import { clinicAdmin, setViewportWidth, superAdmin } from './adminTestUtils';

vi.mock('../../services/admin', async (importOriginal) => {
  const actual = await importOriginal();
  const { mockAdminApi } = await import('./adminTestUtils');
  return { ...actual, adminApi: mockAdminApi() };
});

const TODAY = toLocalDateStr(dayjs());
const TOMORROW = toLocalDateStr(dayjs().add(1, 'day'));
const at = `${TODAY}T00:00:00.000Z`;

const appointments = [
  { id: 1, date: at, time: '09:00 AM', status: 'CONFIRMED', source: 'WALK_IN', walkIn: true, patientName: 'Huda Saleh', patientPhone: '+962795551234', doctorId: 5, doctorName: 'Dr. Khaled Mansour', specialisation: 'General Practice', reason: 'Fever' },
  { id: 2, date: at, time: '09:30 AM', status: 'PENDING', source: 'ONLINE', walkIn: false, patientName: 'Lina Saleh', patientPhone: '0790000001', doctorId: 5, doctorName: 'Dr. Khaled Mansour', specialisation: 'General Practice', reason: null },
  { id: 3, date: at, time: '10:00 AM', status: 'COMPLETED', source: 'ONLINE', walkIn: false, patientName: 'Omar Haddadin', patientPhone: '0790000002', doctorId: 6, doctorName: 'Dr. Rana Aziz', specialisation: 'Dermatology', reason: 'Rash' },
];

const doctors = [
  { id: 5, firstName: 'Khaled', lastName: 'Mansour', specialisation: 'General Practice', status: 'APPROVED', profileStatus: 'APPROVED' },
  { id: 6, firstName: 'Rana', lastName: 'Aziz', specialisation: 'Dermatology', status: 'APPROVED', profileStatus: 'PENDING_REVIEW' },
];

const renderPage = (session = clinicAdmin) =>
  renderWithProviders(<AdminAppointmentsPage />, { route: '/admin/appointments', session });
const lastFilters = () => adminApi.appointments.mock.calls.at(-1)[0];
const stat = (label) => screen.getByText(label, { selector: '.admin-appts__stat-label' }).closest('.admin-appts__stat');

describe('AdminAppointmentsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setViewportWidth(1440);
    adminApi.appointments.mockResolvedValue({ success: true, from: TODAY, to: TODAY, appointments });
    adminApi.doctorsByStatus.mockResolvedValue({ success: true, doctors });
    adminApi.walkInSlots.mockResolvedValue({ success: true, slots: ['11:00 AM'] });
  });

  it("lists today's appointments, online and walk-in, with a summary", async () => {
    renderPage();
    expect(await screen.findByText('Huda Saleh')).toBeInTheDocument();
    expect(lastFilters()).toEqual({ from: TODAY, to: TODAY, doctorId: undefined });
    expect(screen.getByText('Omar Haddadin')).toBeInTheDocument();

    const huda = screen.getByText('Huda Saleh').closest('tr');
    expect(within(huda).getAllByTestId('walk-in-tag').length).toBeGreaterThan(0);
    expect(within(screen.getByText('Lina Saleh').closest('tr')).getByText('Online')).toBeInTheDocument();

    expect(within(stat('Appointments')).getByText('3')).toBeInTheDocument();
    expect(within(stat('Walk-ins')).getByText('1')).toBeInTheDocument();
    expect(within(stat('To be seen')).getByText('2')).toBeInTheDocument();
    expect(within(stat('Completed')).getByText('1')).toBeInTheDocument();
  });

  it('filters by how the appointment was booked, and moves between days', async () => {
    renderPage();
    await screen.findByText('Huda Saleh');

    fireEvent.mouseDown(screen.getByLabelText('Booked'));
    fireEvent.click(await screen.findByTitle('Walk-in'));
    await waitFor(() => expect(screen.queryByText('Lina Saleh')).not.toBeInTheDocument());
    expect(screen.getByText('Huda Saleh')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Next day'));
    await waitFor(() => expect(lastFilters()).toEqual({ from: TOMORROW, to: TOMORROW, doctorId: undefined }));
  });

  it('opens the walk-in form with only the doctors patients can book', async () => {
    renderPage();
    await screen.findByText('Huda Saleh');
    fireEvent.click(screen.getByText('New appointment').closest('button'));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('New walk-in appointment')).toBeInTheDocument();
    fireEvent.mouseDown(within(dialog).getByLabelText('Doctor'));
    const list = await screen.findByRole('listbox');
    expect(within(list).queryByText(/Rana/)).not.toBeInTheDocument();
    await waitFor(() => expect(document.querySelectorAll('.ant-select-item-option').length).toBe(1));
  });

  it('opens the walk-in form on the day being viewed', async () => {
    renderPage();
    await screen.findByText('Huda Saleh');
    fireEvent.click(screen.getByLabelText('Next day'));
    await waitFor(() => expect(lastFilters().from).toBe(TOMORROW));
    fireEvent.click(screen.getByText('New appointment').closest('button'));

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(within(dialog).getByDisplayValue(TOMORROW)).toBeInTheDocument());
  });

  it('lets platform admins look but not book', async () => {
    renderPage(superAdmin);
    await screen.findByText('Huda Saleh');
    expect(screen.getByText('Only clinic admins can book walk-in appointments.')).toBeInTheDocument();
    expect(screen.queryByText('New appointment')).not.toBeInTheDocument();
  });
});
