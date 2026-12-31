import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import PaymentHistoryPage from '../../pages/patient/PaymentHistoryPage';
import { renderWithProviders } from '../renderWithProviders';
import { paymentsApi } from '../../services/payments';
import { finishModalAnimations, makeClinicPayment, makePayment, mockDesktopScreen, patientSession, pickOption, rs } from './testUtils';

vi.mock('../../services/payments', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    paymentsApi: { listMine: vi.fn(), refund: vi.fn(), myAppointments: vi.fn(), outstanding: vi.fn() },
  };
});

const doctors = ['Dr. Sandun Perera', 'Dr. Nimal Surendra', 'Dr. Kavindi Silva', 'Dr. Isuru Bandara', 'Dr. Dilini Perera', 'Dr. Amal Silva', 'Dr. Ravi Perera'];
// Seven payments, oldest first, so the page has to sort them (newest first) and paginate (5 per page).
const payments = doctors.map((doctorName, i) =>
  makePayment({
    id: i + 1,
    appointmentId: 100 + i,
    doctorName,
    paidAt: `2026-0${i + 1}-10T09:30:00.000Z`,
    status: i === 0 ? 'REFUNDED' : 'SUCCESS',
  })
);

const renderPage = () =>
  renderWithProviders(<PaymentHistoryPage />, { route: '/payment-history', session: patientSession });

const visibleCards = () => screen.queryAllByTestId(/^payment-card-/).map((el) => el.dataset.testid);

describe('PaymentHistoryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    paymentsApi.listMine.mockResolvedValue({ payments });
  });

  it('lists real payments from GET /payments/my, newest first, five per page', async () => {
    renderPage();
    await screen.findByTestId('payment-card-7');
    expect(paymentsApi.listMine).toHaveBeenCalled();
    expect(visibleCards()).toEqual(['payment-card-7', 'payment-card-6', 'payment-card-5', 'payment-card-4', 'payment-card-3']);
    expect(screen.getByText(`Results: 7, total ${rs(21000)}`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next Page' }));
    await waitFor(() => expect(visibleCards()).toEqual(['payment-card-2', 'payment-card-1']));
  });

  it('searches by doctor name and resets the search', async () => {
    renderPage();
    await screen.findByTestId('payment-card-7');
    fireEvent.change(screen.getByPlaceholderText('Search doctor, invoice or date...'), { target: { value: 'silva' } });
    await waitFor(() => expect(visibleCards()).toEqual(['payment-card-6', 'payment-card-3']));

    fireEvent.change(screen.getByPlaceholderText('Search doctor, invoice or date...'), { target: { value: 'nobody' } });
    expect(await screen.findByText('No payments found')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Reset' })[0]);
    await waitFor(() => expect(visibleCards()).toHaveLength(5));
  });

  it('searches by invoice number and by date', async () => {
    renderPage();
    await screen.findByTestId('payment-card-7');
    const search = screen.getByPlaceholderText('Search doctor, invoice or date...');
    fireEvent.change(search, { target: { value: 'INV-000004' } });
    await waitFor(() => expect(visibleCards()).toEqual(['payment-card-4']));
    fireEvent.change(search, { target: { value: '2026-02-10' } });
    await waitFor(() => expect(visibleCards()).toEqual(['payment-card-2']));
  });

  it('filters by status', async () => {
    renderPage();
    await screen.findByTestId('payment-card-7');
    await pickOption('Payment status', 'Refunded');
    await waitFor(() => expect(visibleCards()).toEqual(['payment-card-1']));
  });

  it('previews an invoice and downloads it from the preview', async () => {
    renderPage();
    const card = await screen.findByTestId('payment-card-7');
    fireEvent.click(within(card).getByRole('button', { name: 'Quick view' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('INV-000007')).toBeInTheDocument();
    expect(within(dialog).getByText('Dr. Ravi Perera')).toBeInTheDocument();
    expect(within(dialog).getByText('•••• 3456')).toBeInTheDocument();
    expect(within(dialog).getByText(rs(3000))).toBeInTheDocument();

    fireEvent.click(within(dialog).getByText('Close').closest('button'));
    await waitFor(() => {
      finishModalAnimations();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    fireEvent.click(within(card).getByRole('button', { name: 'Quick view' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Download invoice/ }));
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
  });

  it('shows how each payment was made: at the clinic (no card details) or online by card', async () => {
    paymentsApi.listMine.mockResolvedValue({
      payments: [
        makeClinicPayment({ id: 11, paidAt: '2026-08-10T09:30:00.000Z' }),
        makeClinicPayment({ id: 12, method: 'CARD', paidAt: '2026-08-09T09:30:00.000Z' }),
        makePayment({ id: 13, paidAt: '2026-08-08T09:30:00.000Z' }),
      ],
    });
    renderPage();
    const cash = await screen.findByTestId('payment-card-11');
    expect(within(cash).getByText('Cash at clinic')).toBeInTheDocument();
    expect(within(cash).queryByText(/••••/)).not.toBeInTheDocument();
    expect(within(screen.getByTestId('payment-card-12')).getByText('Card at clinic')).toBeInTheDocument();
    expect(within(screen.getByTestId('payment-card-13')).getByText('•••• 3456')).toBeInTheDocument();
    expect(screen.getByText(`Results: 3, total ${rs(8000)}`)).toBeInTheDocument();

    fireEvent.click(within(cash).getByRole('button', { name: 'Quick view' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Cash at clinic')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Search doctor, invoice or date...'), { target: { value: 'cash' } });
    await waitFor(() => expect(visibleCards()).toEqual(['payment-card-11']));
  });

  it('shows the empty state when there are no payments', async () => {
    paymentsApi.listMine.mockResolvedValue({ payments: [] });
    renderPage();
    expect(await screen.findByText('No payments yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to my appointments' })).toBeInTheDocument();
  });

  it('shows an error with retry', async () => {
    paymentsApi.listMine.mockRejectedValue({ response: { status: 500, data: { message: 'Internal server error' } } });
    renderPage();
    expect(await screen.findByText('Internal server error')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  describe('on desktop', () => {
    let restore;
    beforeEach(() => {
      restore = mockDesktopScreen();
    });
    afterEach(() => restore());

    it('shows a paginated table with the payment method and a download action', async () => {
      renderPage();
      const table = await screen.findByRole('table');
      expect(within(table).getByRole('columnheader', { name: 'Payment method' })).toBeInTheDocument();
      expect(within(table).getAllByText('Online card').length).toBeGreaterThan(0);
      expect(within(table).getAllByRole('row')).toHaveLength(6);
      expect(within(table).getByText('INV-000007')).toBeInTheDocument();
      fireEvent.click(within(table).getAllByRole('button', { name: 'Download invoice' })[0]);
      expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
    });
  });
});
