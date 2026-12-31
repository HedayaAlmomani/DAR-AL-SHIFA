import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import BillingPage from '../../pages/patient/BillingPage';
import { renderWithProviders } from '../renderWithProviders';
import { paymentsApi } from '../../services/payments';
import { finishModalAnimations, makeClinicPayment, makePayment, mockDesktopScreen, patientSession, rs } from './testUtils';

vi.mock('../../services/payments', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    paymentsApi: { listMine: vi.fn(), refund: vi.fn(), myAppointments: vi.fn(), outstanding: vi.fn() },
  };
});

// GET /appointments/outstanding: confirmed visits still to be paid at the clinic.
const dueVisit = (overrides = {}) => ({
  id: 3, doctorName: 'Dr. John Smith', specialisation: 'Cardiology', consultationFee: 150, totalAmount: 150,
  date: '2026-12-31T00:00:00.000Z', time: '03:00 PM', status: 'CONFIRMED', payAtClinic: true, daysUntilVisit: 9,
  ...overrides,
});

const payments = [
  makePayment({ id: 1, appointmentId: 575 }),
  makePayment({ id: 2, appointmentId: 576, date: '2026-04-20T00:00:00.000Z', time: '04:00 PM', paidAt: '2026-04-18T08:00:00.000Z' }),
];

const renderPage = () =>
  renderWithProviders(<BillingPage />, { route: '/patient/billing', session: patientSession });

const openRefundFor = async (index = 0) => {
  const buttons = await screen.findAllByRole('button', { name: /Cancel & refund/ });
  fireEvent.click(buttons[index]);
  return screen.findByText('Cancel & refund payment?');
};

