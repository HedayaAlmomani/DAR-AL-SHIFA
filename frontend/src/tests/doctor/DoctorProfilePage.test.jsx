import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../renderWithProviders';
import DoctorProfilePage from '../../pages/doctor/DoctorProfilePage';
import { doctorPortalApi } from '../../services/doctorPortal';
import { specialtiesApi } from '../../services/specialties';
import { TEST_SPECIALTIES } from '../specialtiesFixture';
import { expectModalClosed } from './helpers';

vi.mock('../../services/doctorPortal', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    doctorPortalApi: { profile: vi.fn(), updateProfile: vi.fn(), changePassword: vi.fn() },
  };
});

const baseDoctor = {
  id: 1,
  firstName: 'Kaveesha',
  lastName: 'Ekanayake',
  email: 'kaveesha@test.com',
  phone: '0771234567',
  specialisation: 'Cardiology',
  status: 'APPROVED',
  profileStatus: 'APPROVED',
  profilePhoto: '',
  bio: 'Experienced cardiologist',
  qualifications: 'MBBS, MD Cardiology',
  experience: '10 years',
  consultationFee: 2500,
  createdAt: '2026-03-17T00:00:00.000Z',
  updatedAt: '2026-03-17T00:00:00.000Z',
};

const session = { role: 'doctor', user: { id: 1, firstName: 'Kaveesha', lastName: 'Ekanayake' } };

const renderPage = (doctor = baseDoctor) => {
  doctorPortalApi.profile.mockResolvedValue({ success: true, doctor });
  return renderWithProviders(<DoctorProfilePage />, { route: '/doctor/profile', session });
};

const empty = { ...baseDoctor, profileStatus: 'NOT_SUBMITTED', bio: '', qualifications: '', experience: '', specialisation: '', consultationFee: null };

