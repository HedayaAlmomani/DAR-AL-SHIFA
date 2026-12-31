import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import InvoicePage from '../../pages/patient/InvoicePage';
import { renderWithProviders } from '../renderWithProviders';
import { paymentsApi } from '../../services/payments';
import { useThemeStore } from '../../stores/themeStore';
import { makeClinicPayment, makePayment, patientSession, rs } from './testUtils';

vi.mock('../../services/payments', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    paymentsApi: { listMine: vi.fn(), refund: vi.fn(), myAppointments: vi.fn(), outstanding: vi.fn() },
  };
});

const renderPage = (id = 1, state) =>
  renderWithProviders(<InvoicePage />, {
    route: `/patient/billing/invoice/${id}`,
    path: '/patient/billing/invoice/:paymentId',
    state,
    session: patientSession,
  });

describe('InvoicePage', () => {
  let print;
  beforeEach(() => {
    vi.clearAllMocks();
    print = vi.spyOn(window, 'print').mockImplementation(() => {});
    paymentsApi.listMine.mockResolvedValue({ payments: [makePayment({ id: 1 }), makePayment({ id: 2, amount: 1000, total: 1500 })] });
  });
  afterEach(() => {
    print.mockRestore();
    useThemeStore.setState({ isDark: false });
  });

  it('renders the invoice of an old online payment from GET /payments/my, with its service fee and card', async () => {
    renderPage(1);
    const invoice = await screen.findByTestId('invoice-document');
    expect(within(invoice).getByText('INV-000001')).toBeInTheDocument();
    expect(within(invoice).getByText('John Doe')).toBeInTheDocument();
    expect(within(invoice).getByText('john.doe@email.com')).toBeInTheDocument();
    expect(within(invoice).getAllByText('Dr. Kaveesha Ekanayake').length).toBeGreaterThan(0);
    expect(within(invoice).getByText(rs(2500))).toBeInTheDocument();
    expect(within(invoice).getByText(rs(500))).toBeInTheDocument();
    expect(within(invoice).getAllByText(rs(3000)).length).toBeGreaterThan(0);
    expect(within(invoice).getByText('Service fee')).toBeInTheDocument();
    expect(within(screen.getByTestId('invoice-method')).getByText('Online card')).toBeInTheDocument();
    expect(within(invoice).getByText('•••• 3456')).toBeInTheDocument();
    expect(within(invoice).getByText('Cardholder: John Smith')).toBeInTheDocument();
    expect(within(screen.getByTestId('invoice-stamp')).getByText('Paid')).toBeInTheDocument();
    expect(paymentsApi.listMine).toHaveBeenCalled();
  });

  it('renders a clinic payment: the consultation fee only, the method and no card details', async () => {
    paymentsApi.listMine.mockResolvedValue({ payments: [makeClinicPayment({ id: 5, method: 'CARD', amount: 150, total: 150 })] });
    renderPage(5);
    const invoice = await screen.findByTestId('invoice-document');
    expect(within(invoice).getByText('INV-000005')).toBeInTheDocument();
    expect(within(screen.getByTestId('invoice-method')).getByText('Card at clinic')).toBeInTheDocument();
    expect(within(invoice).getByText('Paid in person at the clinic.')).toBeInTheDocument();
    expect(within(invoice).queryByText('Service fee')).not.toBeInTheDocument();
    expect(within(invoice).queryByText(/••••/)).not.toBeInTheDocument();
    expect(within(invoice).queryByText(/Cardholder/)).not.toBeInTheDocument();
    expect(within(invoice).getAllByText(rs(150)).length).toBeGreaterThan(0);
    expect(within(invoice).getByText(/Appointment status/).parentElement).toHaveTextContent('Completed');
  });

  it('prints for "Print" and "Download PDF"; the buttons are hidden when printing', async () => {
    renderPage(1);
    await screen.findByTestId('invoice-document');
    const download = screen.getByRole('button', { name: /Download PDF/ });
    expect(download.closest('.no-print')).not.toBeNull();
    fireEvent.click(download);
    fireEvent.click(screen.getByRole('button', { name: /Print/ }));
    expect(print).toHaveBeenCalledTimes(2);
  });

  it('opens the print dialog by itself when asked to download from payment history', async () => {
    renderPage(1, { print: true });
    await screen.findByTestId('invoice-document');
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
  });

  it('shows a refunded stamp and the refunded amount', async () => {
    paymentsApi.listMine.mockResolvedValue({
      payments: [makePayment({ id: 4, status: 'REFUNDED', refundedAt: '2026-04-19T10:00:00.000Z' })],
    });
    renderPage(4);
    const invoice = await screen.findByTestId('invoice-document');
    expect(within(screen.getByTestId('invoice-stamp')).getByText('Refunded')).toBeInTheDocument();
    expect(within(invoice).getByText('Amount refunded')).toBeInTheDocument();
  });

  it('keeps the invoice paper light in dark mode', async () => {
    useThemeStore.setState({ isDark: true });
    renderPage(1);
    const invoice = await screen.findByTestId('invoice-document');
    expect(invoice).toHaveClass('invoice-paper');
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
    // The paper is rendered inside its own (light) Ant Design theme: its components get their own theme scope.
    const themeScope = (el) => [...el.classList].find((c) => c.startsWith('css-var-'));
    const inside = within(invoice).getByText(/Thank you for choosing/).closest('.ant-typography');
    const outside = screen.getByText('Invoice', { selector: 'h3' });
    expect(themeScope(inside)).toBeTruthy();
    expect(themeScope(inside)).not.toBe(themeScope(outside));
  });

  it('shows "not found" for a payment that is not on the account', async () => {
    renderPage(99);
    expect(await screen.findByText('Invoice not found')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /Back to billing/ })[0]);
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
  });

  it('shows an error with retry when payments fail to load', async () => {
    paymentsApi.listMine.mockRejectedValue({ response: { status: 500, data: { message: 'Internal server error' } } });
    renderPage(1);
    expect(await screen.findByText('Internal server error')).toBeInTheDocument();
    paymentsApi.listMine.mockResolvedValue({ payments: [makePayment({ id: 1 })] });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('invoice-document')).toBeInTheDocument();
  });
});
