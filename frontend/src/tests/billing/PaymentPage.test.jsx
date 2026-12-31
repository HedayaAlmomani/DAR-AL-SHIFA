import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import PaymentPage from '../../pages/patient/PaymentPage';
import { renderWithProviders } from '../renderWithProviders';
import { paymentsApi } from '../../services/payments';
import i18n from '../../i18n/config';
import { makeClinicPayment, patientSession, rs } from './testUtils';

vi.mock('../../services/payments', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    paymentsApi: { listMine: vi.fn(), refund: vi.fn(), myAppointments: vi.fn(), outstanding: vi.fn() },
  };
});

const stateAppointment = {
  id: 1,
  doctorName: 'Dr. Kaveesha Ekanayake',
  specialisation: 'Radiology',
  date: '2026-05-01T00:00:00.000Z',
  time: '10:00 AM',
  consultationFee: 2500,
  status: 'Confirmed',
};

const serverAppointment = (overrides = {}) => ({
  id: 1,
  doctorId: 2,
  doctorName: 'Dr. Kaveesha Ekanayake',
  specialisation: 'Radiology',
  profilePhoto: null,
  consultationFee: 2500,
  date: '2026-05-01T00:00:00.000Z',
  time: '10:00 AM',
  reason: 'Check-up',
  status: 'Confirmed',
  noShow: false,
  payment: null,
  ...overrides,
});

const renderPage = ({ state = { appointment: stateAppointment }, id = 1 } = {}) =>
  renderWithProviders(<PaymentPage />, {
    route: `/patient/payment/${id}`,
    path: '/patient/payment/:appointmentId',
    state,
    session: patientSession,
  });

describe('PaymentPage (payment at the clinic)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    paymentsApi.myAppointments.mockResolvedValue({ appointments: [serverAppointment()] });
    paymentsApi.listMine.mockResolvedValue({ payments: [] });
  });

  it('explains that payment is made at the clinic, with the appointment and the amount due at the visit', () => {
    paymentsApi.myAppointments.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByText('Payment is made at the clinic')).toBeInTheDocument();
    expect(screen.getByText(/Pay for your visit at the clinic, in cash or by card/)).toBeInTheDocument();
    expect(screen.getByText('Appointment with Dr. Kaveesha Ekanayake')).toBeInTheDocument();
    const total = screen.getByTestId('fee-total');
    expect(within(total).getByText('Due at your visit')).toBeInTheDocument();
    // The consultation fee only: no service fee any more.
    expect(within(total).getByText(rs(2500))).toBeInTheDocument();
    expect(screen.queryByText('Service fee')).not.toBeInTheDocument();
    expect(screen.queryByText(rs(3000))).not.toBeInTheDocument();
  });

  it('has no card form and no pay button', async () => {
    renderPage();
    await screen.findByText('Appointment with Dr. Kaveesha Ekanayake');
    expect(screen.queryByRole('button', { name: /pay/i })).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('0000 0000 0000 0000')).not.toBeInTheDocument();
    expect(screen.queryByText(/Credit card details/)).not.toBeInTheDocument();
  });

  it('loads the appointment from GET /appointments/my when opened from an old link or notification', async () => {
    paymentsApi.myAppointments.mockResolvedValue({
      appointments: [serverAppointment({ id: 7, consultationFee: 1200, doctorName: 'Dr. Ada Lovelace' })],
    });
    renderPage({ state: null, id: 7 });
    expect(await screen.findByText('Appointment with Dr. Ada Lovelace')).toBeInTheDocument();
    expect(within(screen.getByTestId('fee-total')).getByText(rs(1200))).toBeInTheDocument();
    expect(paymentsApi.myAppointments).toHaveBeenCalled();
  });

  it('goes back to My Appointments', async () => {
    renderPage();
    await screen.findByText('Appointment with Dr. Kaveesha Ekanayake');
    fireEvent.click(screen.getByRole('button', { name: /Go to my appointments/ }));
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
  });

  it('still explains clinic payment for an unknown appointment or an invalid link', async () => {
    paymentsApi.myAppointments.mockResolvedValue({ appointments: [] });
    renderPage({ state: null, id: 99 });
    expect(await screen.findByText("We couldn't find this appointment on your account.")).toBeInTheDocument();
    expect(screen.getByText('Payment is made at the clinic')).toBeInTheDocument();
  });

  it('works with a malformed id without calling the API', () => {
    renderWithProviders(<PaymentPage />, {
      route: '/patient/payment/abc',
      path: '/patient/payment/:appointmentId',
      session: patientSession,
    });
    expect(screen.getByText('Payment is made at the clinic')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Go to my appointments/ })).toBeInTheDocument();
    expect(paymentsApi.myAppointments).not.toHaveBeenCalled();
  });

  it('shows a visit paid at the clinic with its method and invoice', async () => {
    paymentsApi.myAppointments.mockResolvedValue({
      appointments: [serverAppointment({ status: 'Completed', payment: { amount: 2500, method: 'CASH', status: 'SUCCESS' } })],
    });
    paymentsApi.listMine.mockResolvedValue({ payments: [makeClinicPayment({ id: 9, appointmentId: 1 })] });
    renderPage({ state: null });
    expect(await screen.findByText('This visit has been paid.')).toBeInTheDocument();
    expect(screen.getByText('Cash at clinic')).toBeInTheDocument();
    expect(screen.queryByTestId('fee-total')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /View invoice/ }));
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
  });

  it('shows the red No-Show flag for a missed visit', async () => {
    paymentsApi.myAppointments.mockResolvedValue({ appointments: [serverAppointment({ status: 'Missed', noShow: true })] });
    renderPage({ state: null });
    expect(await screen.findByTestId('no-show-notice')).toBeInTheDocument();
    expect(screen.getByText('You did not attend this appointment.')).toBeInTheDocument();
    expect(screen.getByTestId('no-show-flag')).toHaveClass('ant-tag-red');
    expect(screen.queryByTestId('fee-total')).not.toBeInTheDocument();
  });

  it('says nothing is due for a cancelled visit', async () => {
    paymentsApi.myAppointments.mockResolvedValue({ appointments: [serverAppointment({ status: 'Cancelled' })] });
    renderPage({ state: null });
    expect(await screen.findByText('Nothing is due for this appointment.')).toBeInTheDocument();
  });

  it('offers a retry when the appointment cannot be loaded', async () => {
    paymentsApi.myAppointments.mockRejectedValue({ response: { status: 500, data: { message: 'Internal server error' } } });
    renderPage({ state: null });
    expect(await screen.findByText("Couldn't load this appointment.")).toBeInTheDocument();
    paymentsApi.myAppointments.mockResolvedValue({ appointments: [serverAppointment()] });
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    await waitFor(() => expect(screen.getByText('Appointment with Dr. Kaveesha Ekanayake')).toBeInTheDocument());
  });

  it('renders right-to-left in Arabic', async () => {
    await i18n.changeLanguage('ar');
    try {
      renderPage();
      expect(await screen.findByText('يتم الدفع في العيادة')).toBeInTheDocument();
      await waitFor(() => expect(document.documentElement.dir).toBe('rtl'));
      expect(screen.getByText('المستحق عند الزيارة')).toBeInTheDocument();
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});
