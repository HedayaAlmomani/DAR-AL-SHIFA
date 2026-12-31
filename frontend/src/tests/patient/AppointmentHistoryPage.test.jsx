import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import AppointmentHistoryPage from '../../pages/patient/AppointmentHistoryPage';
import { patientApi } from '../../services/patient';
import { renderPatientPage } from './renderPatientPage';
import { apiError, cancelledWithNote, makeAppointment, pastCompleted, pastMissed, upcomingPending } from './fixtures';

vi.mock('../../services/patient', async () => {
  const actual = await vi.importActual('../../services/patient');
  return { ...actual, patientApi: { myAppointments: vi.fn(), paymentForAppointment: vi.fn() } };
});

// Raw rows of GET /payments/appointment/:id: an old online card payment and a payment taken at the clinic.
const payment = {
  id: 1, appointmentId: 6, amount: 2500, serviceFee: 500, total: 3000, cardLast4: '3456', cardName: 'John Doe',
  status: 'SUCCESS', paidAt: '2026-03-15T07:05:27.565Z', refundedAt: null,
};
const clinicPayment = {
  id: 4, appointmentId: 6, amount: 2500, serviceFee: 0, total: 2500, cardLast4: 'CARD', cardName: 'CLINIC',
  status: 'SUCCESS', paidAt: '2026-03-15T07:05:27.565Z', refundedAt: null,
};
// A cancelled visit on a past date plus one with a doctor note.
const cancelledPast = { ...cancelledWithNote, id: 8, doctorName: 'Dr. Priya Patel', date: '2025-01-05T00:00:00.000Z' };

const renderPage = () => renderPatientPage(<AppointmentHistoryPage />, { route: '/patient/appointment-history' });

const originalMatchMedia = window.matchMedia;
function useDesktopScreen() {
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
}

