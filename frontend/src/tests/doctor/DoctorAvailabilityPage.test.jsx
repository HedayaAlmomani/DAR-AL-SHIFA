import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import './helpers';
import { renderWithProviders } from '../renderWithProviders';
import DoctorAvailabilityPage from '../../pages/doctor/DoctorAvailabilityPage';
import { doctorPortalApi } from '../../services/doctorPortal';

vi.mock('../../services/doctorPortal', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    doctorPortalApi: { availability: vi.fn(), profile: vi.fn(), updateAvailability: vi.fn() },
  };
});

const session = { role: 'doctor', user: { id: 1, firstName: 'Kaveesha', lastName: 'Ekanayake' } };

const availability = (rows, appointmentDuration = 30) => ({ success: true, appointmentDuration, availability: rows });
const defaultRows = [
  { id: 1, day: 'MONDAY', startTime: '09:00', endTime: '17:00', isActive: true },
  { id: 4, day: 'TUESDAY', startTime: '13:00', endTime: '17:00', isActive: true },
  { id: 2, day: 'TUESDAY', startTime: '09:00', endTime: '12:00', isActive: true },
  { id: 3, day: 'SATURDAY', startTime: '09:00', endTime: '12:00', isActive: false },
];
const profile = (changes = {}) => ({
  success: true,
  doctor: { firstName: 'Kaveesha', lastName: 'Ekanayake', status: 'APPROVED', profileStatus: 'APPROVED', ...changes },
});

const renderPage = ({ rows = defaultRows, duration = 30, doctor = profile() } = {}) => {
  doctorPortalApi.availability.mockResolvedValue(availability(rows, duration));
  doctorPortalApi.profile.mockResolvedValue(doctor);
  return renderWithProviders(<DoctorAvailabilityPage />, { route: '/doctor/availability', session });
};

const saveButton = () => screen.getByRole('button', { name: /Save Availability/ });