describe('DoctorProfilePage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders the doctor profile and fills the form', async () => {
    renderPage();
    expect(await screen.findByText('Dr. Kaveesha Ekanayake')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByLabelText('Bio')).toHaveValue('Experienced cardiologist');
    expect(screen.getByLabelText('Qualifications')).toHaveValue('MBBS, MD Cardiology');
    expect(screen.getByLabelText('Experience (years)')).toHaveValue('10 years');
    expect(screen.getByLabelText('Consultation Fee (Rs)')).toHaveValue('2500');
    expect(screen.getByLabelText('Specialization')).toBeInTheDocument();
    expect(screen.getAllByText('Cardiology').length).toBeGreaterThan(0);
    expect(screen.getByText('kaveesha@test.com')).toBeInTheDocument();
  });

  it.each([
    [{ status: 'PENDING', profileStatus: 'NOT_SUBMITTED' }, /pending admin approval/],
    [{ status: 'REJECTED', profileStatus: 'NOT_SUBMITTED' }, /Your account has been rejected/],
    [{ profileStatus: 'NOT_SUBMITTED' }, /Please complete your profile and submit it for review/],
    [{ profileStatus: 'PENDING_REVIEW' }, /Your profile is under review by admin/],
    [{ profileStatus: 'REJECTED' }, /Your profile was rejected/],
  ])('shows the right status banner for %o', async (changes, text) => {
    renderPage({ ...baseDoctor, ...changes });
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByText('Live, visible to patients')).toBeNull();
  });

  it('shows a live chip in the header card instead of a banner once the profile is live', async () => {
    renderPage();
    expect(await screen.findByText('Live, visible to patients')).toBeInTheDocument();
    expect(screen.queryByText(/Your profile is live and visible to patients/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('locks the form while the account is pending or the profile is under review', async () => {
    renderPage({ ...baseDoctor, status: 'PENDING', profileStatus: 'NOT_SUBMITTED' });
    expect(await screen.findByLabelText('Bio')).toBeDisabled();
    expect(screen.queryByText('Change Photo')).toBeNull();
    expect(screen.queryByRole('button', { name: /Discard Changes/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Submit for Review/ })).toBeDisabled();
  });

  it('locks the form when the profile is under review', async () => {
    renderPage({ ...baseDoctor, profileStatus: 'PENDING_REVIEW' });
    expect(await screen.findByLabelText('Bio')).toBeDisabled();
    expect(screen.getByLabelText('Qualifications')).toBeDisabled();
  });

  it('validates required fields and does not submit', async () => {
    renderPage(empty);
    fireEvent.click(await screen.findByRole('button', { name: /Submit for Review/ }));
    expect(await screen.findByText('Bio is required')).toBeInTheDocument();
    expect(screen.getByText('Qualifications are required')).toBeInTheDocument();
    expect(screen.getByText('Experience is required')).toBeInTheDocument();
    expect(screen.getByText('Specialisation is required')).toBeInTheDocument();
    expect(screen.getByText('Consultation fee is required')).toBeInTheDocument();
    expect(await screen.findByText('Please fill in all required fields')).toBeInTheDocument();
    expect(doctorPortalApi.updateProfile).not.toHaveBeenCalled();
  });

  it('submits for review with the original payload and updates the signed-in user', async () => {
    const doctor = { ...baseDoctor, profileStatus: 'NOT_SUBMITTED' };
    const updated = { ...doctor, bio: 'New bio', profileStatus: 'PENDING_REVIEW', updatedAt: '2026-03-18T00:00:00.000Z' };
    doctorPortalApi.updateProfile.mockResolvedValue({ success: true, message: 'Profile submitted for review successfully.', doctor: updated });
    renderPage(doctor);

    fireEvent.change(await screen.findByLabelText('Bio'), { target: { value: 'New bio' } });
    doctorPortalApi.profile.mockResolvedValue({ success: true, doctor: updated });
    fireEvent.click(screen.getByRole('button', { name: /Submit for Review/ }));

    await waitFor(() =>
      expect(doctorPortalApi.updateProfile).toHaveBeenCalledWith({
        bio: 'New bio',
        qualifications: 'MBBS, MD Cardiology',
        experience: '10 years',
        consultationFee: 2500,
        specialisation: 'Cardiology',
        profilePhoto: undefined,
      })
    );
    expect(await screen.findByText(/Profile submitted for review/)).toBeInTheDocument();
    expect(await screen.findByText(/Your profile is under review by admin/)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('user'))).toMatchObject({ firstName: 'Kaveesha', specialisation: 'Cardiology' });
  });

  it('lets the doctor switch to a speciality an admin added', async () => {
    specialtiesApi.list.mockResolvedValueOnce({ success: true, specialties: [...TEST_SPECIALTIES, { id: 16, name: 'Endocrinology', nameAr: 'الغدد الصماء', doctorCount: 0 }] });
    doctorPortalApi.updateProfile.mockResolvedValue({ success: true, doctor: { ...baseDoctor, specialisation: 'Endocrinology' } });
    renderPage();
    const select = await screen.findByLabelText('Specialization');
    fireEvent.mouseDown(select);
    fireEvent.change(select, { target: { value: 'Endo' } });
    fireEvent.click(await screen.findByTitle('Endocrinology'));
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));
    await waitFor(() => expect(doctorPortalApi.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ specialisation: 'Endocrinology' })));
  });

  it('keeps a speciality that is no longer in the list selectable', async () => {
    renderPage({ ...baseDoctor, specialisation: 'Sports Medicine' });
    expect((await screen.findAllByText('Sports Medicine')).length).toBeGreaterThan(0);
  });

  it('saves an already approved profile without sending it back to review', async () => {
    doctorPortalApi.updateProfile.mockResolvedValue({
      success: true,
      doctor: { ...baseDoctor, updatedAt: '2026-03-19T00:00:00.000Z' },
    });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Save Changes/ }));
    expect(await screen.findByText(/Your changes are live/)).toBeInTheDocument();
  });

  it('shows the server error when saving fails', async () => {
    doctorPortalApi.updateProfile.mockRejectedValue({ response: { data: { message: 'Failed to update profile. Please try again.' } } });
    renderPage({ ...baseDoctor, profileStatus: 'NOT_SUBMITTED' });
    fireEvent.click(await screen.findByRole('button', { name: /Submit for Review/ }));
    expect(await screen.findByText('Failed to update profile. Please try again.')).toBeInTheDocument();
  });

  it('discards changes and clears validation errors', async () => {
    renderPage({ ...baseDoctor, profileStatus: 'NOT_SUBMITTED' });
    const bio = await screen.findByLabelText('Bio');
    fireEvent.change(bio, { target: { value: '' } });
    expect(await screen.findByText('Bio is required')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Discard Changes/ }));
    await waitFor(() => expect(screen.getByLabelText('Bio')).toHaveValue('Experienced cardiologist'));
    expect(screen.queryByText('Bio is required')).toBeNull();
  });

  it('changes the photo through the photo modal and sends it with the profile', async () => {
    doctorPortalApi.updateProfile.mockResolvedValue({ success: true, doctor: { ...baseDoctor, profileStatus: 'PENDING_REVIEW' } });
    renderPage({ ...baseDoctor, profileStatus: 'NOT_SUBMITTED' });
    fireEvent.click(await screen.findByText('Change Photo'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Update Profile Photo')).toBeInTheDocument();

    const input = within(dialog).getByLabelText('Image URL');
    fireEvent.change(input, { target: { value: 'not a url' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Photo' }));
    expect(await within(dialog).findByText(/Enter a valid image URL/)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'https://example.com/me.jpg' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Photo' }));
    await expectModalClosed('Update Profile Photo');
    await waitFor(() => expect(document.querySelector('img[src="https://example.com/me.jpg"]')).not.toBeNull());

    fireEvent.click(screen.getByRole('button', { name: /Submit for Review/ }));
    await waitFor(() =>
      expect(doctorPortalApi.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ profilePhoto: 'https://example.com/me.jpg' }))
    );
  });

  it('shows an error when the profile cannot be loaded', async () => {
    doctorPortalApi.profile.mockRejectedValue({ response: { status: 500 } });
    renderWithProviders(<DoctorProfilePage />, { route: '/doctor/profile', session });
    expect(await screen.findByText('Failed to load profile')).toBeInTheDocument();
  });

  it('changes the password and signs the doctor out', async () => {
    doctorPortalApi.changePassword.mockResolvedValue({ success: true, message: 'Password changed successfully. Please log in again.' });
    renderPage();
    fireEvent.change(await screen.findByLabelText('Current password'), { target: { value: 'Doctor@1234' } });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'NewPass@123' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'Different1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));
    expect(await screen.findByText('The passwords do not match')).toBeInTheDocument();
    expect(doctorPortalApi.changePassword).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'NewPass@123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));
    await waitFor(() =>
      expect(doctorPortalApi.changePassword).toHaveBeenCalledWith({ currentPassword: 'Doctor@1234', newPassword: 'NewPass@123' })
    );
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
  });
});
