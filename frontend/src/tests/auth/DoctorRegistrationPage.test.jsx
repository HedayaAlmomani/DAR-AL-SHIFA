import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor } from '@testing-library/react';
import DoctorRegistrationPage from '../../pages/auth/DoctorRegistrationPage';
import { renderWithProviders } from '../renderWithProviders';
import { authApi } from '../../services/auth';

// Shared CI machines can be slow: give async queries more room than the 1s default.
configure({ asyncUtilTimeout: 5000 });

vi.mock('../../services/auth', async (importOriginal) => ({
  ...(await importOriginal()),
  authApi: { registerDoctor: vi.fn() },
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
const pickSpecialisation = async (name) => {
  fireEvent.mouseDown(screen.getByLabelText('Specialisation'));
  fireEvent.click(await screen.findByTitle(name));
};
const fillValid = async () => {
  change('First Name', 'Ann');
  change('Last Name', 'Perera');
  change('Phone Number', '0771234567');
  change('Email Address', 'ann@clinic.com');
  change('Password', 'Doctor1234');
  await pickSpecialisation('Cardiology');
};
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));

describe('DoctorRegistrationPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders every field of the old form', async () => {
    renderWithProviders(<DoctorRegistrationPage />, { route: '/doctor/register' });
    for (const label of ['First Name', 'Last Name', 'Phone Number', 'Email Address', 'Password', 'Specialisation']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    fireEvent.mouseDown(screen.getByLabelText('Specialisation'));
    for (const s of ['Cardiology', 'Dermatology', 'Neurology', 'Pediatrics', 'General Practice', 'Orthopedics', 'Psychiatry']) {
      expect(await screen.findByTitle(s)).toBeInTheDocument();
    }
  });

  it('validates every field in the same way as the old page and the backend', async () => {
    renderWithProviders(<DoctorRegistrationPage />, { route: '/doctor/register' });
    submit();
    expect(await screen.findByText('First name is required')).toBeInTheDocument();
    expect(screen.getByText('Last name is required')).toBeInTheDocument();
    expect(screen.getByText('Phone number is required')).toBeInTheDocument();
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(screen.getByText('Please select a specialisation')).toBeInTheDocument();

    change('Email Address', 'not-an-email');
    change('Password', 'nodigits!');
    submit();
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 8 characters and include a number')).toBeInTheDocument();
    expect(authApi.registerDoctor).not.toHaveBeenCalled();
  });

  it('submits the application and shows the awaiting-approval result', async () => {
    authApi.registerDoctor.mockResolvedValueOnce({
      success: true,
      message: 'Doctor registered successfully. Your account is pending approval.',
      doctor: { id: 9, firstName: 'Ann', lastName: 'Perera', email: 'ann@clinic.com', status: 'PENDING' },
    });
    renderWithProviders(<DoctorRegistrationPage />, { route: '/doctor/register' });
    await fillValid();
    fireEvent.click(screen.getByLabelText('Remember me'));
    submit();

    await waitFor(() =>
      expect(authApi.registerDoctor).toHaveBeenCalledWith({
        firstName: 'Ann',
        lastName: 'Perera',
        phone: '+94771234567',
        email: 'ann@clinic.com',
        password: 'Doctor1234',
        specialisation: 'Cardiology',
      })
    );
    expect(await screen.findByText('Application submitted', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('Registration successful! Your account is pending approval.')).toBeInTheDocument();
    expect(screen.getByText(/Ann Perera \(ann@clinic\.com\)/)).toBeInTheDocument();
    expect(localStorage.getItem('rememberedEmail')).toBe('ann@clinic.com');

    fireEvent.click(screen.getByRole('button', { name: 'Go to login' }));
    expect(navigateSpy).toHaveBeenCalledWith('/login', { state: { role: 'doctor', email: 'ann@clinic.com' } });
  });

  it('keeps the form and shows the server error when registration fails', async () => {
    authApi.registerDoctor.mockRejectedValueOnce(
      Object.assign(new Error('x'), { response: { status: 409, data: { message: 'Email already exists' } } })
    );
    renderWithProviders(<DoctorRegistrationPage />, { route: '/doctor/register' });
    await fillValid();
    submit();
    expect((await screen.findAllByText('Email already exists')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Sign Up' })).toBeInTheDocument();
  });
});
