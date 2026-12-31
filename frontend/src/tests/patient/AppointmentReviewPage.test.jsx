import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import dayjs from 'dayjs';
import AppointmentReviewPage from '../../pages/patient/AppointmentReviewPage';
import { doctorsApi } from '../../services/doctors';
import { patientApi } from '../../services/patient';
import { renderPatientPage } from './renderPatientPage';
import { DAYS, apiError } from './fixtures';

const { mockNavigate } = vi.hoisted(() => ({ mockNavigate: vi.fn() }));
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});
vi.mock('../../services/doctors', async () => {
  const actual = await vi.importActual('../../services/doctors');
  return { ...actual, doctorsApi: { get: vi.fn(), availability: vi.fn(), bookedSlots: vi.fn(), list: vi.fn() } };
});
vi.mock('../../services/patient', async () => {
  const actual = await vi.importActual('../../services/patient');
  return { ...actual, patientApi: { bookAppointment: vi.fn() } };
});

const doctor = { id: 1, firstName: 'John', lastName: 'Smith', specialisation: 'Cardiology', profilePhoto: '', consultationFee: 2500 };
const state = { doctorId: '1', date: DAYS.in10, time: '09:00 AM', reason: '' };

const renderPage = (routeState = state) =>
  renderPatientPage(<AppointmentReviewPage />, { route: '/appointments/review', state: routeState });

describe('AppointmentReviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    doctorsApi.get.mockResolvedValue({ success: true, doctor });
  });

  it('shows the selected specialist, date & time and reason fields', async () => {
    renderPage();
    expect(screen.getByText('Review appointment', { selector: 'h3' })).toBeInTheDocument();
    expect(await screen.findByText('Dr. John Smith')).toBeInTheDocument();
    expect(screen.getByText('Selected specialist')).toBeInTheDocument();
    expect(screen.getByText('Date & time')).toBeInTheDocument();
    expect(screen.getByText('09:00 AM')).toBeInTheDocument();
    expect(screen.getByText('Not provided')).toBeInTheDocument();
    expect(screen.getByText('Rs. 2,500.00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm Booking/ })).toBeInTheDocument();
    expect(doctorsApi.get).toHaveBeenCalledWith(1);
  });

  it('tells the patient to pay at the clinic, with no payment step', async () => {
    renderPage();
    await screen.findByText('Dr. John Smith');
    const notice = screen.getByTestId('pay-at-clinic');
    expect(notice).toHaveTextContent('Payment: at the clinic (cash or card)');
    expect(notice).toHaveTextContent('Nothing is paid online');
    expect(screen.queryByRole('button', { name: /pay now|^pay /i })).not.toBeInTheDocument();
    expect(screen.queryByText('Service fee')).not.toBeInTheDocument();
  });

  it('shows a friendly empty state when the booking state is missing', () => {
    renderPage(null);
    expect(screen.getByText('No appointment data found.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Browse doctors' }));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors');
    expect(doctorsApi.get).not.toHaveBeenCalled();
  });

  it('books with the original payload and opens the confirmation', async () => {
    patientApi.bookAppointment.mockResolvedValue({
      success: true,
      message: 'Appointment booked successfully',
      appointment: { id: 44, time: '09:00 AM', status: 'PENDING', doctor: { firstName: 'John', lastName: 'Smith', specialisation: 'Cardiology' } },
    });
    const { queryClient } = renderPage();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    await screen.findByText('Dr. John Smith');

    const textarea = screen.getByPlaceholderText(/describe your symptoms/i);
    fireEvent.change(textarea, { target: { value: 'Chest pain' } });
    expect(textarea).toHaveValue('Chest pain');
    fireEvent.click(screen.getByRole('button', { name: /Confirm Booking/ }));

    await waitFor(() =>
      expect(patientApi.bookAppointment).toHaveBeenCalledWith({ doctorId: 1, date: DAYS.in10, time: '09:00 AM', reason: 'Chest pain' })
    );
    await waitFor(() =>
      expect(mockNavigate).toHaveBeenCalledWith('/appointments/confirmation', {
        replace: true,
        state: expect.objectContaining({
          reason: 'Chest pain', date: DAYS.in10, time: '09:00 AM', provider: 'Dr. John Smith', appointmentId: 44, status: 'PENDING',
          consultationFee: 2500,
        }),
      })
    );
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['patient'] }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['doctors', 'booked-slots', '1'] });
  });

  it('accepts an ISO date from older callers', async () => {
    patientApi.bookAppointment.mockResolvedValue({ success: true, appointment: { id: 1, doctor } });
    renderPage({ doctorId: 1, date: `${DAYS.in10}T00:00:00.000Z`, time: '09:00 AM', reason: 'Checkup' });
    await screen.findByText('Dr. John Smith');
    expect(screen.getByPlaceholderText(/describe your symptoms/i)).toHaveValue('Checkup');
    // The UTC-midnight ISO date shows the same calendar day.
    expect(screen.getByText(dayjs(DAYS.in10).format('dddd, D MMMM YYYY'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Booking/ }));
    await waitFor(() => expect(patientApi.bookAppointment).toHaveBeenCalledWith(expect.objectContaining({ date: DAYS.in10 })));
  });

  it('explains a taken slot and offers to choose another time', async () => {
    patientApi.bookAppointment.mockRejectedValue(apiError(409, 'This time slot is already booked'));
    renderPage();
    await screen.findByText('Dr. John Smith');
    fireEvent.click(screen.getByRole('button', { name: /Confirm Booking/ }));

    expect(await screen.findByText('This time slot is no longer available')).toBeInTheDocument();
    expect(screen.getByText('This time slot is already booked')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Choose another time' }));
    expect(mockNavigate).toHaveBeenCalledWith('/appointments/book', {
      state: { doctorId: 1, date: DAYS.in10, time: '09:00 AM', reason: '' },
    });
  });

  it('shows other server errors', async () => {
    patientApi.bookAppointment.mockRejectedValue(apiError(400, 'Cannot book an appointment in the past'));
    renderPage();
    await screen.findByText('Dr. John Smith');
    fireEvent.click(screen.getByRole('button', { name: /Confirm Booking/ }));
    expect(await screen.findByText('Booking failed')).toBeInTheDocument();
    expect(screen.getByText('Cannot book an appointment in the past')).toBeInTheDocument();
  });

  it('goes back with the Back button', async () => {
    renderPage();
    await screen.findByText('Dr. John Smith');
    fireEvent.click(screen.getByRole('button', { name: /Back/ }));
    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });
});