describe('AppointmentHistoryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    patientApi.myAppointments.mockResolvedValue({
      success: true,
      appointments: [upcomingPending, pastCompleted, cancelledPast, pastMissed],
    });
    patientApi.paymentForAppointment.mockRejectedValue(apiError(404, 'Payment not found'));
  });
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('lists only past, cancelled, completed and missed visits with a record count', async () => {
    renderPage();
    expect(await screen.findByText('Dr. Kaveesha Ekanayake')).toBeInTheDocument();
    expect(screen.getByText('Dr. Priya Patel')).toBeInTheDocument();
    expect(screen.getByText('Dr. John Smith')).toBeInTheDocument();
    // The future pending visit is not history.
    expect(screen.queryByText('Dr. Tharindu Herath')).not.toBeInTheDocument();
    expect(screen.getByText(/Showing 3 records/)).toBeInTheDocument();
  });

  it('flags the missed visit with a red No-Show tag and a summary', async () => {
    renderPage();
    await screen.findByText('Dr. John Smith');
    expect(screen.getByTestId('no-show-summary')).toHaveTextContent('You missed 1 appointment');
    const flags = screen.getAllByTestId('no-show-flag');
    expect(flags).toHaveLength(1);
    expect(flags[0]).toHaveTextContent('No-Show');
    expect(flags[0]).toHaveClass('ant-tag-red', 'ant-tag-solid');
    const item = screen.getByText('Dr. John Smith').closest('.history-item');
    expect(item).toHaveClass('history-item--no-show');
    expect(item).toHaveTextContent('You did not attend this appointment.');
  });

  it('shows no No-Show summary when every visit was attended', async () => {
    patientApi.myAppointments.mockResolvedValue({ success: true, appointments: [pastCompleted, cancelledPast] });
    renderPage();
    await screen.findByText('Dr. Kaveesha Ekanayake');
    expect(screen.queryByTestId('no-show-summary')).not.toBeInTheDocument();
    expect(screen.queryByTestId('no-show-flag')).not.toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    patientApi.myAppointments.mockResolvedValue({ success: true, appointments: [upcomingPending] });
    renderPage();
    expect(await screen.findByText('No appointment history found')).toBeInTheDocument();
    expect(screen.queryByText('Clear filters')).not.toBeInTheDocument();
  });

  it('shows an error state when loading fails', async () => {
    patientApi.myAppointments.mockRejectedValue(apiError(500, 'Internal server error'));
    renderPage();
    expect(await screen.findByText('Failed to load appointment history.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument();
  });

  it('filters by doctor name, offers to clear filters and resets', async () => {
    renderPage();
    await screen.findByText('Dr. Kaveesha Ekanayake');
    const search = screen.getByPlaceholderText('Search by doctor name...');

    fireEvent.change(search, { target: { value: 'kaveesha' } });
    expect(screen.getByText('Dr. Kaveesha Ekanayake')).toBeInTheDocument();
    expect(screen.queryByText('Dr. John Smith')).not.toBeInTheDocument();
    expect(screen.getByText(/Showing 1 record$/)).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'Nobody' } });
    expect(await screen.findByText('No appointment history found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Dr. John Smith')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'priya' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(await screen.findByText('Dr. Kaveesha Ekanayake')).toBeInTheDocument();
    expect(search).toHaveValue('');
  });

  it('pages through more than five records', async () => {
    const many = Array.from({ length: 7 }, (_, i) =>
      makeAppointment({ id: 100 + i, doctorName: `Dr. Person ${i}`, status: 'Completed', date: `2025-02-${String(10 + i).padStart(2, '0')}T00:00:00.000Z` })
    );
    patientApi.myAppointments.mockResolvedValue({ success: true, appointments: many });
    renderPage();
    // Newest first: 16th..12th on page one.
    expect(await screen.findByText('Dr. Person 6')).toBeInTheDocument();
    expect(screen.queryByText('Dr. Person 1')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Next Page'));
    expect(await screen.findByText('Dr. Person 1')).toBeInTheDocument();
    expect(screen.getByText('Dr. Person 0')).toBeInTheDocument();
  });

  it('opens the details with notes, timeline and an old online payment', async () => {
    patientApi.paymentForAppointment.mockResolvedValue({ success: true, payment });
    renderPage();
    fireEvent.click(await screen.findByText('Dr. Kaveesha Ekanayake'));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Appointment details')).toBeInTheDocument();
    expect(within(dialog).getByText('Patient needs follow-up in 2 weeks')).toBeInTheDocument();
    expect(within(dialog).getByText('Back pain')).toBeInTheDocument();
    expect(within(dialog).getByText('Booked')).toBeInTheDocument();
    expect(await within(dialog).findByText('Rs. 3,000.00')).toBeInTheDocument();
    expect(within(dialog).getByText('Online card')).toBeInTheDocument();
    expect(within(dialog).getByText('•••• 3456')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'INV-000001' })).toHaveAttribute('href', '/patient/billing/invoice/1');
    expect(patientApi.paymentForAppointment).toHaveBeenCalledWith(6);
  });

  it('shows a payment taken at the clinic with its method and no card details', async () => {
    patientApi.paymentForAppointment.mockResolvedValue({ success: true, payment: clinicPayment });
    renderPage();
    fireEvent.click(await screen.findByText('Dr. Kaveesha Ekanayake'));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Card at clinic')).toBeInTheDocument();
    expect(within(dialog).getByText('Rs. 2,500.00')).toBeInTheDocument();
    expect(within(dialog).queryByText(/••••/)).not.toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'INV-000004' })).toHaveAttribute('href', '/patient/billing/invoice/4');
  });

  it('explains when a visit was never paid and shows the doctor note', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('Dr. Priya Patel'));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('No payment recorded for this appointment')).toBeInTheDocument();
    expect(within(dialog).getByText('Visits are paid at the clinic, in cash or by card.')).toBeInTheDocument();
    expect(within(dialog).getByText('Doctor unavailable')).toBeInTheDocument();
    expect(within(dialog).getByText('No notes added for this appointment')).toBeInTheDocument();
  });

  it('offers a retry when the payment lookup fails for another reason', async () => {
    patientApi.paymentForAppointment.mockRejectedValue(apiError(500, 'Internal server error'));
    renderPage();
    fireEvent.click(await screen.findByText('Dr. John Smith'));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText("Couldn't load the payment details.")).toBeInTheDocument();
    patientApi.paymentForAppointment.mockResolvedValue({ success: true, payment: { ...payment, id: 2 } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Try again/ }));
    expect(await within(dialog).findByText('INV-000002')).toBeInTheDocument();
  });

  it('closes the details dialog', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('Dr. Kaveesha Ekanayake'));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1));
    await waitFor(() => expect(screen.queryByText('Appointment details')).not.toBeInTheDocument());
  });

  it('uses a table on wide screens and opens details from a row', async () => {
    useDesktopScreen();
    renderPage();
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(
      expect.arrayContaining(['Doctor', 'Date', 'Time', 'Status'])
    );
    expect(within(table).getByText('Dr. Kaveesha Ekanayake')).toBeInTheDocument();
    fireEvent.click(within(table).getByText('Dr. John Smith'));
    const dialog = await screen.findByRole('dialog');
    // The red flag, the notice and the timeline step where the visit was missed.
    expect(within(dialog).getByTestId('no-show-flag')).toHaveTextContent('No-Show');
    expect(within(dialog).getByTestId('no-show-notice')).toHaveTextContent('You did not attend this appointment.');
    expect(within(dialog).getAllByText('No-Show')).toHaveLength(3);
    expect(within(dialog).getByText('Headache')).toBeInTheDocument();
    expect(await within(dialog).findByText('No payment: you did not attend this visit.')).toBeInTheDocument();
    // The missed row is highlighted in the table.
    expect(within(table).getByText('Dr. John Smith').closest('tr')).toHaveClass('history-row--no-show');
  });
});
