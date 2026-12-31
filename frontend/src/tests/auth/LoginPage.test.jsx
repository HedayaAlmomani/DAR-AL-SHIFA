import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor } from '@testing-library/react';
import LoginPage from '../../pages/auth/LoginPage';
import { renderWithProviders } from '../renderWithProviders';
import { authApi } from '../../services/auth';
import i18n from '../../i18n/config';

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

const fill = (email, password) => {
  fireEvent.change(screen.getByLabelText('Email Address'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Your Password'), { target: { value: password } });
};
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Log in' }));

const httpError = (status, message) => Object.assign(new Error('Request failed'), { response: { status, data: { message } } });

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the form, role switch and every link of the old page', () => {
    renderWithProviders(<LoginPage />, { route: '/login' });
    expect(screen.getByLabelText('Email Address')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Your Password')).toHaveAttribute('type', 'password');
    expect(screen.getByRole('radio', { name: /Patient/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Doctor/ })).not.toBeChecked();
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/register');
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/forgot-password');
    expect(screen.getByRole('link', { name: 'Register as Doctor' })).toHaveAttribute('href', '/doctor/register');
    expect(screen.getByRole('link', { name: /admin portal/i })).toHaveAttribute('href', '/admin/login');
    expect(screen.getByLabelText('Remember me')).toBeInTheDocument();
  });

  it('shows the split-screen design: brand panel, welcome card and language/theme controls', () => {
    renderWithProviders(<LoginPage />, { route: '/login' });
    expect(screen.getByRole('heading', { name: /Better Care,\s*A Healthier Life/ })).toBeInTheDocument();
    expect(screen.getByText('Easy Booking')).toBeInTheDocument();
    expect(screen.getByText('Trusted Care')).toBeInTheDocument();
    expect(screen.getByText('Health Tracking')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Welcome Back!' })).toBeInTheDocument();
    expect(screen.getByText('Sign in to your account to continue')).toBeInTheDocument();
    expect(screen.getByLabelText('Language')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
    // Placeholders like the reference; the labels remain for screen readers.
    expect(screen.getByPlaceholderText('Email Address')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Password')).toBeInTheDocument();
    // Only features the app has: no social sign-in.
    expect(screen.queryByText(/Google|Microsoft|continue with/i)).toBeNull();
  });

  it('blocks submission when email or password is missing', async () => {
    renderWithProviders(<LoginPage />, { route: '/login' });
    submit();
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    fill('not-an-email', 'x');
    submit();
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(authApi.login).not.toHaveBeenCalled();
  });

  it('signs a patient in, stores the session and opens the patient dashboard', async () => {
    const patient = { id: 3, firstName: 'John', lastName: 'Doe', email: 'john@test.com' };
    authApi.login.mockResolvedValueOnce({ token: 'patient-token', patient });
    renderWithProviders(<LoginPage />, { route: '/login' });
    fill(' john@test.com ', 'Patient@123');
    submit();

    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith('/patient/dashboard', { replace: true }));
    expect(authApi.login).toHaveBeenCalledWith('patient', { email: 'john@test.com', password: 'Patient@123' });
    expect(localStorage.getItem('token')).toBe('patient-token');
    expect(localStorage.getItem('role')).toBe('patient');
    expect(JSON.parse(localStorage.getItem('user'))).toEqual(patient);
    expect(screen.getByTestId('navigated-away')).toBeInTheDocument();
  });

  it('signs a doctor in through the doctor endpoint', async () => {
    const doctor = { id: 7, firstName: 'Ann', lastName: 'Smith', email: 'dr@test.com' };
    authApi.login.mockResolvedValueOnce({ token: 'doctor-token', doctor });
    renderWithProviders(<LoginPage />, { route: '/login' });
    fireEvent.click(screen.getByRole('radio', { name: /Doctor/ }));
    expect(screen.getByText(/Manage your schedule/)).toBeInTheDocument();
    fill('dr@test.com', 'Doctor@1234');
    submit();

    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith('/doctor/dashboard', { replace: true }));
    expect(authApi.login).toHaveBeenCalledWith('doctor', { email: 'dr@test.com', password: 'Doctor@1234' });
    expect(localStorage.getItem('role')).toBe('doctor');
    expect(JSON.parse(localStorage.getItem('user'))).toEqual(doctor);
  });

  it('returns to the page that required a login', async () => {
    authApi.login.mockResolvedValueOnce({ token: 't', patient: { id: 1 } });
    renderWithProviders(<LoginPage />, { route: '/login', state: { from: '/patient/billing?tab=paid' } });
    fill('john@test.com', 'Patient@123');
    submit();
    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith('/patient/billing?tab=paid', { replace: true }));
  });

  it('ignores an external "from" address', async () => {
    authApi.login.mockResolvedValueOnce({ token: 't', patient: { id: 1 } });
    renderWithProviders(<LoginPage />, { route: '/login', state: { from: '//evil.example.com' } });
    fill('john@test.com', 'Patient@123');
    submit();
    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith('/patient/dashboard', { replace: true }));
  });

  it('shows a translated message for wrong credentials (401)', async () => {
    authApi.login.mockRejectedValueOnce(httpError(401, 'Invalid credentials'));
    renderWithProviders(<LoginPage />, { route: '/login' });
    fill('wrong@test.com', 'wrongpassword');
    submit();
    expect(await screen.findByText(/Invalid credentials\. Please check your email and password\./)).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
    expect(screen.queryByTestId('navigated-away')).not.toBeInTheDocument();
  });

  it("shows the server's reason for a blocked doctor (403)", async () => {
    authApi.login.mockRejectedValueOnce(httpError(403, 'Your account is awaiting approval from the administrator'));
    renderWithProviders(<LoginPage />, { route: '/login' });
    fireEvent.click(screen.getByRole('radio', { name: /Doctor/ }));
    fill('dr@test.com', 'password123');
    submit();
    expect(await screen.findByText('Your account is awaiting approval from the administrator')).toBeInTheDocument();
  });

  it('sends a signed-in user straight to their dashboard', () => {
    renderWithProviders(<LoginPage />, { route: '/login', session: { role: 'doctor', user: { firstName: 'Ann' } } });
    expect(screen.getByTestId('navigated-away')).toBeInTheDocument();
  });

  it('remembers the email when "Remember me" is ticked and pre-fills it next time', async () => {
    authApi.login.mockResolvedValueOnce({ token: 't', patient: { id: 1 } });
    const { unmount } = renderWithProviders(<LoginPage />, { route: '/login' });
    fill('john@test.com', 'Patient@123');
    fireEvent.click(screen.getByLabelText('Remember me'));
    submit();
    await waitFor(() => expect(localStorage.getItem('rememberedEmail')).toBe('john@test.com'));
    unmount();
    localStorage.removeItem('token');
    localStorage.removeItem('role');

    renderWithProviders(<LoginPage />, { route: '/login' });
    expect(screen.getByLabelText('Email Address')).toHaveValue('john@test.com');
    expect(screen.getByLabelText('Remember me')).toBeChecked();
  });

  it('renders in Arabic, right to left', async () => {
    await i18n.changeLanguage('ar');
    try {
      renderWithProviders(<LoginPage />, { route: '/login' });
      expect(screen.getByRole('button', { name: 'تسجيل الدخول' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: /مريض/ })).toBeChecked();
      expect(screen.getByLabelText('البريد الإلكتروني')).toBeInTheDocument();
      await waitFor(() => expect(document.documentElement.dir).toBe('rtl'));
    } finally {
      await i18n.changeLanguage('en');
    }
  });

  it('shows the registration notice and pre-fills the new email', () => {
    renderWithProviders(<LoginPage />, { route: '/login', state: { notice: 'registered', email: 'new@test.com' } });
    expect(screen.getByText(/Registration successful!/)).toBeInTheDocument();
    expect(screen.getByLabelText('Email Address')).toHaveValue('new@test.com');
  });
});
