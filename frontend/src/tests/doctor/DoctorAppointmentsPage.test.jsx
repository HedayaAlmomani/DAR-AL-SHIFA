import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import dayjs from 'dayjs';
import { renderWithProviders } from '../renderWithProviders';
import DoctorAppointmentsPage from '../../pages/doctor/DoctorAppointmentsPage';
import { doctorPortalApi } from '../../services/doctorPortal';
import { toLocalDateStr } from '../../utils/booking';
import { expectModalClosed } from './helpers';

vi.mock('../../services/doctorPortal', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    doctorPortalApi: { appointments: vi.fn(), updateStatus: vi.fn(), complete: vi.fn(), noShow: vi.fn(), profile: vi.fn() },
  };
});

const session = { role: 'doctor', user: { id: 2, firstName: 'Arjun', lastName: 'Kumar' } };
const day = (offset) => `${toLocalDateStr(dayjs().add(offset, 'day'))}T00:00:00.000Z`;

const appointments = [
  { id: 1, patientName: 'John Smith', patientPhone: '0771234567', date: day(5), time: '09:00 AM', reason: 'General checkup', notes: null, status: 'PENDING', rejectionReason: null },
  { id: 2, patientId: 22, patientName: 'Jane Doe', patientPhone: '0770000000', date: day(0), time: '10:00 AM', reason: 'Follow up', notes: 'Bring reports', status: 'CONFIRMED', rejectionReason: null, noShowCount: 1, repeatNoShow: false },
  { id: 5, patientName: 'Ali Hassan', patientPhone: null, date: day(3), time: '11:30 AM', reason: 'Back pain', notes: null, status: 'PAID', rejectionReason: null },
  { id: 3, patientName: 'Mark Lee', patientPhone: null, date: day(-2), time: '11:00 AM', reason: 'Chest pain', notes: null, status: 'CANCELLED', rejectionReason: 'Doctor unavailable on this day' },
  { id: 4, patientName: 'Sara Kim', patientPhone: null, date: day(-7), time: '02:00 PM', reason: 'Skin rash', notes: null, status: 'COMPLETED', rejectionReason: null, payment: { amount: 1500, method: 'CASH' } },
  { id: 6, patientId: 66, patientName: 'Omar Said', patientPhone: null, date: day(-3), time: '09:30 AM', reason: 'Flu', notes: null, status: 'MISSED', rejectionReason: null, noShowCount: 2, repeatNoShow: true, lastNoShowAt: day(-3) },
];

const renderPage = (list = appointments) => {
  doctorPortalApi.appointments.mockResolvedValue({ success: true, appointments: list });
  return renderWithProviders(<DoctorAppointmentsPage />, { route: '/doctor/appointments', session });
};

const openTab = (name) => fireEvent.click(screen.getByRole('tab', { name }));

