import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import PatientProfilePage from '../../pages/account/PatientProfilePage';
import { renderWithProviders } from '../renderWithProviders';
import { accountApi } from '../../services/account';

// Shared CI machines can be slow: give async queries more room than the 1s default.
configure({ asyncUtilTimeout: 5000 });

vi.mock('../../services/account', async (importOriginal) => ({
  ...(await importOriginal()),
  accountApi: {
    getPatientProfile: vi.fn(),
    updatePatientProfile: vi.fn(),
    changePatientPassword: vi.fn(),
    deletePatientAccount: vi.fn(),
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

const patient = {
  id: 1,
  firstName: 'John',
  lastName: 'Smith',
  email: 'john@test.com',
  phone: '0771234567',
  address: '123 Main St, Colombo',
  dateOfBirth: '2000-01-15T00:00:00.000Z',
  createdAt: '2025-03-02T10:00:00.000Z',
  noShowCount: 0,
  repeatNoShow: false,
  noShows: [],
};
// GET /patient/profile for a patient the doctor marked as No-Show (latest first).
const missed = [
  { appointmentId: 21, date: '2026-05-04T00:00:00.000Z', time: '09:30 AM', doctorName: 'Dr. Priya Patel', specialisation: 'Dermatology' },
  { appointmentId: 12, date: '2026-02-10T00:00:00.000Z', time: '02:00 PM', doctorName: 'Dr. John Smith', specialisation: 'Cardiology' },
];
const session = { role: 'patient', user: { id: 1, firstName: 'John', lastName: 'Smith', email: 'john@test.com' } };
const renderPage = () => renderWithProviders(<PatientProfilePage />, { route: '/patient/profile', session });

const openEditor = async () => {
  fireEvent.click((await screen.findAllByRole('button', { name: /Edit/ }))[0]);
  return screen.findByText('Edit Personal Information');
};

describe('PatientProfilePage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows a loading skeleton first', () => {
    accountApi.getPatientProfile.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(document.querySelector('[aria-busy="true"] .ant-skeleton')).not.toBeNull();
  });

  it('renders every field of the old profile view', async () => {
    accountApi.getPatientProfile.mockResolvedValueOnce(patient);
    renderPage();
    expect(await screen.findByText('Personal Information')).toBeInTheDocument();
    expect(screen.getAllByText('John Smith').length).toBeGreaterThan(0);
    expect(screen.getAllByText('john@test.com').length).toBeGreaterThan(0);
    expect(screen.getByText('0771234567')).toBeInTheDocument();
    expect(screen.getAllByText('123 Main St, Colombo').length).toBeGreaterThan(0);
    expect(screen.getByText('15 January 2000')).toBeInTheDocument();
    expect(screen.getByText(/\d+ years/)).toBeInTheDocument();
    // Member since: the Account card shows the month in full, the header card a short figure.
    expect(screen.getAllByText('Member since')).toHaveLength(2);
    expect(screen.getByText('March 2025')).toBeInTheDocument();
    expect(within(screen.getByTestId('profile-summary')).getByText('Mar 2025')).toBeInTheDocument();
    expect(screen.getByText('Patient account')).toBeInTheDocument();
    expect(screen.getByText('Danger Zone')).toBeInTheDocument();
    // The page title is kept for screen readers only, as on the doctor profile.
    expect(screen.getByRole('heading', { level: 1, name: 'My Profile' })).toHaveClass('patient-profile__sr-only');
  });

  it('shows no No-Show warning when every visit was attended', async () => {
    accountApi.getPatientProfile.mockResolvedValueOnce(patient);
    renderPage();
    expect(await screen.findByText('Personal Information')).toBeInTheDocument();
    expect(screen.queryByTestId('profile-no-show-alert')).not.toBeInTheDocument();
  });

  it('shows a red alert with the missed appointments', async () => {
    accountApi.getPatientProfile.mockResolvedValueOnce({ ...patient, noShowCount: 1, repeatNoShow: false, noShows: missed.slice(0, 1) });
    renderPage();
    const alert = await screen.findByTestId('profile-no-show-alert');
    expect(alert).toHaveClass('ant-alert-error');
    expect(within(alert).getByText('You have missed 1 appointment')).toBeInTheDocument();
    const items = within(alert).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('Mon, 4 May 2026');
    expect(items[0]).toHaveTextContent('09:30 AM');
    expect(items[0]).toHaveTextContent('Dr. Priya Patel');
    expect(items[0]).toHaveTextContent('Dermatology');
    expect(within(alert).queryByTestId('repeat-no-show-warning')).not.toBeInTheDocument();
  });

  it('warns about repeated no-shows and links to the appointment history', async () => {
    accountApi.getPatientProfile.mockResolvedValueOnce({ ...patient, noShowCount: 3, repeatNoShow: true, noShows: missed });
    renderPage();
    const alert = await screen.findByTestId('profile-no-show-alert');
    expect(within(alert).getByText('You have missed 3 appointments')).toBeInTheDocument();
    expect(within(alert).getByTestId('repeat-no-show-warning')).toHaveTextContent(
      'Repeated no-shows may affect your future bookings.'
    );
    expect(within(alert).getAllByRole('listitem')).toHaveLength(2);
    expect(within(alert).getByText('Plus 1 earlier missed appointment')).toBeInTheDocument();
    fireEvent.click(within(alert).getByRole('button', { name: /View appointment history/ }));
    expect(navigateSpy).toHaveBeenCalledWith('/patient/appointment-history');
  });

  it('shows "Not provided" for empty optional fields', async () => {
    accountApi.getPatientProfile.mockResolvedValueOnce({ ...patient, address: null, dateOfBirth: null });
    renderPage();
    expect((await screen.findAllByText('Not provided')).length).toBe(3);
  });

  it('shows an error with a working retry', async () => {
    accountApi.getPatientProfile.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce(patient);
    renderPage();
    expect(await screen.findByText('Failed to load profile.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Personal Information')).toBeInTheDocument();
    expect(accountApi.getPatientProfile).toHaveBeenCalledTimes(2);
  });

  it('switches to the edit form with the email locked, and back on cancel', async () => {
    accountApi.getPatientProfile.mockResolvedValueOnce(patient);
    renderPage();
    await openEditor();
    expect(screen.getByLabelText('First name')).toHaveValue('John');
    expect(screen.getByLabelText('Last name')).toHaveValue('Smith');
    expect(screen.getByLabelText('Phone Number')).toHaveValue('0771234567');
    expect(screen.getByLabelText(/^Address/)).toHaveValue('123 Main St, Colombo');
    expect(screen.getByLabelText(/^Date of Birth/)).toHaveValue('15 Jan 2000');
    expect(screen.getByLabelText('Email Address')).toBeDisabled();
    expect(screen.getByText(/cannot be changed/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('Personal Information')).toBeInTheDocument();
    expect(accountApi.updatePatientProfile).not.toHaveBeenCalled();
  });

  it('saves the profile, updates the signed-in name and returns to the view', async () => {
    accountApi.getPatientProfile.mockResolvedValueOnce(patient);
    accountApi.updatePatientProfile.mockResolvedValueOnce({
      success: true,
      message: 'Profile updated successfully',
      patient: { ...patient, firstName: 'Johnny' },
    });
    renderPage();
    await openEditor();
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: ' Johnny ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(accountApi.updatePatientProfile).toHaveBeenCalledWith({
        firstName: 'Johnny',
        lastName: 'Smith',
        phone: '0771234567',
        address: '123 Main St, Colombo',
        dateOfBirth: '2000-01-15',
      })
    );
    expect(await screen.findByText('Profile updated successfully!')).toBeInTheDocument();
    expect(await screen.findByText('Personal Information')).toBeInTheDocument();
    expect(screen.getAllByText('Johnny Smith').length).toBeGreaterThan(0);
    expect(JSON.parse(localStorage.getItem('user')).firstName).toBe('Johnny');
  });

  it('validates required fields before saving', async () => {
    accountApi.getPatientProfile.mockResolvedValueOnce(patient);
    renderPage();
    await openEditor();
    fireEvent.change(screen.getByLabelText('First name'), { target: { value: '  ' } });
    fireEvent.change(screen.getByLabelText('Phone Number'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('First name is required')).toBeInTheDocument();
    expect(screen.getByText('Phone number is required')).toBeInTheDocument();
    expect(accountApi.updatePatientProfile).not.toHaveBeenCalled();
  });

  it('shows the server error when saving fails', async () => {
    accountApi.getPatientProfile.mockResolvedValueOnce(patient);
    accountApi.updatePatientProfile.mockRejectedValueOnce(
      Object.assign(new Error('x'), { response: { status: 400, data: { errors: [{ field: 'dateOfBirth', message: 'Invalid date format' }] } } })
    );
    renderPage();
    await openEditor();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect((await screen.findAllByText('Invalid date format')).length).toBeGreaterThan(0);
    expect(screen.getByText('Edit Personal Information')).toBeInTheDocument();
  });

  it('links to the delete-account page from the danger zone', async () => {
    accountApi.getPatientProfile.mockResolvedValueOnce(patient);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Delete Account/ }));
    expect(navigateSpy).toHaveBeenCalledWith('/patient/acc-delete');
  });

  it('changes the password, then signs out and asks to log in again', async () => {
    accountApi.getPatientProfile.mockResolvedValueOnce(patient);
    accountApi.changePatientPassword.mockResolvedValueOnce({ success: true });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Change password/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Current password'), { target: { value: 'Patient@123' } });
    fireEvent.change(within(dialog).getByLabelText('New password'), { target: { value: 'NewPass1234' } });
    fireEvent.change(within(dialog).getByLabelText('Confirm new password'), { target: { value: 'NewPass1234' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change password' }));

    await waitFor(() =>
      expect(accountApi.changePatientPassword).toHaveBeenCalledWith({ currentPassword: 'Patient@123', newPassword: 'NewPass1234' })
    );
    await waitFor(() =>
      expect(navigateSpy).toHaveBeenCalledWith('/login', {
        replace: true,
        state: { notice: 'passwordChanged', email: 'john@test.com' },
      })
    );
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('blocks a mismatched confirmation and shows a wrong current password on its field', async () => {
    accountApi.getPatientProfile.mockResolvedValueOnce(patient);
    accountApi.changePatientPassword.mockRejectedValueOnce(
      Object.assign(new Error('x'), { response: { status: 400, data: { success: false, message: 'Current password is incorrect' } } })
    );
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Change password/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Current password'), { target: { value: 'wrong' } });
    fireEvent.change(within(dialog).getByLabelText('New password'), { target: { value: 'NewPass1234' } });
    fireEvent.change(within(dialog).getByLabelText('Confirm new password'), { target: { value: 'Other1234' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change password' }));
    expect(await within(dialog).findByText('Passwords do not match')).toBeInTheDocument();
    expect(accountApi.changePatientPassword).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText('Confirm new password'), { target: { value: 'NewPass1234' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change password' }));
    expect((await within(dialog).findAllByText('Current password is incorrect')).length).toBeGreaterThan(0);
    expect(localStorage.getItem('token')).toBe('test-token');
  });
});
