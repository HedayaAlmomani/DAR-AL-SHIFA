import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor } from '@testing-library/react';
import RegisterPage from '../../pages/auth/RegisterPage';
import { renderWithProviders } from '../renderWithProviders';
import { authApi } from '../../services/auth';

// Shared CI machines can be slow: give async queries more room than the 1s default.
configure({ asyncUtilTimeout: 5000 });

vi.mock('../../services/auth', async (importOriginal) => ({
  ...(await importOriginal()),
  authApi: { registerPatient: vi.fn() },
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

const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fillValid = () => {
  change('First Name', ' John ');
  change('Last Name', 'Doe');
  change('Phone Number', '077 123 4567');
  change('Email Address', 'john@gmail.com');
  change('Password', 'password123');
};
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));

describe('RegisterPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders every field of the old form and the links', () => {
    renderWithProviders(<RegisterPage />, { route: '/register' });
    for (const label of ['First Name', 'Last Name', 'Phone Number', 'Email Address', 'Password']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('combobox', { name: 'Country code' })).toBeInTheDocument();
    expect(screen.getByText('+94')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Register as Doctor' })).toHaveAttribute('href', '/doctor/register');
    expect(screen.getByLabelText('Remember me')).toBeInTheDocument();
  });

  it('shows the backend-required fields as errors when the form is empty', async () => {
    renderWithProviders(<RegisterPage />, { route: '/register' });
    submit();
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('First name is required')).toBeInTheDocument();
    expect(screen.getByText('Last name is required')).toBeInTheDocument();
    expect(screen.getByText('Phone number is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(authApi.registerPatient).not.toHaveBeenCalled();
  });

  it('rejects a weak password and a bad email like the backend would', async () => {
    renderWithProviders(<RegisterPage />, { route: '/register' });
    fillValid();
    change('Password', 'weakpassword');
    change('Email Address', 'john@');
    submit();
    expect(await screen.findByText('Password must be at least 8 characters and include a number')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(authApi.registerPatient).not.toHaveBeenCalled();
  });

  it('registers with an international phone number and goes to the login page', async () => {
    authApi.registerPatient.mockResolvedValueOnce({ success: true, message: 'Patient registered successfully' });
    renderWithProviders(<RegisterPage />, { route: '/register' });
    fillValid();
    submit();

    await waitFor(() =>
      expect(authApi.registerPatient).toHaveBeenCalledWith({
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@gmail.com',
        password: 'password123',
        phone: '+94771234567',
      })
    );
    expect(await screen.findByText('Registration successful! Redirecting to login...')).toBeInTheDocument();
    expect(navigateSpy).toHaveBeenCalledWith('/login', {
      replace: true,
      state: { notice: 'registered', email: 'john@gmail.com', role: 'patient' },
    });
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('rememberedEmail')).toBeNull();
  });

  it('uses the selected country code', async () => {
    authApi.registerPatient.mockResolvedValueOnce({ success: true });
    renderWithProviders(<RegisterPage />, { route: '/register' });
    fillValid();
    const select = screen.getByRole('combobox', { name: 'Country code' });
    fireEvent.mouseDown(select);
    fireEvent.change(select, { target: { value: 'India' } });
    fireEvent.click(await screen.findByText('India'));
    submit();
    await waitFor(() => expect(authApi.registerPatient).toHaveBeenCalledWith(expect.objectContaining({ phone: '+91771234567' })));
  });

  it('shows the server message for a duplicate email', async () => {
    authApi.registerPatient.mockRejectedValueOnce(
      Object.assign(new Error('x'), { response: { status: 409, data: { message: 'Email already exists. Please use a different email.' } } })
    );
    renderWithProviders(<RegisterPage />, { route: '/register' });
    fillValid();
    submit();
    expect((await screen.findAllByText('Email already exists. Please use a different email.')).length).toBeGreaterThan(0);
    expect(navigateSpy).not.toHaveBeenCalled();
  });

  it('puts backend validation errors on the matching field', async () => {
    authApi.registerPatient.mockRejectedValueOnce(
      Object.assign(new Error('x'), {
        response: { status: 400, data: { errors: [{ field: 'phone', message: 'Phone number is required' }] } },
      })
    );
    renderWithProviders(<RegisterPage />, { route: '/register' });
    fillValid();
    submit();
    expect((await screen.findAllByText('Phone number is required')).length).toBeGreaterThan(0);
  });
});
