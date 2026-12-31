import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor } from '@testing-library/react';
import AdminLoginPage from '../../pages/auth/AdminLoginPage';
import { renderWithProviders } from '../renderWithProviders';
import { authApi } from '../../services/auth';

// Shared CI machines can be slow: give async queries more room than the 1s default.
configure({ asyncUtilTimeout: 5000 });

vi.mock('../../services/auth', async (importOriginal) => ({
  ...(await importOriginal()),
  authApi: { login: vi.fn() },
}));

const navigateSpy = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => {
      const navigate = actual.useNavigate();
      return (...args) => {
        navigateSpy(...args);
        return navigate(...args);
      };
    },
  };
});

const fillAndSubmit = (email, password) => {
  fireEvent.change(screen.getByLabelText('Email Address'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Your Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
};

describe('AdminLoginPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders the admin portal form', () => {
    renderWithProviders(<AdminLoginPage />, { route: '/admin/login' });
    expect(screen.getByText('Admin Portal')).toBeInTheDocument();
    expect(screen.getByLabelText('Email Address')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Your Password')).toHaveAttribute('type', 'password');
    expect(screen.getByRole('link', { name: /Patient & doctor login/ })).toHaveAttribute('href', '/login');
  });

  it.each([
    ['clinic', 'Clinic Admin Portal', "Sign in to manage your clinic's doctors, patients and subscription."],
    ['platform', 'Super Admin Portal', 'Sign in to manage every clinic, plan and subscription.'],
  ])('names the %s admin portal picked in the header chooser', (portal, eyebrow, subtitle) => {
    renderWithProviders(<AdminLoginPage />, { route: '/admin/login', state: { portal } });
    expect(screen.getByText(eyebrow)).toBeInTheDocument();
    expect(screen.getByText(subtitle)).toBeInTheDocument();
    expect(screen.queryByText('Admin Portal')).not.toBeInTheDocument();
  });

  it('requires both fields', async () => {
    renderWithProviders(<AdminLoginPage />, { route: '/admin/login' });
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(authApi.login).not.toHaveBeenCalled();
  });

  it('calls the admin endpoint, stores role=admin with the admin user and opens the dashboard', async () => {
    const admin = { id: 1, email: 'admin@dams.com', firstName: 'Clinic', lastName: 'Admin', role: 'admin' };
    authApi.login.mockResolvedValueOnce({ token: 'admin-token', admin });
    renderWithProviders(<AdminLoginPage />, { route: '/admin/login' });
    fillAndSubmit('admin@dams.com', 'Admin@1234');

    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith('/admin/dashboard', { replace: true }));
    expect(authApi.login).toHaveBeenCalledWith('admin', { email: 'admin@dams.com', password: 'Admin@1234' });
    expect(localStorage.getItem('token')).toBe('admin-token');
    expect(localStorage.getItem('role')).toBe('admin');
    expect(JSON.parse(localStorage.getItem('user'))).toEqual(admin);
  });

  it('shows the invalid-credentials message on 401', async () => {
    authApi.login.mockRejectedValueOnce(
      Object.assign(new Error('x'), { response: { status: 401, data: { message: 'Invalid credentials' } } })
    );
    renderWithProviders(<AdminLoginPage />, { route: '/admin/login' });
    fillAndSubmit('wrong@dams.com', 'badpass');
    expect(await screen.findByText(/invalid credentials/i)).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('explains a network failure instead of blaming the password', async () => {
    authApi.login.mockRejectedValueOnce(Object.assign(new Error('Network Error'), { request: {} }));
    renderWithProviders(<AdminLoginPage />, { route: '/admin/login' });
    fillAndSubmit('admin@dams.com', 'Admin@1234');
    expect(await screen.findByText(/Cannot reach the server/)).toBeInTheDocument();
  });

  it('sends a signed-in user to their dashboard', () => {
    renderWithProviders(<AdminLoginPage />, { route: '/admin/login', session: { role: 'admin', user: {} } });
    expect(screen.getByTestId('navigated-away')).toBeInTheDocument();
  });
});
