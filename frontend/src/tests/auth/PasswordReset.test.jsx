import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor } from '@testing-library/react';
import ForgotPasswordPage from '../../pages/auth/ForgotPasswordPage';
import ResetLinkSentPage from '../../pages/auth/ResetLinkSentPage';
import ResetPasswordPage from '../../pages/auth/ResetPasswordPage';
import PasswordUpdatedPage from '../../pages/auth/PasswordUpdatedPage';
import { renderWithProviders } from '../renderWithProviders';
import { authApi } from '../../services/auth';

// Shared CI machines can be slow: give async queries more room than the 1s default.
configure({ asyncUtilTimeout: 5000 });

vi.mock('../../services/auth', async (importOriginal) => ({
  ...(await importOriginal()),
  authApi: { forgotPassword: vi.fn(), resetPassword: vi.fn() },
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

const httpError = (status, message) => Object.assign(new Error('x'), { response: { status, data: { success: false, message } } });

describe('ForgotPasswordPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders the request form and the back-to-login link', () => {
    renderWithProviders(<ForgotPasswordPage />, { route: '/forgot-password' });
    expect(screen.getByPlaceholderText('Enter your email address')).toHaveAttribute('type', 'email');
    expect(screen.getByRole('button', { name: 'Send reset link' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to login' })).toHaveAttribute('href', '/login');
  });

  it('requires a valid email', async () => {
    renderWithProviders(<ForgotPasswordPage />, { route: '/forgot-password' });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(authApi.forgotPassword).not.toHaveBeenCalled();
  });

  it('sends the request, shows "Sending..." and opens the sent screen with the email', async () => {
    let resolve;
    authApi.forgotPassword.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
    renderWithProviders(<ForgotPasswordPage />, { route: '/forgot-password' });
    fireEvent.change(screen.getByPlaceholderText('Enter your email address'), { target: { value: ' test@gmail.com ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByRole('button', { name: /Sending\.\.\./ })).toBeInTheDocument();
    expect(authApi.forgotPassword).toHaveBeenCalledWith('test@gmail.com');
    resolve({ success: true });
    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith('/forgot-password/sent', { state: { email: 'test@gmail.com' } }));
  });

  it('shows the server error when the request fails', async () => {
    authApi.forgotPassword.mockRejectedValueOnce(httpError(429, 'Too many requests. Please try again later.'));
    renderWithProviders(<ForgotPasswordPage />, { route: '/forgot-password' });
    fireEvent.change(screen.getByPlaceholderText('Enter your email address'), { target: { value: 'test@gmail.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText('Too many requests. Please try again later.')).toBeInTheDocument();
    expect(navigateSpy).not.toHaveBeenCalled();
  });
});

describe('ResetLinkSentPage', () => {
  it('confirms the email the link was sent to', () => {
    renderWithProviders(<ResetLinkSentPage />, { route: '/forgot-password/sent', state: { email: 'test@gmail.com' } });
    expect(screen.getByText('test@gmail.com')).toBeInTheDocument();
    expect(screen.getByText('Reset link sent successfully')).toBeInTheDocument();
    expect(screen.getByText('Check your email to continue.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Send another link' })).toHaveAttribute('href', '/forgot-password');
  });

  it('falls back to the generic text and goes back to login', () => {
    renderWithProviders(<ResetLinkSentPage />, { route: '/forgot-password/sent' });
    expect(screen.getByText(/sent a password reset link to your registered email address/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to login' }));
    expect(screen.getByTestId('navigated-away')).toBeInTheDocument();
  });
});

describe('ResetPasswordPage', () => {
  beforeEach(() => vi.clearAllMocks());
  const route = '/forgot-password/reset?token=abc123';
  const fill = (password, confirm) => {
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: password } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: confirm } });
  };
  const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));

  it('blocks the form when the link has no token', () => {
    renderWithProviders(<ResetPasswordPage />, { route: '/forgot-password/reset' });
    expect(screen.getByText('Invalid or missing reset token')).toBeInTheDocument();
    expect(screen.getByLabelText('New password')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reset password' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Request a new link' }));
    expect(navigateSpy).toHaveBeenCalledWith('/forgot-password');
  });

  it('validates matching passwords of at least 8 characters', async () => {
    renderWithProviders(<ResetPasswordPage />, { route, path: '/forgot-password/reset' });
    fill('short', 'short');
    submit();
    expect(await screen.findByText('Password must be at least 8 characters')).toBeInTheDocument();
    fill('longenough1', 'different1');
    submit();
    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();
    expect(authApi.resetPassword).not.toHaveBeenCalled();
  });

  it('shows a strength meter', async () => {
    renderWithProviders(<ResetPasswordPage />, { route, path: '/forgot-password/reset' });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'abc' } });
    expect(await screen.findByText('Weak')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'Abcdefgh12!xyz' } });
    expect(await screen.findByText('Strong')).toBeInTheDocument();
  });

  it('resets the password with the token and opens the success screen', async () => {
    authApi.resetPassword.mockResolvedValueOnce({ success: true });
    renderWithProviders(<ResetPasswordPage />, { route, path: '/forgot-password/reset' });
    fill('NewPassword1', 'NewPassword1');
    submit();
    await waitFor(() => expect(authApi.resetPassword).toHaveBeenCalledWith({ token: 'abc123', password: 'NewPassword1' }));
    await waitFor(() => expect(navigateSpy).toHaveBeenCalledWith('/forgot-password/resetsuccess', { replace: true }));
  });

  it('explains an invalid or expired token and offers a new link', async () => {
    authApi.resetPassword.mockRejectedValueOnce(httpError(400, 'Invalid or expired reset token'));
    renderWithProviders(<ResetPasswordPage />, { route, path: '/forgot-password/reset' });
    fill('NewPassword1', 'NewPassword1');
    submit();
    expect(await screen.findByText('This reset link is invalid or has expired')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Request a new link' })).toBeInTheDocument();
  });
});

describe('PasswordUpdatedPage', () => {
  it('confirms the update and goes to login', () => {
    renderWithProviders(<PasswordUpdatedPage />, { route: '/forgot-password/resetsuccess' });
    expect(screen.getByText('Password updated successfully')).toBeInTheDocument();
    expect(screen.getByText(/Please login with your new password/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Go to login' }));
    expect(navigateSpy).toHaveBeenCalledWith('/login', { replace: true });
  });
});
