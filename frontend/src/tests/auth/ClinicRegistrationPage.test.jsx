import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import ClinicRegistrationPage from '../../pages/auth/ClinicRegistrationPage';
import { renderWithProviders } from '../renderWithProviders';
import { subscriptionsApi } from '../../services/subscriptions';
import { getStoredSession } from '../../contexts/session';
import i18n from '../../i18n/config';

const ADMIN = { id: 40, email: 'owner@noor.test', firstName: 'Rania', lastName: 'Haddad', role: 'admin', clinicId: 9, isSuperAdmin: false };

const renderPage = (route = '/register/clinic') => renderWithProviders(<ClinicRegistrationPage />, { route, path: '/register/clinic' });
const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }));

const fillClinic = async () => {
  await screen.findByLabelText('Clinic name');
  change('Clinic name', '  Al Noor Clinic ');
  change(/Clinic name in Arabic/, 'عيادة النور');
  const city = screen.getByLabelText('City');
  fireEvent.mouseDown(city);
  fireEvent.change(city, { target: { value: 'Irbid' } });
  fireEvent.click(await screen.findByTitle('Irbid'));
  fireEvent.change(screen.getByRole('textbox', { name: /Clinic phone/ }), { target: { value: '079 555 0100' } });
};
const fillAccount = async () => {
  await screen.findByLabelText('First Name');
  change('First Name', 'Rania');
  change('Last Name', 'Haddad');
  change('Your email (to sign in)', 'owner@noor.test');
  change('Password', 'Secure123');
};

describe('ClinicRegistrationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    subscriptionsApi.registerClinic.mockResolvedValue({ success: true, token: 'new-token', admin: ADMIN, clinic: { id: 9, status: 'PENDING' } });
  });

  it('shows the plans with prices and doctor limits, monthly or yearly', async () => {
    renderPage();
    expect(await screen.findByRole('radio', { name: 'Starter' })).toBeInTheDocument();
    expect(screen.getByText('Up to 2 doctors')).toBeInTheDocument();
    expect(screen.getByText('Up to 5 doctors')).toBeInTheDocument();
    expect(screen.getByText('Custom doctor limit')).toBeInTheDocument();
    expect(screen.getByText('25 JOD')).toBeInTheDocument();
    expect(screen.getByText('Price on request')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Yearly'));
    expect(await screen.findByText('250 JOD')).toBeInTheDocument();
  });

  it('asks for a plan before going on', async () => {
    renderPage();
    await screen.findByRole('radio', { name: 'Starter' });
    next();
    expect(await screen.findByText('Please choose a plan')).toBeInTheDocument();
    expect(screen.queryByLabelText('Clinic name')).not.toBeInTheDocument();
  });

  it('registers the clinic with the chosen plan and signs the new admin in', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('radio', { name: 'Professional' }));
    fireEvent.click(screen.getByText('Yearly'));
    next();
    await fillClinic();
    next();
    await fillAccount();
    fireEvent.click(screen.getByRole('button', { name: 'Start free trial' }));

    await waitFor(() => expect(subscriptionsApi.registerClinic).toHaveBeenCalledTimes(1));
    expect(subscriptionsApi.registerClinic.mock.calls[0][0]).toEqual({
      planCode: 'professional',
      billingCycle: 'YEARLY',
      clinicName: 'Al Noor Clinic',
      clinicNameAr: 'عيادة النور',
      city: 'Irbid',
      address: undefined,
      clinicPhone: '+962795550100',
      clinicEmail: undefined,
      firstName: 'Rania',
      lastName: 'Haddad',
      email: 'owner@noor.test',
      password: 'Secure123',
    });
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
    expect(getStoredSession()).toMatchObject({ token: 'new-token', role: 'admin' });
  });

  it('needs a clinic phone, so the platform can confirm payments', async () => {
    renderPage('/register/clinic?plan=starter');
    await screen.findByRole('radio', { name: 'Starter' });
    next();
    await fillClinic();
    fireEvent.change(screen.getByRole('textbox', { name: /Clinic phone/ }), { target: { value: '' } });
    next();
    expect(await screen.findByText('Phone number is required')).toBeInTheDocument();
    expect(screen.getByText('Clinic phone')).not.toHaveTextContent('optional');
    expect(screen.queryByLabelText('First Name')).not.toBeInTheDocument();
  });

  it('preselects the plan from the link and goes back to the step with a server error', async () => {
    subscriptionsApi.registerClinic.mockRejectedValue({
      response: { status: 400, data: { success: false, errors: [{ field: 'city', message: 'Please choose a city in Jordan' }] } },
    });
    renderPage('/register/clinic?plan=starter');
    expect(await screen.findByRole('radio', { name: 'Starter' })).toHaveAttribute('aria-checked', 'true');
    next();
    await fillClinic();
    next();
    await fillAccount();
    fireEvent.click(screen.getByRole('button', { name: 'Start free trial' }));
    expect(await screen.findByText('Please choose a city in Jordan')).toBeInTheDocument();
    expect(screen.getByLabelText('Clinic name')).toHaveValue('  Al Noor Clinic ');
  });

  it('works in Arabic', async () => {
    await i18n.changeLanguage('ar');
    try {
      renderPage();
      expect(await screen.findByRole('radio', { name: 'الاحترافية' })).toBeInTheDocument();
      expect(screen.getByText('سجّل عيادتك')).toBeInTheDocument();
      expect(screen.getByText('حتى 5 أطباء')).toBeInTheDocument();
      expect(screen.getByText('25 د.أ')).toBeInTheDocument();
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});