describe('BillingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    paymentsApi.listMine.mockResolvedValue({ payments });
    paymentsApi.myAppointments.mockResolvedValue({
      appointments: [{ id: 575, status: 'Paid' }, { id: 576, status: 'Paid' }],
    });
    paymentsApi.outstanding.mockResolvedValue({ payAtClinic: true, totalOutstanding: 0, unpaidAppointments: [] });
  });

  it('explains that visits are paid at the clinic', async () => {
    renderPage();
    expect(screen.getByText('Payment: at the clinic (cash or card)')).toBeInTheDocument();
    expect(await screen.findByText('INV-000001')).toBeInTheDocument();
    expect(await screen.findByText('Nothing to pay right now')).toBeInTheDocument();
    expect(screen.queryByTestId('due-at-visits')).not.toBeInTheDocument();
  });

  it('shows a loading skeleton first', () => {
    paymentsApi.listMine.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(document.querySelector('.ant-skeleton')).toBeInTheDocument();
  });

  it('shows the empty state with a call to action', async () => {
    paymentsApi.listMine.mockResolvedValue({ payments: [] });
    renderPage();
    expect(await screen.findByText('No payments made yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Go to my appointments' }));
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
  });

  it('lists payments with invoice numbers, doctor, specialisation and totals including the service fee', async () => {
    renderPage();
    expect(await screen.findByText('INV-000001')).toBeInTheDocument();
    expect(screen.getByText('INV-000002')).toBeInTheDocument();
    expect(screen.getAllByText('Dr. Kaveesha Ekanayake').length).toBe(2);
    expect(screen.getAllByText('Radiology').length).toBe(2);
    expect(within(screen.getByTestId('payment-card-1')).getByText(rs(3000))).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /View invoice/ })).toHaveLength(2);
  });

  it('computes legacy totals as amount + Rs. 500 when the backend stored no total', async () => {
    paymentsApi.listMine.mockResolvedValue({ payments: [makePayment({ total: 0, serviceFee: 0, amount: 1000 })] });
    renderPage();
    expect(await within(await screen.findByTestId('payment-card-1')).findByText(rs(1500))).toBeInTheDocument();
  });

  it('summarises total paid, refunded and the number of payments', async () => {
    paymentsApi.listMine.mockResolvedValue({
      payments: [...payments, makePayment({ id: 3, appointmentId: 577, status: 'REFUNDED', total: 1700, amount: 1200, refundedAt: '2026-04-19T10:00:00.000Z' })],
    });
    paymentsApi.outstanding.mockResolvedValue({ payAtClinic: true, totalOutstanding: 150, unpaidAppointments: [dueVisit()] });
    renderPage();
    expect(await screen.findByText(rs(6000))).toBeInTheDocument();
    expect(screen.getByText('Successful payments: 2')).toBeInTheDocument();
    expect(screen.getAllByText(rs(1700)).length).toBeGreaterThan(0);
    expect(screen.getByText('Refunds: 1')).toBeInTheDocument();
    expect(await screen.findByText('Visits to pay at the clinic: 1')).toBeInTheDocument();
  });

  it('lists the amounts due at the next visits with "pay at clinic" and no pay action', async () => {
    paymentsApi.outstanding.mockResolvedValue({
      payAtClinic: true,
      totalOutstanding: 250,
      unpaidAppointments: [
        dueVisit(),
        dueVisit({ id: 5, doctorName: 'Dr. Michael Johnson', consultationFee: 100, totalAmount: 100, daysUntilVisit: 0 }),
        dueVisit({ id: 6, doctorName: 'Dr. Priya Patel', consultationFee: 120, totalAmount: 120, daysUntilVisit: 1 }),
      ],
    });
    renderPage();
    const due = await screen.findByTestId('due-at-visits');
    expect(within(due).getByText('Due at your next visits')).toBeInTheDocument();
    expect(within(due).getByText(/Pay these at the clinic, in cash or by card/)).toBeInTheDocument();
    expect(within(due).getByText('In 9 days')).toBeInTheDocument();
    expect(within(due).getByText('Today')).toBeInTheDocument();
    expect(within(due).getByText('Tomorrow')).toBeInTheDocument();
    expect(within(due).getAllByText('Pay at clinic')).toHaveLength(3);
    expect(within(due).getByText(rs(150))).toBeInTheDocument();
    expect(within(due).getByText(rs(250))).toBeInTheDocument();
    // Nothing is paid online any more.
    expect(screen.queryByRole('button', { name: /pay now|^pay /i })).not.toBeInTheDocument();
    expect(screen.queryByText('Awaiting payment')).not.toBeInTheDocument();
  });

  it('shows the payment method: clinic payments without card details, online ones with the card', async () => {
    paymentsApi.listMine.mockResolvedValue({
      payments: [
        makeClinicPayment({ id: 1, appointmentId: 575 }),
        makeClinicPayment({ id: 2, appointmentId: 576, method: 'CARD' }),
        makePayment({ id: 3, appointmentId: 577 }),
      ],
    });
    paymentsApi.myAppointments.mockResolvedValue({
      appointments: [{ id: 575, status: 'Completed' }, { id: 576, status: 'Completed' }, { id: 577, status: 'Paid' }],
    });
    renderPage();
    const cash = await screen.findByTestId('payment-card-1');
    expect(within(cash).getByText('Cash at clinic')).toBeInTheDocument();
    expect(within(cash).queryByText(/••••/)).not.toBeInTheDocument();
    expect(within(cash).getByText(rs(2500))).toBeInTheDocument();
    expect(within(screen.getByTestId('payment-card-2')).getByText('Card at clinic')).toBeInTheDocument();
    const online = screen.getByTestId('payment-card-3');
    expect(within(online).getByText('Online card')).toBeInTheDocument();
    expect(within(online).getByText('•••• 3456')).toBeInTheDocument();
  });

  it('offers a refund only for online card payments', async () => {
    paymentsApi.listMine.mockResolvedValue({
      payments: [makeClinicPayment({ id: 1, appointmentId: 575 }), makePayment({ id: 2, appointmentId: 576 })],
    });
    paymentsApi.myAppointments.mockResolvedValue({ appointments: [{ id: 575, status: 'Completed' }, { id: 576, status: 'Paid' }] });
    renderPage();
    const clinic = await screen.findByTestId('payment-card-1');
    expect(within(clinic).queryByRole('button', { name: /Cancel & refund/ })).not.toBeInTheDocument();
    expect(within(clinic).getByRole('button', { name: /View invoice/ })).toBeInTheDocument();
    expect(within(screen.getByTestId('payment-card-2')).getByRole('button', { name: /Cancel & refund/ })).toBeEnabled();
  });

  it('opens and closes the refund confirmation', async () => {
    renderPage();
    await openRefundFor(0);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('INV-000001')).toBeInTheDocument();
    expect(within(dialog).getByText(rs(3000))).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'No, keep payment' }));
    await waitFor(() => {
      finishModalAnimations();
      expect(screen.queryByText('Cancel & refund payment?')).not.toBeInTheDocument();
    });
    expect(paymentsApi.refund).not.toHaveBeenCalled();
  });

  it('refunds the payment after confirmation and refreshes billing data', async () => {
    paymentsApi.refund.mockResolvedValue({ success: true, message: 'Payment refunded and appointment cancelled successfully' });
    const { queryClient } = renderPage();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    await openRefundFor(0);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, cancel & refund' }));
    expect(await screen.findByText('Refund successful!')).toBeInTheDocument();
    expect(paymentsApi.refund).toHaveBeenCalledWith(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['payments'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['patient'] });
  });

  it('keeps the dialog open with the server message when the refund fails', async () => {
    paymentsApi.refund.mockRejectedValue({ response: { status: 400, data: { message: 'This payment has already been refunded' } } });
    renderPage();
    await openRefundFor(0);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, cancel & refund' }));
    expect(await screen.findByText('This payment has already been refunded')).toBeInTheDocument();
    expect(screen.getByText('Cancel & refund payment?')).toBeInTheDocument();
  });

  it('applies the backend refund rules: no refund after the visit, none twice', async () => {
    paymentsApi.listMine.mockResolvedValue({
      payments: [
        makePayment({ id: 1, appointmentId: 575 }),
        makePayment({ id: 2, appointmentId: 576, status: 'REFUNDED', refundedAt: '2026-04-19T10:00:00.000Z' }),
      ],
    });
    paymentsApi.myAppointments.mockResolvedValue({
      appointments: [{ id: 575, status: 'Completed' }, { id: 576, status: 'Cancelled' }],
    });
    renderPage();
    const first = await screen.findByTestId('payment-card-1');
    await waitFor(() => expect(within(first).getByRole('button', { name: /Cancel & refund/ })).toBeDisabled());
    const second = screen.getByTestId('payment-card-2');
    expect(within(second).queryByRole('button', { name: /Cancel & refund/ })).not.toBeInTheDocument();
    expect(within(second).getByText('Refunded')).toBeInTheDocument();
  });

  it('filters by status', async () => {
    paymentsApi.listMine.mockResolvedValue({
      payments: [makePayment({ id: 1 }), makePayment({ id: 2, status: 'REFUNDED' })],
    });
    renderPage();
    await screen.findByTestId('payment-card-1');
    fireEvent.click(screen.getByText('Refunded (1)'));
    await waitFor(() => expect(screen.queryByTestId('payment-card-1')).not.toBeInTheDocument());
    expect(screen.getByTestId('payment-card-2')).toBeInTheDocument();
  });

  it('shows an error with retry when payments fail to load', async () => {
    paymentsApi.listMine.mockRejectedValue({ response: { status: 500, data: { message: 'Internal server error' } } });
    renderPage();
    expect(await screen.findByText('Internal server error')).toBeInTheDocument();
    paymentsApi.listMine.mockResolvedValue({ payments });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('INV-000001')).toBeInTheDocument();
  });

  describe('on desktop', () => {
    let restore;
    beforeEach(() => {
      restore = mockDesktopScreen();
    });
    afterEach(() => restore());

    it('shows a table with invoice links and actions', async () => {
      renderPage();
      const table = await screen.findByRole('table');
      expect(within(table).getByRole('columnheader', { name: 'Invoice no.' })).toBeInTheDocument();
      expect(within(table).getByRole('columnheader', { name: /Date paid/ })).toBeInTheDocument();
      expect(within(table).getByRole('columnheader', { name: 'Payment method' })).toBeInTheDocument();
      expect(within(table).getAllByText('Online card')).toHaveLength(2);
      expect(within(table).getAllByText(rs(3000))).toHaveLength(2);
      fireEvent.click(within(table).getByText('INV-000002'));
      expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
    });
  });
});