describe('DoctorAvailabilityPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders every day with its hours and marks inactive days unavailable', async () => {
    renderPage();
    expect(await screen.findByText('Set Your Weekly Availability')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'My Availability' })).toBeInTheDocument();
    expect(await screen.findByText(/Hi, Dr\. Kaveesha/)).toBeInTheDocument();
    ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].forEach((day) =>
      expect(screen.getAllByText(day).length).toBeGreaterThan(0)
    );
    expect(screen.getAllByText('Unavailable')).toHaveLength(5);
    expect(screen.getByLabelText('Monday start time')).toHaveValue('09:00');
    expect(screen.getByLabelText('Tuesday end time slot 2')).toHaveValue('17:00');
    expect(screen.getByText('15 mins')).toBeInTheDocument();
    expect(screen.getByText('60 mins')).toBeInTheDocument();
  });

  it('draws each open day on a 24-hour bar and hatches hours with errors', async () => {
    const { container } = renderPage();
    await screen.findByText('Set Your Weekly Availability');
    const segments = () => [...container.querySelectorAll('.avail__seg')];
    // Monday 09-17, Tuesday 09-12 and 13-17; Saturday's hours are kept but the day is off.
    expect(segments()).toHaveLength(3);
    expect(parseFloat(segments()[0].style.width)).toBeCloseTo((8 / 24) * 100);
    fireEvent.click(screen.getByLabelText('Toggle Wednesday'));
    await waitFor(() => expect(segments()).toHaveLength(4));

    fireEvent.click(screen.getByLabelText('Add slot for Monday'));
    await waitFor(() => expect(segments()).toHaveLength(5));
    expect(container.querySelectorAll('.avail__seg.is-error')).toHaveLength(0);
  });

  it('saves the whole week in the original payload format', async () => {
    doctorPortalApi.updateAvailability.mockResolvedValue({ success: true, message: 'Availability updated successfully' });
    renderPage();
    fireEvent.click(await screen.findByText('15 mins'));
    fireEvent.click(saveButton());

    await waitFor(() => expect(doctorPortalApi.updateAvailability).toHaveBeenCalledTimes(1));
    expect(doctorPortalApi.updateAvailability).toHaveBeenCalledWith({
      appointmentDuration: 15,
      availability: [
        { day: 'MONDAY', startTime: '09:00', endTime: '17:00', isActive: true },
        { day: 'TUESDAY', startTime: '09:00', endTime: '12:00', isActive: true },
        { day: 'TUESDAY', startTime: '13:00', endTime: '17:00', isActive: true },
        { day: 'WEDNESDAY', startTime: '09:00', endTime: '17:00', isActive: false },
        { day: 'THURSDAY', startTime: '09:00', endTime: '17:00', isActive: false },
        { day: 'FRIDAY', startTime: '09:00', endTime: '17:00', isActive: false },
        { day: 'SATURDAY', startTime: '09:00', endTime: '12:00', isActive: false },
        { day: 'SUNDAY', startTime: '09:00', endTime: '17:00', isActive: false },
      ],
    });
    expect(await screen.findByText('Availability updated successfully!')).toBeInTheDocument();
  });

  it('turns a day on and shows its time inputs', async () => {
    renderPage();
    fireEvent.click(await screen.findByLabelText('Toggle Wednesday'));
    expect(await screen.findByLabelText('Wednesday start time')).toBeInTheDocument();
    expect(screen.getAllByText('Unavailable')).toHaveLength(4);
  });

  it('adds and removes extra hours for a day', async () => {
    renderPage();
    fireEvent.click(await screen.findByLabelText('Add slot for Monday'));
    expect(await screen.findByLabelText('Monday start time slot 2')).toHaveValue('17:00');
    expect(screen.getByLabelText('Monday end time slot 2')).toHaveValue('18:00');
    fireEvent.click(screen.getByLabelText('Remove Monday slot 2'));
    await waitFor(() => expect(screen.queryByLabelText('Monday start time slot 2')).toBeNull());
  });

  it('blocks saving when a range ends before it starts or overlaps another', async () => {
    const { container } = renderPage({
      rows: [
        { id: 1, day: 'MONDAY', startTime: '17:00', endTime: '09:00', isActive: true },
        { id: 2, day: 'TUESDAY', startTime: '09:00', endTime: '12:00', isActive: true },
        { id: 3, day: 'TUESDAY', startTime: '11:00', endTime: '14:00', isActive: true },
      ],
    });
    expect(await screen.findByText('End time must be after the start time')).toBeInTheDocument();
    expect(screen.getByText('These hours overlap another range on the same day')).toBeInTheDocument();
    // The backwards Monday range has no length to draw; Tuesday's overlapping range is hatched.
    expect(container.querySelectorAll('.avail__seg')).toHaveLength(2);
    expect(container.querySelectorAll('.avail__seg.is-error')).toHaveLength(1);
    fireEvent.click(saveButton());
    expect(await screen.findByText('Please fix the highlighted hours before saving.')).toBeInTheDocument();
    expect(doctorPortalApi.updateAvailability).not.toHaveBeenCalled();
  });

  it('shows the server message when saving fails', async () => {
    doctorPortalApi.updateAvailability.mockRejectedValue({
      response: { data: { message: 'Start time must be before end time for MONDAY' } },
    });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Save Availability/ }));
    expect(await screen.findByText(/Start time must be before end time for MONDAY/)).toBeInTheDocument();
  });

  it('resets every day to unavailable and cancel restores the saved hours', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Reset/ }));
    await waitFor(() => expect(screen.getAllByText('Unavailable')).toHaveLength(7));
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.getAllByText('Unavailable')).toHaveLength(5));
    expect(screen.getByLabelText('Monday start time')).toHaveValue('09:00');
  });

  it('shows an error when availability cannot be loaded', async () => {
    doctorPortalApi.availability.mockRejectedValue({ response: { status: 500 } });
    doctorPortalApi.profile.mockResolvedValue(profile());
    renderWithProviders(<DoctorAvailabilityPage />, { route: '/doctor/availability', session });
    expect(await screen.findByText('Failed to load availability')).toBeInTheDocument();
  });

  it('explains that patients cannot book yet while the profile is not approved', async () => {
    renderPage({ doctor: profile({ profileStatus: 'PENDING_REVIEW' }) });
    expect(await screen.findByText('Your profile is not live yet')).toBeInTheDocument();
    // Editing stays possible, as in the original page.
    expect(screen.getByLabelText('Monday start time')).not.toBeDisabled();
  });
});
