import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import AppointmentBookingPage from '../../pages/patient/AppointmentBookingPage';
import { doctorsApi } from '../../services/doctors';
import { renderPatientPage } from './renderPatientPage';
import { DAYS, apiError } from './fixtures';

const { mockNavigate, pickedDay } = vi.hoisted(() => {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  const pad = (n) => String(n).padStart(2, '0');
  return { mockNavigate: vi.fn(), pickedDay: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` };
});

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('../../services/doctors', async () => {
  const actual = await vi.importActual('../../services/doctors');
  return { ...actual, doctorsApi: { get: vi.fn(), availability: vi.fn(), bookedSlots: vi.fn(), list: vi.fn() } };
});

vi.mock('../../components/booking/SlotPicker', () => ({
  default: ({ doctorId, value, onChange }) => (
    <div data-testid="slot-picker" data-doctor={doctorId} data-value={`${value?.date || ''}|${value?.time || ''}`}>
      <button type="button" onClick={() => onChange({ date: pickedDay, time: null })}>pick-day</button>
      <button type="button" onClick={() => onChange({ date: pickedDay, time: '10:00 AM' })}>pick-slot</button>
    </div>
  ),
}));

const doctor = {
  id: 2, firstName: 'John', lastName: 'Smith', specialisation: 'Cardiology', profilePhoto: null,
  consultationFee: 1500, experience: '15 years', averageRating: 4.5, reviewCount: 2,
};

const renderPage = (route = '/appointments/book?doctorId=2', state) =>
  renderPatientPage(<AppointmentBookingPage />, { route, path: '/appointments/book', state });

describe('AppointmentBookingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    doctorsApi.get.mockResolvedValue({ success: true, doctor });
  });

  it('asks the patient to pick a doctor when none is given', async () => {
    renderPage('/appointments/book');
    expect(screen.getByText('No doctor selected')).toBeInTheDocument();
    expect(screen.getByText('Please select a doctor first.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Browse doctors' }));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors');
    expect(doctorsApi.get).not.toHaveBeenCalled();
  });

  it('shows the doctor card, fee and slot picker for ?doctorId=', async () => {
    renderPage();
    expect(await screen.findByText('Dr. John Smith')).toBeInTheDocument();
    expect(screen.getByText('Rs. 1,500.00 per visit')).toBeInTheDocument();
    expect(screen.getByText('2 reviews')).toBeInTheDocument();
    expect(screen.getByTestId('slot-picker')).toHaveAttribute('data-doctor', '2');
    expect(doctorsApi.get).toHaveBeenCalledWith(2);
    expect(screen.getByPlaceholderText(/describe your symptoms/i)).toBeInTheDocument();
  });

  it('says in the summary that the consultation fee is paid at the clinic', async () => {
    renderPage();
    await screen.findByText('Dr. John Smith');
    expect(screen.getByText('Rs. 1,500.00')).toBeInTheDocument();
    expect(screen.getByText('Due at your visit')).toBeInTheDocument();
    const payment = screen.getByTestId('booking-payment-row');
    expect(payment).toHaveTextContent('Payment');
    expect(payment).toHaveTextContent('At the clinic (cash or card)');
    expect(screen.queryByText('Service fee')).not.toBeInTheDocument();
  });

  it('requires a date and a time before continuing', async () => {
    renderPage();
    await screen.findByText('Dr. John Smith');
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }));
    expect(await screen.findByText('Please select a date.')).toBeInTheDocument();

    fireEvent.click(screen.getByText('pick-day'));
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }));
    expect(await screen.findByText('Please select a time slot.')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('continues to review with the doctor, slot and reason', async () => {
    renderPage();
    await screen.findByText('Dr. John Smith');
    fireEvent.click(screen.getByText('pick-slot'));
    fireEvent.change(screen.getByPlaceholderText(/describe your symptoms/i), { target: { value: 'Chest pain' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/appointments/review', {
      state: { doctorId: 2, date: pickedDay, time: '10:00 AM', reason: 'Chest pain' },
    });
  });

  it('accepts the doctor and a preselected slot from navigation state', async () => {
    renderPage('/appointments/book', { doctorId: '2', date: DAYS.in10, time: '09:30 AM', reason: 'Follow up' });
    expect(await screen.findByText('Dr. John Smith')).toBeInTheDocument();
    expect(screen.getByTestId('slot-picker')).toHaveAttribute('data-value', `${DAYS.in10}|09:30 AM`);
    expect(screen.getByText('09:30 AM')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/describe your symptoms/i)).toHaveValue('Follow up');
  });

  it('goes back with the Back button', async () => {
    renderPage();
    await screen.findByText('Dr. John Smith');
    fireEvent.click(screen.getByRole('button', { name: /Back/ }));
    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });

  it('shows "Doctor not found" for an unknown doctor', async () => {
    doctorsApi.get.mockRejectedValue(apiError(404, 'Doctor not found'));
    renderPage('/appointments/book?doctorId=999');
    expect(await screen.findByText('Doctor not found')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Browse doctors' })).toBeInTheDocument();
  });
});
