import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor } from '@testing-library/react';
import DoctorRegistrationPage from '../../pages/auth/DoctorRegistrationPage';
import { renderWithProviders } from '../renderWithProviders';
import { authApi } from '../../services/auth';
import { specialtiesApi } from '../../services/specialties';
import { TEST_SPECIALTIES } from '../specialtiesFixture';
import { subscriptionsApi } from '../../services/subscriptions';
import { clinicsApi } from '../../services/clinics';

// Shared CI machines can be slow: give async queries more room than the 1s default.
configure({ asyncUtilTimeout: 5000 });

vi.mock('../../services/auth', async (importOriginal) => ({
  ...(await importOriginal()),
  authApi: { registerDoctor: vi.fn() },
}));

// The clinic picker lists the clinics a doctor can join (GET /auth/doctor/clinics),
// not the public directory patients browse.
vi.mock('../../services/clinics', async (importOriginal) => ({
  ...(await importOriginal()),
  clinicsApi: {
    list: vi.fn(),
    forDoctorSignup: vi.fn(async () => ({
      success: true,
      clinics: [
        { id: 2, slug: 'irbid-specialty', name: 'Irbid Specialty Clinics', nameAr: 'عيادات إربد التخصصية', city: 'Irbid' },
        { id: 3, slug: 'zarqa-women-children', name: 'Zarqa Women & Children Clinic', nameAr: null, city: 'Zarqa' },
        // A new clinic with no approved doctors yet: not in the directory, but doctors can join it.
        { id: 4, slug: 'hedaya-clinic', name: 'Hedaya Clinic', nameAr: null, city: 'Amman' },
      ],
    })),
    get: vi.fn(),
  },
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
// The list is long: type to narrow it, then pick.
const pickSpecialisation = async (name) => {
  const select = screen.getByLabelText('Specialisation');
  fireEvent.mouseDown(select);
  fireEvent.change(select, { target: { value: name } });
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
    // The specialities come from the API (GET /specialties), alphabetically, and can be searched.
    const select = screen.getByLabelText('Specialisation');
    fireEvent.mouseDown(select);
    for (const s of ['Anesthesiology', 'Cardiology', 'Dermatology', 'ENT', 'General Practice']) {
      expect(await screen.findByTitle(s)).toBeInTheDocument();
    }
    fireEvent.change(select, { target: { value: 'Pedia' } });
    expect(await screen.findByTitle('Pediatrics')).toBeInTheDocument();
    expect(screen.queryByTitle('Cardiology')).toBeNull();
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
    expect(await screen.findByText('Application submitted', { selector: 'h2' })).toBeInTheDocument();
    expect(screen.getByText('Registration successful! Your account is pending approval.')).toBeInTheDocument();
    expect(screen.getByText(/Ann Perera \(ann@clinic\.com\)/)).toBeInTheDocument();
    expect(localStorage.getItem('rememberedEmail')).toBe('ann@clinic.com');

    fireEvent.click(screen.getByRole('button', { name: 'Go to login' }));
    expect(navigateSpy).toHaveBeenCalledWith('/login', { state: { role: 'doctor', email: 'ann@clinic.com' } });
  });

  it('applies to the clinic chosen in the picker', async () => {
    authApi.registerDoctor.mockResolvedValueOnce({ success: true, doctor: { id: 9, firstName: 'Ann', lastName: 'Perera', email: 'ann@clinic.com' } });
    renderWithProviders(<DoctorRegistrationPage />, { route: '/doctor/register' });
    await fillValid();
    const clinic = screen.getByLabelText(/^Clinic/);
    fireEvent.mouseDown(clinic);
    fireEvent.click(await screen.findByTitle('Zarqa Women & Children Clinic · Zarqa'));
    submit();
    await waitFor(() => expect(authApi.registerDoctor).toHaveBeenCalledTimes(1));
    expect(authApi.registerDoctor.mock.calls[0][0].clinicSlug).toBe('zarqa-women-children');
  });

  it("lists clinics a doctor can join, including new ones without doctors, not the patients' directory", async () => {
    authApi.registerDoctor.mockResolvedValueOnce({ success: true, doctor: { id: 9, firstName: 'Ann', lastName: 'Perera', email: 'ann@clinic.com' } });
    renderWithProviders(<DoctorRegistrationPage />, { route: '/doctor/register' });
    await fillValid();
    fireEvent.mouseDown(screen.getByLabelText(/^Clinic/));
    fireEvent.click(await screen.findByTitle('Hedaya Clinic · Amman'));
    submit();
    await waitFor(() => expect(authApi.registerDoctor).toHaveBeenCalledTimes(1));
    expect(authApi.registerDoctor.mock.calls[0][0].clinicSlug).toBe('hedaya-clinic');
    expect(clinicsApi.forDoctorSignup).toHaveBeenCalled();
    expect(clinicsApi.list).not.toHaveBeenCalled();
  });

  it("joins the clinic from its admin's link, even one not listed yet", async () => {
    subscriptionsApi.joinableClinic.mockResolvedValueOnce({ success: true, clinic: { id: 9, slug: 'al-noor', name: 'Al Noor Clinic', nameAr: null, city: 'Irbid' } });
    authApi.registerDoctor.mockResolvedValueOnce({ success: true, doctor: { id: 9, firstName: 'Ann', lastName: 'Perera', email: 'ann@clinic.com' } });
    renderWithProviders(<DoctorRegistrationPage />, { route: '/doctor/register?clinic=Al-Noor', path: '/doctor/register' });
    expect(await screen.findByText(/You're applying to join Al Noor Clinic \(Irbid\)/)).toBeInTheDocument();
    expect(subscriptionsApi.joinableClinic).toHaveBeenCalledWith('al-noor');
    expect(screen.queryByLabelText(/^Clinic/)).not.toBeInTheDocument();
    await fillValid();
    submit();
    await waitFor(() => expect(authApi.registerDoctor).toHaveBeenCalledTimes(1));
    expect(authApi.registerDoctor.mock.calls[0][0].clinicSlug).toBe('al-noor');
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

  it('offers a speciality an admin added and sends its English name', async () => {
    specialtiesApi.list.mockResolvedValueOnce({ success: true, specialties: [...TEST_SPECIALTIES, { id: 16, name: 'Endocrinology', nameAr: 'الغدد الصماء', doctorCount: 0 }] });
    authApi.registerDoctor.mockResolvedValue({ success: true, doctor: { firstName: 'Ann', lastName: 'Perera', email: 'ann@clinic.com' } });
    renderWithProviders(<DoctorRegistrationPage />, { route: '/doctor/register' });
    change('First Name', 'Ann');
    change('Last Name', 'Perera');
    change('Phone Number', '0771234567');
    change('Email Address', 'ann@clinic.com');
    change('Password', 'Doctor1234');
    await pickSpecialisation('Endocrinology');
    submit();
    await waitFor(() => expect(authApi.registerDoctor).toHaveBeenCalledWith(expect.objectContaining({ specialisation: 'Endocrinology' })));
  });
});
