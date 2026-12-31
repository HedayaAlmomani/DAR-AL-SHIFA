import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient } from '@tanstack/react-query';
import { AppProviders } from '../../App';
import PublicLayout from '../../components/layouts/PublicLayout';
import { setViewportWidth } from '../admin/adminTestUtils';
import i18n from '../../i18n/config';

// Shows where a chooser option led, with the state it passed along.
function Destination() {
  const location = useLocation();
  return <div data-testid="destination">{`${location.pathname} ${JSON.stringify(location.state ?? null)}`}</div>;
}

const renderHome = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<h1>Home page</h1>} />
          </Route>
          <Route path="*" element={<Destination />} />
        </Routes>
      </MemoryRouter>
    </AppProviders>
  );
};

const chooser = () => screen.findByRole('dialog');
const optionNames = (dialog) => within(dialog).getAllByRole('link').map((link) => link.getAttribute('aria-labelledby'))
  .map((id) => document.getElementById(id).textContent);

describe('Log in and Sign up choosers in the public header', () => {
  beforeEach(() => setViewportWidth(1440));
  afterEach(async () => { await i18n.changeLanguage('en'); });

  it('offers the four sign-in options, grouped, and opens the doctor login', async () => {
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    const dialog = await chooser();
    expect(within(dialog).getByText('Log in to Dar Al Shifa')).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: 'Patients and doctors' })).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: 'Clinic and platform staff' })).toBeInTheDocument();
    expect(optionNames(dialog)).toEqual(['Patient', 'Doctor', 'Clinic admin', 'Super admin']);
    expect(within(dialog).getByRole('link', { name: 'Doctor' })).toHaveAccessibleDescription('Manage your schedule, appointments and patients.');

    fireEvent.click(within(dialog).getByRole('link', { name: 'Doctor' }));
    expect(await screen.findByTestId('destination')).toHaveTextContent('/login {"role":"doctor"}');
  });

  it.each([
    ['Patient', '/login {"role":"patient"}'],
    ['Clinic admin', '/admin/login {"portal":"clinic"}'],
    ['Super admin', '/admin/login {"portal":"platform"}'],
  ])('sends %s to the right sign-in page', async (option, destination) => {
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    fireEvent.click(within(await chooser()).getByRole('link', { name: option }));
    expect(await screen.findByTestId('destination')).toHaveTextContent(destination);
  });

  it('offers patient, doctor and clinic sign-up, but no admin accounts', async () => {
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));
    const dialog = await chooser();
    expect(within(dialog).getByText('Join Dar Al Shifa')).toBeInTheDocument();
    expect(optionNames(dialog)).toEqual(['Patient', 'Doctor', 'Register a clinic']);
    expect(within(dialog).getByText(/Clinic admin accounts are created when a clinic registers/)).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Patient' })).toHaveAttribute('href', '/register');
    expect(within(dialog).getByRole('link', { name: 'Doctor' })).toHaveAttribute('href', '/doctor/register');

    fireEvent.click(within(dialog).getByRole('link', { name: 'Register a clinic' }));
    expect(await screen.findByTestId('destination')).toHaveTextContent('/register/clinic null');
  });

  it('switches between the two choosers', async () => {
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    const dialog = await chooser();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create an account' }));
    expect(await within(dialog).findByText('Join Dar Al Shifa')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Log in' }));
    expect(await within(dialog).findByText('Log in to Dar Al Shifa')).toBeInTheDocument();
  });

  it('opens from the menu drawer on small screens', async () => {
    setViewportWidth(390);
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    const drawerButtons = await screen.findAllByRole('button', { name: 'Sign up' });
    fireEvent.click(drawerButtons[drawerButtons.length - 1]);
    expect(await screen.findByText('Join Dar Al Shifa')).toBeInTheDocument();
  });

  it('works in Arabic', async () => {
    await i18n.changeLanguage('ar');
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'تسجيل الدخول' }));
    const dialog = await chooser();
    expect(within(dialog).getByText('تسجيل الدخول إلى دار الشفا')).toBeInTheDocument();
    expect(optionNames(dialog)).toEqual(['مريض', 'طبيب', 'مسؤول العيادة', 'مسؤول المنصة']);
    await waitFor(() => expect(document.documentElement).toHaveAttribute('dir', 'rtl'));
  });
});