describe('DoctorAppointmentsPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists pending requests first with tab counts', async () => {
    renderPage();
    expect(await screen.findByText('John Smith')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'My Appointments' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Pending Requests/ })).toHaveTextContent('1');
    expect(screen.getByRole('tab', { name: /Confirmed/ })).toHaveTextContent('2');
    expect(screen.getByText('Reason: General checkup')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Accept/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Decline/ })).toBeInTheDocument();
    expect(screen.queryByText('Jane Doe')).toBeNull();
  });

  it('accepts a pending request with the original payload', async () => {
    doctorPortalApi.updateStatus.mockResolvedValue({ success: true });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Accept/ }));
    await waitFor(() => expect(doctorPortalApi.updateStatus).toHaveBeenCalledWith(1, { status: 'CONFIRMED' }));
    expect(await screen.findByText('Appointment confirmed')).toBeInTheDocument();
  });

  it('requires a reason before rejecting and sends it to the API', async () => {
    doctorPortalApi.updateStatus.mockResolvedValue({ success: true });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Decline/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Reject Appointment')).toBeInTheDocument();
    expect(within(dialog).getByText('John Smith')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit Rejection' }));
    expect(await within(dialog).findByText('Please provide a reason for rejection.')).toBeInTheDocument();
    expect(doctorPortalApi.updateStatus).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByPlaceholderText(/Doctor unavailable/), { target: { value: 'Not available on this day' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit Rejection' }));
    await waitFor(() =>
      expect(doctorPortalApi.updateStatus).toHaveBeenCalledWith(1, { status: 'CANCELLED', rejectionReason: 'Not available on this day' })
    );
    expect(await screen.findByText('Appointment declined')).toBeInTheDocument();
    await expectModalClosed('Reject Appointment');
  });

  it('closes the reject modal on cancel', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Decline/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await expectModalClosed('Reject Appointment');
    expect(doctorPortalApi.updateStatus).not.toHaveBeenCalled();
  });

  it('completes today\'s visit with the clinic payment method, and not future ones', async () => {
    doctorPortalApi.profile.mockResolvedValue({ success: true, doctor: { consultationFee: 2500 } });
    doctorPortalApi.complete.mockResolvedValue({ success: true, payment: { amount: 2500, method: 'CARD' } });
    renderPage();
    await screen.findByText('John Smith');
    openTab(/Confirmed/);

    expect(await screen.findByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('Ali Hassan')).toBeInTheDocument();
    // No online payment: confirmed visits are paid at the clinic.
    expect(screen.getByText('Pay at clinic')).toBeInTheDocument();
    expect(screen.getByText('Online card')).toBeInTheDocument();
    expect(screen.queryByText('Unpaid')).toBeNull();
    expect(screen.getByText('Today')).toBeInTheDocument();
    expect(screen.getByText('Notes: Bring reports')).toBeInTheDocument();
    expect(screen.getByText('1 no-show')).toBeInTheDocument();

    const buttons = screen.getAllByRole('button', { name: /Mark as Completed/ });
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).not.toBeDisabled(); // today
    expect(buttons[1]).toBeDisabled(); // in three days
    const noShows = screen.getAllByRole('button', { name: /No-Show/ });
    expect(noShows[0]).not.toBeDisabled();
    expect(noShows[1]).toBeDisabled();

    fireEvent.click(buttons[0]);
    const dialog = (await screen.findByText('Complete visit')).closest('.ant-modal');
    expect(within(dialog).getByText('Confirm that the patient attended and paid at the clinic.')).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByTestId('visit-fee')).toHaveTextContent('Rs. 2,500.00'));
    fireEvent.click(within(dialog).getByText('Card at clinic'));
    fireEvent.click(within(dialog).getByRole('button', { name: /Mark as Completed/ }));
    await waitFor(() => expect(doctorPortalApi.complete).toHaveBeenCalledWith(2, 'CARD'));
    expect(await screen.findByText('Visit completed. Rs. 2,500.00 received (Card at clinic).')).toBeInTheDocument();
    await expectModalClosed('Complete visit');
  });

  it('defaults the clinic payment to cash', async () => {
    doctorPortalApi.profile.mockResolvedValue({ success: true, doctor: { consultationFee: 2500 } });
    doctorPortalApi.complete.mockResolvedValue({ success: true, payment: { amount: 2500, method: 'CASH' } });
    renderPage();
    await screen.findByText('John Smith');
    openTab(/Confirmed/);
    fireEvent.click((await screen.findAllByRole('button', { name: /Mark as Completed/ }))[0]);
    const dialog = (await screen.findByText('Complete visit')).closest('.ant-modal');
    fireEvent.click(within(dialog).getByRole('button', { name: /Mark as Completed/ }));
    await waitFor(() => expect(doctorPortalApi.complete).toHaveBeenCalledWith(2, 'CASH'));
  });

  it('marks a patient as a no-show after confirmation and warns about repeat no-shows', async () => {
    doctorPortalApi.noShow.mockResolvedValue({ success: true, noShowCount: 2, repeatNoShow: true });
    renderPage();
    await screen.findByText('John Smith');
    openTab(/Confirmed/);
    fireEvent.click((await screen.findAllByRole('button', { name: /No-Show/ }))[0]);
    expect((await screen.findAllByText('Mark as no-show?')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Jane Doe did not come to the appointment/).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Mark No-Show' }).length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByRole('button', { name: 'Mark No-Show' }).at(-1));
    await waitFor(() => expect(doctorPortalApi.noShow).toHaveBeenCalledWith(2));
    expect(await screen.findByText('Jane Doe marked as a no-show')).toBeInTheDocument();
    expect(await screen.findByText('Jane Doe has now missed 2 appointments.')).toBeInTheDocument();
  });

  it('lists no-shows in their own tab with a red repeat flag', async () => {
    renderPage();
    await screen.findByText('John Smith');
    openTab(/No-Show/);
    expect(await screen.findByText('Omar Said')).toBeInTheDocument();
    expect(screen.getByText('The patient did not attend this appointment.')).toBeInTheDocument();
    expect(screen.getByText('Repeat no-show · 2')).toBeInTheDocument();
    expect(screen.getByTestId('no-show-flag')).toHaveClass('ant-tag-red');
    expect(screen.queryByRole('button', { name: /Mark as Completed/ })).toBeNull();
  });

  it('shows completed and cancelled appointments in their own tabs', async () => {
    renderPage();
    await screen.findByText('John Smith');
    openTab(/Completed/);
    expect(await screen.findByText('Sara Kim')).toBeInTheDocument();
    expect(screen.getByText('Cash at clinic · Rs. 1,500.00')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mark as Completed/ })).toBeNull();
    openTab(/Cancelled/);
    expect(await screen.findByText('Mark Lee')).toBeInTheDocument();
    expect(screen.getByText('Reason for rejection: Doctor unavailable on this day')).toBeInTheDocument();
  });

  it('filters by search text', async () => {
    renderPage();
    await screen.findByText('John Smith');
    openTab(/Confirmed/);
    fireEvent.change(screen.getByPlaceholderText(/Search patient/), { target: { value: 'jane' } });
    await waitFor(() => expect(screen.queryByText('Ali Hassan')).toBeNull());
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Search patient/), { target: { value: 'nobody' } });
    expect(await screen.findByText('No appointments match your search or dates.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Ali Hassan')).toBeInTheDocument();
  });

  it('shows empty states per tab', async () => {
    renderPage([]);
    expect(await screen.findByText('No Pending Requests')).toBeInTheDocument();
    openTab(/Confirmed/);
    expect(await screen.findByText('No Confirmed Appointments')).toBeInTheDocument();
  });

  it('marks walk-ins and updates their no-show count by patient file, not by account', async () => {
    const walkIns = [
      { id: 7, patientId: null, clinicPatientId: 9, patientKey: 'C9', walkIn: true, patientName: 'Huda Saleh', patientPhone: '+962795551234', date: day(0), time: '09:00 AM', reason: 'Fever', notes: null, status: 'CONFIRMED', noShowCount: 0 },
      { id: 8, patientId: null, clinicPatientId: 9, patientKey: 'C9', walkIn: true, patientName: 'Huda Saleh', patientPhone: '+962795551234', date: day(4), time: '09:00 AM', reason: null, notes: null, status: 'CONFIRMED', noShowCount: 0 },
      { id: 9, patientId: null, clinicPatientId: 10, patientKey: 'C10', walkIn: true, patientName: 'Sami Odeh', patientPhone: '0790000000', date: day(4), time: '10:00 AM', reason: null, notes: null, status: 'CONFIRMED', noShowCount: 0 },
    ];
    doctorPortalApi.noShow.mockResolvedValue({ success: true, noShowCount: 1, repeatNoShow: false });
    renderPage(walkIns);
    await screen.findByText('No Pending Requests');
    // Keep the page's own update on screen: the refresh after the change never answers.
    doctorPortalApi.appointments.mockReturnValue(new Promise(() => {}));
    openTab(/Confirmed/);
    expect((await screen.findAllByTestId('walk-in-tag')).length).toBe(3);
    expect(screen.getByRole('button', { name: /New appointment/ })).toBeInTheDocument();

    fireEvent.click((await screen.findAllByRole('button', { name: /No-Show/ }))[0]);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Mark No-Show' }).length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByRole('button', { name: 'Mark No-Show' }).at(-1));
    await waitFor(() => expect(doctorPortalApi.noShow).toHaveBeenCalledWith(7));
    // Huda's other visit now shows her no-show; Sami, another walk-in with no account either, does not.
    await waitFor(() => expect(screen.getAllByTestId('no-show-flag').length).toBe(1));
    expect(within(screen.getByTestId('no-show-flag').closest('.appts__patient')).getByText('Huda Saleh')).toBeInTheDocument();
  });

  it('shows an error when appointments fail to load', async () => {
    doctorPortalApi.appointments.mockRejectedValue(new Error('Network Error'));
    renderWithProviders(<DoctorAppointmentsPage />, { route: '/doctor/appointments', session });
    expect(await screen.findByText('Failed to load appointments.')).toBeInTheDocument();
  });

  describe('on wide screens', () => {
    const original = window.matchMedia;
    beforeEach(() => {
      window.matchMedia = (query) => ({
        matches: /min-width/.test(query),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      });
    });
    afterEach(() => {
      window.matchMedia = original;
    });

    it('renders a table with the actions', async () => {
      doctorPortalApi.updateStatus.mockResolvedValue({ success: true });
      renderPage();
      const table = await screen.findByRole('table');
      expect(within(table).getByText('John Smith')).toBeInTheDocument();
      expect(screen.getAllByText('Date & time').length).toBeGreaterThan(0);
      fireEvent.click(within(table).getByRole('button', { name: /Accept/ }));
      await waitFor(() => expect(doctorPortalApi.updateStatus).toHaveBeenCalledWith(1, { status: 'CONFIRMED' }));
    });
  });
});
