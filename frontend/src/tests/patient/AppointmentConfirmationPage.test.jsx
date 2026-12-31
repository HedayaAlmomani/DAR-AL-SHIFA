import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import i18n from '../../i18n/config';
import AppointmentConfirmationPage from '../../pages/patient/AppointmentConfirmationPage';
import { renderPatientPage } from './renderPatientPage';

const { mockNavigate } = vi.hoisted(() => ({ mockNavigate: vi.fn() }));
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

const renderPage = (state) => renderPatientPage(<AppointmentConfirmationPage />, { route: '/appointments/confirmation', state });

describe('AppointmentConfirmationPage', () => {
  afterEach(async () => {
    vi.clearAllMocks();
    await act(() => i18n.changeLanguage('en'));
  });

  it('shows the booking with the original state fields', () => {
    renderPage({ reason: 'General Consultation', date: 'March 23, 2026', time: '09:00 AM', provider: 'Dr. John Smith' });
    expect(screen.getByText('Appointment Booked Successfully!')).toBeInTheDocument();
    expect(screen.getByText('General Consultation')).toBeInTheDocument();
    expect(screen.getByText('March 23, 2026')).toBeInTheDocument();
    expect(screen.getByText('09:00 AM')).toBeInTheDocument();
    expect(screen.getByText('Dr. John Smith')).toBeInTheDocument();
    ['Reason', 'Date', 'Time', 'Provider'].forEach((label) => expect(screen.getByText(label)).toBeInTheDocument());
  });

  it('formats an ISO day and shows the speciality and status', () => {
    renderPage({
      reason: '', date: '2026-03-23', time: '09:00 AM', provider: 'Dr. John Smith', specialisation: 'Cardiology', status: 'PENDING',
    });
    expect(screen.getByText('Monday, 23 March 2026')).toBeInTheDocument();
    expect(screen.getByText('Cardiology')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('links to my appointments, the dashboard and more doctors', () => {
    renderPage({ reason: 'x', date: '2026-03-23', time: '09:00 AM', provider: 'Dr. John Smith' });
    fireEvent.click(screen.getByRole('button', { name: /View my appointments/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/my-appointments');
    fireEvent.click(screen.getByRole('button', { name: /Back to dashboard/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/patient/dashboard');
    fireEvent.click(screen.getByRole('button', { name: /Browse more doctors/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors');
  });

  it('says that payment is made at the clinic and shows the fee due at the visit', () => {
    renderPage({ reason: 'x', date: '2026-03-23', time: '09:00 AM', provider: 'Dr. John Smith', consultationFee: 1500 });
    expect(screen.getByText('Payment')).toBeInTheDocument();
    expect(screen.getByText('At the clinic (cash or card)')).toBeInTheDocument();
    expect(screen.getByText('Due at your visit')).toBeInTheDocument();
    expect(screen.getByText('Rs. 1,500.00')).toBeInTheDocument();
    expect(screen.getByText(/pay there in cash or by card/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /pay now|^pay /i })).not.toBeInTheDocument();
  });

  it("shows the doctor's clinic in the current language", async () => {
    const clinic = { slug: 'amman-family-health', name: 'Amman Family Health Center', nameAr: 'مركز عمّان لصحة العائلة' };
    renderPage({ reason: '', date: '2026-03-23', time: '09:00 AM', provider: 'Dr. John Smith', specialisation: 'Cardiology', clinic });
    expect(screen.getByText('Clinic')).toBeInTheDocument();
    expect(screen.getByText('Amman Family Health Center')).toBeInTheDocument();
    await act(() => i18n.changeLanguage('ar'));
    expect(await screen.findByText('مركز عمّان لصحة العائلة')).toBeInTheDocument();
    expect(screen.getByText('أمراض القلب')).toBeInTheDocument();
  });

  it('handles a refresh without state', () => {
    renderPage(undefined);
    expect(screen.getByText('No appointment details found.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /View my appointments/ })).toBeInTheDocument();
  });

  it('renders in Arabic, right to left', async () => {
    renderPage({ reason: 'فحص', date: '2026-03-23', time: '09:00 AM', provider: 'Dr. John Smith' });
    await act(() => i18n.changeLanguage('ar'));
    expect(await screen.findByText('تم حجز الموعد بنجاح!')).toBeInTheDocument();
    expect(screen.getByText('مقدّم الخدمة')).toBeInTheDocument();
    expect(document.documentElement.dir).toBe('rtl');
  });
});
