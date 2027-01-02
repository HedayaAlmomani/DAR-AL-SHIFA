import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import LoginPage from '../../pages/auth/LoginPage';
import AdminLoginPage from '../../pages/auth/AdminLoginPage';
import RegisterPage from '../../pages/auth/RegisterPage';
import DoctorRegistrationPage from '../../pages/auth/DoctorRegistrationPage';
import ClinicRegistrationPage from '../../pages/auth/ClinicRegistrationPage';
import ForgotPasswordPage from '../../pages/auth/ForgotPasswordPage';
import { renderWithProviders } from '../renderWithProviders';

// The doctor form lists clinics to apply to.
vi.mock('../../services/clinics', async (importOriginal) => ({
  ...(await importOriginal()),
  clinicsApi: { list: vi.fn(), forDoctorSignup: vi.fn(async () => ({ success: true, clinics: [] })), get: vi.fn() },
}));

const CARE = 'Better Care,\nA Healthier Life';
const CLINIC = 'Run Your Clinic,\nAll in One Place';

// Every sign-in and sign-up page uses the login page's layout (AuthShell).
const PAGES = [
  { name: 'patient and doctor login', Page: LoginPage, route: '/login', title: 'Welcome Back!', submit: 'Log in', brand: CARE },
  { name: 'clinic and super admin login', Page: AdminLoginPage, route: '/admin/login', title: 'Welcome back', submit: 'Log in', brand: CLINIC },
  { name: 'patient sign-up', Page: RegisterPage, route: '/register', title: 'Hey there, create your account', submit: 'Sign Up', brand: CARE },
  { name: 'doctor sign-up', Page: DoctorRegistrationPage, route: '/doctor/register', title: 'Doctor Registration', submit: 'Sign Up', brand: CARE },
  { name: 'clinic registration', Page: ClinicRegistrationPage, route: '/register/clinic', title: 'Register your clinic', submit: 'Next', brand: CLINIC },
  { name: 'forgot password', Page: ForgotPasswordPage, route: '/forgot-password', title: 'Forgot Your Password?', submit: 'Send reset link', brand: CARE },
];

describe('Sign-in and sign-up pages share one layout', () => {
  it.each(PAGES)('$name', async (page) => {
    const { Page, route, title, submit, brand } = page;
    renderWithProviders(<Page />, { route });

    // Brand panel with the message for its audience, and the decorative doctor picture.
    const panel = document.querySelector('.login-split__brand');
    expect(panel).toBeInTheDocument();
    expect(within(panel).getByRole('heading', { level: 1 })).toHaveTextContent(brand.replace('\n', ' '));

    // The same card: logo, a level-2 title and the gradient main button.
    const card = document.querySelector('.login-card');
    expect(within(card).getByRole('link', { name: 'Dar Al Shifa' })).toBeInTheDocument();
    expect(within(card).getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
    expect(await within(card).findByRole('button', { name: submit })).toHaveClass('login-card__submit');

    // The same controls around it.
    expect(screen.getByRole('button', { name: 'Language' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dark mode' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
  });
});
