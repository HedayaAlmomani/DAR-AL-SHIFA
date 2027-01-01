import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import dayjs from 'dayjs';
import './helpers';
import { renderWithProviders } from '../renderWithProviders';
import DoctorEarningsPage from '../../pages/doctor/DoctorEarningsPage';
import { doctorPortalApi } from '../../services/doctorPortal';

vi.mock('../../services/doctorPortal', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, doctorPortalApi: { earnings: vi.fn() } };
});

const session = { role: 'doctor', user: { id: 2, firstName: 'Arjun', lastName: 'Kumar' } };
// The backend sends en-US display dates such as "Dec 31, 2026".
const display = (d) => d.toDate().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const thisMonth = dayjs().startOf('month').add(1, 'day');
const lastMonth = dayjs().subtract(1, 'month').startOf('month').add(9, 'day');
const older = dayjs().subtract(3, 'month').startOf('month').add(14, 'day');

const data = [
  { appointmentId: 21, patientName: 'John Smith', date: display(thisMonth), amount: 1500, method: 'CASH', status: 'Paid' },
  { appointmentId: 18, patientName: 'Jane Doe', date: display(lastMonth), amount: 2500, method: 'CARD', status: 'Paid' },
  { appointmentId: 12, patientName: 'Mark Lee', date: display(older), amount: 1000, method: 'ONLINE_CARD', status: 'Paid' },
];

const renderPage = (rows = data, total = 5000) => {
  doctorPortalApi.earnings.mockResolvedValue({ success: true, total, data: rows });
  return renderWithProviders(<DoctorEarningsPage />, { route: '/doctor/earnings', session });
};

const statValue = (label) => screen.getByText(label).closest('.stat-card').querySelector('.stat-card__value');

describe('DoctorEarningsPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows totals, this month and the average', async () => {
    renderPage();
    expect(await screen.findByTestId('earnings-total')).toHaveTextContent('Rs. 5,000.00');
    expect(screen.getByRole('heading', { name: 'Earnings' })).toBeInTheDocument();
    expect(screen.getByText('3 paid appointments')).toBeInTheDocument();
    expect(statValue('This month')).toHaveTextContent('Rs. 1,500.00');
    expect(statValue('Paid appointments')).toHaveTextContent('3');
    expect(statValue('Average per appointment')).toHaveTextContent('Rs. 1,666.67');
    expect(screen.getByText(/Earnings include visits paid at the clinic/)).toBeInTheDocument();
  });

  it('lists every paid appointment', async () => {
    renderPage();
    expect(await screen.findByText('John Smith')).toBeInTheDocument();
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('#21')).toBeInTheDocument();
    expect(screen.getByText('3 records')).toBeInTheDocument();
    expect(screen.getAllByText('Paid').length).toBeGreaterThanOrEqual(3);
    // How each visit was paid: at the clinic (cash or card) or through the old online checkout.
    expect(screen.getByText('Cash at clinic')).toBeInTheDocument();
    expect(screen.getByText('Card at clinic')).toBeInTheDocument();
    expect(screen.getByText('Online card')).toBeInTheDocument();
  });

  it('draws one bar per month with the monthly total', async () => {
    renderPage();
    // Attribute selectors instead of role queries: role queries over the whole antd tree are slow.
    const bars = () => document.querySelectorAll('[role="listitem"][aria-label*=": Rs."]');
    const bar = (label) => document.querySelector(`[role="listitem"][aria-label="${label}"]`);
    await screen.findByText('John Smith');
    await waitFor(() => expect(bar(`${thisMonth.format('MMMM YYYY')}: Rs. 1,500.00`)).not.toBeNull());
    expect(bars()).toHaveLength(6);
    fireEvent.click(screen.getByText('12 months'));
    await waitFor(() => expect(bars()).toHaveLength(12));
    expect(bar(`${older.format('MMMM YYYY')}: Rs. 1,000.00`)).not.toBeNull();
  });

  it('filters by patient and shows the filtered total', async () => {
    renderPage();
    await screen.findByText('John Smith');
    fireEvent.change(screen.getByPlaceholderText(/Search patient/), { target: { value: 'jane' } });
    await waitFor(() => expect(screen.queryByText('John Smith')).toBeNull());
    expect(screen.getByText('1 record')).toBeInTheDocument();
    expect(screen.getByText('Total for the selection: Rs. 2,500.00')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Search patient/), { target: { value: 'nobody' } });
    expect(await screen.findByText('No earnings found for this date range.')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear' }).find((b) => b.tagName === 'BUTTON'));
    expect(await screen.findByText('John Smith')).toBeInTheDocument();
  });

  it('filters by the date paid', async () => {
    renderPage();
    await screen.findByText('John Smith');
    const from = screen.getByPlaceholderText('From');
    fireEvent.mouseDown(from);
    fireEvent.focus(from);
    fireEvent.change(from, { target: { value: thisMonth.startOf('month').format('YYYY-MM-DD') } });
    fireEvent.keyDown(from, { key: 'Enter', code: 'Enter', keyCode: 13 });
    const to = screen.getByPlaceholderText('To');
    fireEvent.change(to, { target: { value: thisMonth.endOf('month').format('YYYY-MM-DD') } });
    fireEvent.keyDown(to, { key: 'Enter', code: 'Enter', keyCode: 13 });
    await waitFor(() => expect(screen.queryByText('Jane Doe')).toBeNull());
    expect(screen.getByText('John Smith')).toBeInTheDocument();
    expect(screen.queryByText('Mark Lee')).toBeNull();
  });

  it('shows empty states when there are no paid appointments', async () => {
    renderPage([], 0);
    expect(await screen.findByText('No paid appointments yet.')).toBeInTheDocument();
    expect(screen.getByText('No chart data available')).toBeInTheDocument();
    expect(screen.getByTestId('earnings-total')).toHaveTextContent('Rs. 0.00');
  });

  it('shows an error with retry when earnings fail to load', async () => {
    doctorPortalApi.earnings.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Server error' } } });
    doctorPortalApi.earnings.mockResolvedValueOnce({ success: true, total: 5000, data });
    renderWithProviders(<DoctorEarningsPage />, { route: '/doctor/earnings', session });
    expect(await screen.findByText('Failed to fetch earnings')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('John Smith')).toBeInTheDocument();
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

    it('renders the transactions table with a total row', async () => {
      renderPage();
      const table = await screen.findByRole('table');
      expect(within(table).getByText('John Smith')).toBeInTheDocument();
      expect(screen.getAllByText('Appointment No.').length).toBeGreaterThan(0);
      expect(within(table).getByText('Rs. 5,000.00')).toBeInTheDocument();
    });
  });
});
