import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import DoctorPublicProfilePage from '../../pages/public/DoctorPublicProfilePage';
import { doctorsApi } from '../../services/doctors';
import { reviewsApi } from '../../services/reviews';
import { renderWithProviders } from '../renderWithProviders';
import { emptySummary, mockDoctor } from './fixtures';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => ({ ...(await importOriginal()), useNavigate: () => mockNavigate }));
vi.mock('../../services/doctors', async (importOriginal) => ({
  ...(await importOriginal()),
  doctorsApi: { list: vi.fn(), get: vi.fn(), availability: vi.fn(), bookedSlots: vi.fn() },
}));
vi.mock('../../services/reviews', async (importOriginal) => ({
  ...(await importOriginal()),
  reviewsApi: { forDoctor: vi.fn(), eligibility: vi.fn(), submit: vi.fn() },
}));

const availability = {
  success: true,
  appointmentDuration: 30,
  availability: [
    { day: 'MONDAY', startTime: '09:00', endTime: '12:00' },
    { day: 'WEDNESDAY', startTime: '14:00', endTime: '17:00' },
  ],
};
const MONDAY_SLOTS = ['09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM'];

const renderPage = (session) => renderWithProviders(<DoctorPublicProfilePage />, { route: '/doctors/1', path: '/doctors/:id', session });
const bookButton = () => screen.getByRole('button', { name: /Confirm & Book Appointment/ });
const patient = { role: 'patient', user: { firstName: 'Pat' } };

describe('DoctorPublicProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Monday 4 January 2027, 08:00 local time: every Monday slot is still in the future.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 0, 4, 8, 0, 0));
    doctorsApi.get.mockResolvedValue({ success: true, doctor: mockDoctor });
    doctorsApi.availability.mockResolvedValue(availability);
    doctorsApi.bookedSlots.mockResolvedValue({ success: true, bookedSlots: ['09:30 AM'] });
    reviewsApi.forDoctor.mockResolvedValue(emptySummary);
  });
  afterEach(() => vi.useRealTimers());

  it('shows the doctor profile from the API', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Dr. John Smith' })).toBeInTheDocument();
    expect(doctorsApi.get).toHaveBeenCalledWith('1');
    expect(screen.getAllByText('Cardiology').length).toBeGreaterThan(0);
    expect(screen.getByText(/Experienced cardiologist/)).toBeInTheDocument();
    expect(screen.getAllByText('MBBS, MD Cardiology').length).toBeGreaterThan(0);
    expect(screen.getByText('10 years')).toBeInTheDocument();
    expect(screen.getByText('Rs. 2,500.00')).toBeInTheDocument();
    expect(screen.getByText('Verified Profile')).toBeInTheDocument();
    expect(screen.getByText('About the Doctor')).toBeInTheDocument();
    expect(screen.getByText('Education & Honors')).toBeInTheDocument();
    expect(screen.getByText('Available Time Slots')).toBeInTheDocument();
    expect(screen.getByText('4.5 (2)')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Confirm/ })).toHaveLength(1);
    expect(screen.getByText('Patient Reviews')).toBeInTheDocument();
  });

  it('shows fallbacks when bio and qualifications are missing', async () => {
    doctorsApi.get.mockResolvedValue({ success: true, doctor: { ...mockDoctor, bio: null, qualifications: null } });
    renderPage();
    expect(await screen.findByText('No bio available.')).toBeInTheDocument();
    expect(screen.getByText('No education info available.')).toBeInTheDocument();
  });

  it('shows "Doctor Not Found" with a way back when the doctor does not exist', async () => {
    doctorsApi.get.mockRejectedValue({ response: { status: 404, data: { message: 'Doctor not found' } } });
    renderPage();
    expect(await screen.findByText('Doctor Not Found')).toBeInTheDocument();
    expect(screen.getByText('This doctor profile is not available.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to Doctors' }));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors');
  });

  it('offers a retry when loading fails for another reason', async () => {
    doctorsApi.get.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Internal server error' } } });
    renderPage();
    expect(await screen.findByText('Internal server error')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    expect(await screen.findByRole('heading', { name: 'Dr. John Smith' })).toBeInTheDocument();
  });

  it('renders the week strip with booked slots disabled', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Dr. John Smith' });
    expect(await screen.findByText('09:00 AM')).toBeInTheDocument();
    expect(screen.getAllByText(/Mon|Tue|Wed/).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByText('09:30 AM').closest('button')).toBeDisabled());
    expect(doctorsApi.bookedSlots).toHaveBeenCalledWith('1', '2027-01-04');
  });

  it('sends a signed-out visitor to login and back to this doctor', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Dr. John Smith' });
    fireEvent.click(bookButton());
    expect(mockNavigate).toHaveBeenCalledWith('/login', { state: { from: '/doctors/1' } });
  });

  it('warns doctors and admins instead of booking', async () => {
    const { unmount } = renderPage({ role: 'doctor', user: { firstName: 'Doc' } });
    await screen.findByRole('heading', { name: 'Dr. John Smith' });
    fireEvent.click(bookButton());
    expect(await screen.findByText('Please use a patient account to book appointments.')).toBeInTheDocument();
    unmount();

    renderPage({ role: 'admin', user: { firstName: 'Ad' } });
    await screen.findByRole('heading', { name: 'Dr. John Smith' });
    fireEvent.click(bookButton());
    expect(await screen.findByText('Admins cannot book appointments.')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('asks a patient to choose a time first', async () => {
    renderPage(patient);
    await screen.findByText('09:00 AM');
    fireEvent.click(bookButton());
    expect(await screen.findByText('Please select a time slot first.')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('takes a patient to the review page with the chosen day and slot', async () => {
    renderPage(patient);
    fireEvent.click(await screen.findByText('09:00 AM'));
    fireEvent.click(bookButton());
    expect(mockNavigate).toHaveBeenCalledWith('/appointments/review', {
      state: { doctorId: 1, date: '2027-01-04', time: '09:00 AM', reason: '' },
    });
  });

  it('disables booking when every slot of the day is taken', async () => {
    doctorsApi.bookedSlots.mockResolvedValue({ success: true, bookedSlots: MONDAY_SLOTS });
    renderPage(patient);
    expect(await screen.findByText('All slots on this day are booked. Please choose another day.')).toBeInTheDocument();
    await waitFor(() => expect(bookButton()).toBeDisabled());
  });

  it('links to the doctors list and the contact page', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Dr. John Smith' });
    fireEvent.click(screen.getByRole('button', { name: /Meet Our Doctors/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors');
    fireEvent.click(screen.getByRole('button', { name: /Contact Us/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/contact');
  });
});
