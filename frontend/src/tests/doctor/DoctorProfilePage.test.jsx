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

// The details show read-only first; Edit opens the form.
const openEditor = async () => {
  fireEvent.click((await screen.findAllByRole('button', { name: /Edit/ }))[0]);
  return screen.findByText('Edit public information');
};

describe('DoctorProfilePage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows the public information read-only until Edit is pressed', async () => {
    renderPage();
    expect(await screen.findByText('Dr. Kaveesha Ekanayake')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByText('Public information')).toBeInTheDocument();
    expect(screen.getByText('Experienced cardiologist')).toBeInTheDocument();
    expect(screen.getByText('MBBS, MD Cardiology')).toBeInTheDocument();
    expect(screen.getAllByText('10 years').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rs. 2,500').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Cardiology').length).toBeGreaterThan(0);
    expect(screen.queryByLabelText('Bio')).toBeNull();
    expect(screen.queryByText('Change Photo')).toBeNull();
  });

  it('shows "Not provided" for empty public fields', async () => {
    renderPage(empty);
    expect((await screen.findAllByText('Not provided')).length).toBe(5);
  });

  it('opens the form filled with the current details', async () => {
    renderPage();
    await openEditor();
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

  it('locks editing while the account is pending', async () => {
    renderPage({ ...baseDoctor, status: 'PENDING', profileStatus: 'NOT_SUBMITTED' });
    expect(await screen.findByText('Experienced cardiologist')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Edit/ })).toBeDisabled();
    expect(screen.queryByText('Change Photo')).toBeNull();
    expect(screen.queryByLabelText('Bio')).toBeNull();
  });

  it('locks editing when the profile is under review', async () => {
    renderPage({ ...baseDoctor, profileStatus: 'PENDING_REVIEW' });
    expect(await screen.findByText('Experienced cardiologist')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Edit/ })).toBeDisabled();
    expect(screen.queryByLabelText('Qualifications')).toBeNull();
  });

  it('validates required fields and does not submit', async () => {
    renderPage(empty);
    await openEditor();
    fireEvent.click(screen.getByRole('button', { name: /Submit for Review/ }));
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
    await openEditor();

    fireEvent.change(screen.getByLabelText('Bio'), { target: { value: 'New bio' } });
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
    // Back to the read-only view, showing the saved details.
    expect(await screen.findByText('New bio')).toBeInTheDocument();
    expect(screen.queryByLabelText('Bio')).toBeNull();
    expect(JSON.parse(localStorage.getItem('user'))).toMatchObject({ firstName: 'Kaveesha', specialisation: 'Cardiology' });
  });

  it('lets the doctor switch to a speciality an admin added', async () => {
    specialtiesApi.list.mockResolvedValueOnce({ success: true, specialties: [...TEST_SPECIALTIES, { id: 16, name: 'Endocrinology', nameAr: 'الغدد الصماء', doctorCount: 0 }] });
    doctorPortalApi.updateProfile.mockResolvedValue({ success: true, doctor: { ...baseDoctor, specialisation: 'Endocrinology' } });
    renderPage();
    await openEditor();
    const select = screen.getByLabelText('Specialization');
    fireEvent.mouseDown(select);
    fireEvent.change(select, { target: { value: 'Endo' } });
    fireEvent.click(await screen.findByTitle('Endocrinology'));
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));
    await waitFor(() => expect(doctorPortalApi.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ specialisation: 'Endocrinology' })));
  });

  it('keeps a speciality that is no longer in the list selectable', async () => {
    renderPage({ ...baseDoctor, specialisation: 'Sports Medicine' });
    expect(await screen.findByText('Sports Medicine')).toBeInTheDocument();
    await openEditor();
    expect(document.querySelector('.ant-select-content')).toHaveTextContent('Sports Medicine');
  });

  it('saves an already approved profile without sending it back to review', async () => {
    doctorPortalApi.updateProfile.mockResolvedValue({
      success: true,
      doctor: { ...baseDoctor, updatedAt: '2026-03-19T00:00:00.000Z' },
    });
    renderPage();
    await openEditor();
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/ }));
    expect(await screen.findByText(/Your changes are live/)).toBeInTheDocument();
  });

  it('shows the server error when saving fails', async () => {
    doctorPortalApi.updateProfile.mockRejectedValue({ response: { data: { message: 'Failed to update profile. Please try again.' } } });
    renderPage({ ...baseDoctor, profileStatus: 'NOT_SUBMITTED' });
    await openEditor();
    fireEvent.click(screen.getByRole('button', { name: /Submit for Review/ }));
    expect(await screen.findByText('Failed to update profile. Please try again.')).toBeInTheDocument();
    expect(screen.getByLabelText('Bio')).toBeInTheDocument();
  });

  it('cancel discards the changes and clears validation errors', async () => {
    renderPage({ ...baseDoctor, profileStatus: 'NOT_SUBMITTED' });
    await openEditor();
    fireEvent.change(screen.getByLabelText('Bio'), { target: { value: '' } });
    expect(await screen.findByText('Bio is required')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByText('Experienced cardiologist')).toBeInTheDocument();
    expect(screen.queryByLabelText('Bio')).toBeNull();
    expect(screen.queryByText('Bio is required')).toBeNull();

    await openEditor();
    expect(screen.getByLabelText('Bio')).toHaveValue('Experienced cardiologist');
    expect(doctorPortalApi.updateProfile).not.toHaveBeenCalled();
  });

  it('changes the photo through the photo modal and sends it with the profile', async () => {
    doctorPortalApi.updateProfile.mockResolvedValue({ success: true, doctor: { ...baseDoctor, profileStatus: 'PENDING_REVIEW' } });
    renderPage({ ...baseDoctor, profileStatus: 'NOT_SUBMITTED' });
    await openEditor();
    fireEvent.click(screen.getByText('Change Photo'));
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

  it('changes the password in its dialog and signs the doctor out', async () => {
    doctorPortalApi.changePassword.mockResolvedValue({ success: true, message: 'Password changed successfully. Please log in again.' });
    renderPage();
    expect(await screen.findByText('Password & security')).toBeInTheDocument();
    expect(screen.queryByLabelText('Current password')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Change password/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/signed out on every device/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Current password'), { target: { value: 'Doctor@1234' } });
    fireEvent.change(within(dialog).getByLabelText('New password'), { target: { value: 'short' } });
    fireEvent.change(within(dialog).getByLabelText('Confirm new password'), { target: { value: 'Different1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Update password' }));
    expect(await within(dialog).findByText('New password must be at least 8 characters')).toBeInTheDocument();
    expect(await within(dialog).findByText('The passwords do not match')).toBeInTheDocument();
    expect(doctorPortalApi.changePassword).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText('New password'), { target: { value: 'NewPass@123' } });
    fireEvent.change(within(dialog).getByLabelText('Confirm new password'), { target: { value: 'NewPass@123' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Update password' }));
    await waitFor(() =>
      expect(doctorPortalApi.changePassword).toHaveBeenCalledWith({ currentPassword: 'Doctor@1234', newPassword: 'NewPass@123' })
    );
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('shows the server error in the password dialog and keeps the doctor signed in', async () => {
    doctorPortalApi.changePassword.mockRejectedValue({ response: { data: { message: 'Current password is incorrect' } } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Change password/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Current password'), { target: { value: 'wrong' } });
    fireEvent.change(within(dialog).getByLabelText('New password'), { target: { value: 'NewPass@123' } });
    fireEvent.change(within(dialog).getByLabelText('Confirm new password'), { target: { value: 'NewPass@123' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Update password' }));
    expect(await within(dialog).findByText('Current password is incorrect')).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBe('test-token');
  });
});
