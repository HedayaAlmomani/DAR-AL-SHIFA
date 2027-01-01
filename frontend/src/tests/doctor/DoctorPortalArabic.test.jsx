import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import dayjs from 'dayjs';
import i18n from '../../i18n/config';
import './helpers';
import { renderWithProviders } from '../renderWithProviders';
import DoctorDashboardPage from '../../pages/doctor/DoctorDashboardPage';
import DoctorAvailabilityPage from '../../pages/doctor/DoctorAvailabilityPage';
import { doctorPortalApi } from '../../services/doctorPortal';

vi.mock('../../services/doctorPortal', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    doctorPortalApi: {
      dashboard: vi.fn(), reviews: vi.fn(), availability: vi.fn(), profile: vi.fn(), noShow: vi.fn(), complete: vi.fn(),
      appointments: vi.fn(),
    },
  };
});

const session = { role: 'doctor', user: { id: 7, firstName: 'Arjun', lastName: 'Kumar' } };

describe('doctor portal in Arabic', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage('ar');
  });
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('renders the dashboard right-to-left with Arabic text', async () => {
    doctorPortalApi.dashboard.mockResolvedValue({
      success: true,
      data: { stats: { today: 1, patients: 4, pending: 3 }, schedule: [
        { id: 1, patientId: 2, name: 'John Smith', time: '09:00 AM', reason: 'Checkup', notes: null, status: 'Pending' },
        { id: 2, patientId: 3, name: 'Omar Said', time: '10:00 AM', reason: 'Flu', notes: null, status: 'Confirmed', noShowCount: 2, repeatNoShow: true },
      ] },
    });
    doctorPortalApi.reviews.mockResolvedValue({ success: true, averageRating: 0, reviewCount: 0, reviews: [] });
    const today = `${dayjs().format('YYYY-MM-DD')}T00:00:00.000Z`;
    doctorPortalApi.appointments.mockResolvedValue({
      success: true,
      appointments: [
        { id: 9, patientId: 2, status: 'COMPLETED', date: today },
        { id: 10, patientId: 3, status: 'MISSED', date: today },
      ],
    });
    renderWithProviders(<DoctorDashboardPage />, { route: '/doctor/dashboard', session });

    expect(await screen.findByText('جدول اليوم')).toBeInTheDocument();
    expect(await screen.findByText('لديك 3 طلبات مواعيد بانتظار ردك')).toBeInTheDocument();
    expect(screen.getByText('قيد الانتظار')).toBeInTheDocument();
    expect(screen.getByText(/د\. Arjun Kumar/)).toBeInTheDocument();
    expect(document.documentElement.dir).toBe('rtl');
    // No-show flag and the visit outcome actions are translated too.
    expect(screen.getByText('غياب متكرر · 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /تعليم كمكتمل/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /لم يحضر/ })).toBeInTheDocument();
    // The practice statistics are in Arabic as well.
    expect(await screen.findByTestId('attendance-rate')).toHaveTextContent('50%');
    expect(screen.getByText('المواعيد شهرياً')).toBeInTheDocument();
    expect(screen.getByText('نسبة الحضور')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /طلبات مواعيد بانتظار ردك/ })).toHaveTextContent('3');
  });

  it('renders the availability editor with Arabic day names', async () => {
    doctorPortalApi.availability.mockResolvedValue({
      success: true,
      appointmentDuration: 30,
      availability: [{ id: 1, day: 'MONDAY', startTime: '09:00', endTime: '17:00', isActive: true }],
    });
    doctorPortalApi.profile.mockResolvedValue({ success: true, doctor: { firstName: 'Arjun', status: 'APPROVED', profileStatus: 'APPROVED' } });
    renderWithProviders(<DoctorAvailabilityPage />, { route: '/doctor/availability', session });

    expect(await screen.findByText('حدّد أوقات توفرك الأسبوعية')).toBeInTheDocument();
    expect(screen.getAllByText('الاثنين').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('وقت بدء الاثنين')).toHaveValue('09:00');
    expect(screen.getByText('30 دقيقة')).toBeInTheDocument();
  });
});
