import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import PatientDashboardPage from '../../pages/patient/PatientDashboardPage';
import { patientApi } from '../../services/patient';
import { renderPatientPage } from './renderPatientPage';
import { apiDate, apiError, cancelledWithNote, pastCompleted, pastMissed, upcomingConfirmed } from './fixtures';

const { mockNavigate } = vi.hoisted(() => ({ mockNavigate: vi.fn() }));
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('../../services/patient', async () => {
  const actual = await vi.importActual('../../services/patient');
  return { ...actual, patientApi: { dashboard: vi.fn(), outstanding: vi.fn(), myAppointments: vi.fn() } };
});

const dashboard = {
  success: true,
  data: {
    stats: { upcoming: 2, completed: 5, cancelled: 1 },
    nextAppointment: {
      id: 3, doctorName: 'Dr. John Smith', specialisation: 'Cardiology', profilePhoto: null,
      date: apiDate(2), time: '09:00 AM', status: 'Confirmed',
    },
    recentAppointments: [
      { id: 5, doctorName: 'Dr. Michael Johnson', specialisation: 'General Practice', date: apiDate(-3), time: '10:30 AM', status: 'Completed' },
      { id: 3, doctorName: 'Dr. John Smith', specialisation: 'Cardiology', date: apiDate(2), time: '09:00 AM', status: 'Confirmed' },
    ],
  },
};

// GET /appointments/outstanding: confirmed visits to pay at the clinic (consultation fee only).
const outstanding = {
  success: true,
  payAtClinic: true,
  totalOutstanding: 250,
  unpaidAppointments: [
    { id: 3, doctorName: 'Dr. John Smith', specialisation: 'Cardiology', consultationFee: 150, totalAmount: 150, date: apiDate(9), time: '09:00 AM', status: 'CONFIRMED', payAtClinic: true, daysUntilVisit: 9 },
    { id: 8, doctorName: 'Dr. Michael Johnson', specialisation: 'General Practice', consultationFee: 100, totalAmount: 100, date: apiDate(0), time: '10:30 AM', status: 'CONFIRMED', payAtClinic: true, daysUntilVisit: 0 },
  ],
};

const renderPage = () => renderPatientPage(<PatientDashboardPage />, { route: '/patient/dashboard' });

describe('PatientDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    patientApi.dashboard.mockResolvedValue(dashboard);
    patientApi.outstanding.mockResolvedValue(outstanding);
    patientApi.myAppointments.mockResolvedValue({ success: true, appointments: [upcomingConfirmed, pastCompleted] });
  });

  it('welcomes the patient and shows stats, next and recent appointments', async () => {
    renderPage();
    expect(screen.getByText('Welcome back, John Doe')).toBeInTheDocument();

    expect(await screen.findByText('Next appointment')).toBeInTheDocument();
    // Recent activity and "Coming up" come from GET /appointments/my.
    expect(within(await screen.findByTestId('activity-6')).getByText('Dr. Kaveesha Ekanayake')).toBeInTheDocument();
    expect(within(screen.getByTestId('later-2')).getByText('Dr. Tharindu Herath')).toBeInTheDocument();
    expect(screen.getByText('Upcoming').closest('.stat-card')).toHaveTextContent('2');
    expect(screen.getByText('Completed', { selector: '.stat-card__label' }).closest('.stat-card')).toHaveTextContent('5');
    expect(screen.getByText('Cancelled', { selector: '.stat-card__label' }).closest('.stat-card')).toHaveTextContent('1');
    expect(screen.getByText(/Your next visit is with Dr. John Smith/)).toBeInTheDocument();
    expect(screen.getByText('Manage appointment')).toBeInTheDocument();
    expect(screen.getByText('In 2 days')).toBeInTheDocument();
    expect(screen.getByText(/^Last visit: /)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toHaveClass('dash__sr-only');
  });

  it('summarises the visits: chart, care summary, doctors and recent activity', async () => {
    patientApi.myAppointments.mockResolvedValue({
      success: true,
      appointments: [
        upcomingConfirmed,
        { ...pastCompleted, payment: { amount: 2500, method: 'CASH', status: 'SUCCESS', paidAt: apiDate(-5) } },
        { ...pastCompleted, id: 16, date: apiDate(-20), reason: 'Check-up' },
        pastMissed,
        cancelledWithNote,
      ],
    });
    renderPage();

    // Attendance: 2 completed out of 2 completed + 1 no-show.
    expect(await screen.findByTestId('attendance-rate')).toHaveTextContent('67%');
    expect(screen.getByTestId('outcome-completed')).toHaveTextContent('2');
    expect(screen.getByTestId('outcome-booked')).toHaveTextContent('1');
    expect(screen.getByTestId('outcome-noShow')).toHaveTextContent('1');
    expect(screen.getByTestId('outcome-cancelled')).toHaveTextContent('1');

    // Your doctors: completed visits only, and the row opens the doctor's profile.
    const doctor = within(screen.getByTestId('team-10'));
    expect(doctor.getByText('Dr. Kaveesha Ekanayake')).toBeInTheDocument();
    expect(doctor.getByText('2 visits')).toBeInTheDocument();
    fireEvent.click(doctor.getByRole('button'));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors/10');

    // Recent activity: newest first, with the reason and the amount paid at the clinic.
    const activity = within(screen.getByTestId('activity-6'));
    expect(activity.getByText('Back pain')).toBeInTheDocument();
    expect(activity.getByText('Paid Rs. 2,500.00')).toBeInTheDocument();
    expect(screen.getAllByTestId(/^activity-/).map((row) => row.dataset.testid)).toEqual(['activity-3', 'activity-6', 'activity-16', 'activity-7']);

    // The chart's figures are also available as a table.
    fireEvent.click(screen.getByRole('button', { name: 'Show as table' }));
    expect(await screen.findByRole('columnheader', { name: 'Month' })).toBeInTheDocument();
  });

  it('keeps the rest of the dashboard when the appointment list fails', async () => {
    patientApi.myAppointments.mockRejectedValue(apiError(500, 'List unavailable'));
    renderPage();
    expect(await screen.findByText('Manage appointment')).toBeInTheDocument();
    expect((await screen.findAllByText("Couldn't load your visit details.")).length).toBeGreaterThan(0);
    expect(screen.getByText('List unavailable')).toBeInTheDocument();
  });

  it('shows what is due at the clinic at the next visits, without any pay action', async () => {
    renderPage();
    expect(await screen.findByText('In 9 days')).toBeInTheDocument();
    expect(screen.getByText('Due at your next visits')).toBeInTheDocument();
    expect(screen.getAllByText('Pay at the clinic, in cash or by card, when you arrive.').length).toBeGreaterThan(0);
    expect(within(screen.getByTestId('due-item-8')).getByText('Today')).toBeInTheDocument();
    expect(screen.getAllByText('Pay at clinic')).toHaveLength(2);
    expect(screen.getByText('2 visits to pay at the clinic')).toBeInTheDocument();
    expect(screen.getAllByText('Rs. 250.00').length).toBeGreaterThan(0);
    expect(screen.getByText('Rs. 150.00')).toBeInTheDocument();
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /pay now|^pay /i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Pay outstanding/)).not.toBeInTheDocument();
  });

  it('opens the visits due at the clinic from the stat card', async () => {
    renderPage();
    await screen.findByText('In 9 days');
    fireEvent.click(screen.getByText('Due at the clinic'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Total: Rs. 250.00')).toBeInTheDocument();
    expect(within(dialog).getAllByText('Pay at clinic')).toHaveLength(2);
    expect(within(dialog).queryByRole('button', { name: /pay now|^pay /i })).not.toBeInTheDocument();
  });

  it('shows a red No-Show notice with a repeat warning and a link to the history', async () => {
    patientApi.myAppointments.mockResolvedValue({
      success: true,
      appointments: [pastMissed, { ...pastMissed, id: 17 }, pastCompleted],
    });
    renderPage();
    const notice = await screen.findByTestId('no-show-summary');
    expect(notice).toHaveTextContent('You missed 2 appointments');
    expect(notice).toHaveTextContent('Repeated no-shows may affect your future bookings.');
    const flags = await screen.findAllByTestId('no-show-flag');
    expect(flags).toHaveLength(2);
    expect(flags[0]).toHaveTextContent('No-Show');
    fireEvent.click(within(notice).getByRole('button', { name: 'View history' }));
    expect(mockNavigate).toHaveBeenCalledWith('/patient/appointment-history');
  });

  it('shows no No-Show notice when every visit was attended', async () => {
    renderPage();
    await screen.findByText('In 9 days');
    await waitFor(() => expect(patientApi.myAppointments).toHaveBeenCalled());
    expect(screen.queryByTestId('no-show-summary')).not.toBeInTheDocument();
  });

  it('shows empty states and links to booking when there is nothing yet', async () => {
    patientApi.dashboard.mockResolvedValue({
      success: true, data: { stats: { upcoming: 0, completed: 0, cancelled: 0 }, nextAppointment: null, recentAppointments: [] },
    });
    patientApi.outstanding.mockResolvedValue({ success: true, totalOutstanding: 0, unpaidAppointments: [] });
    patientApi.myAppointments.mockResolvedValue({ success: true, appointments: [] });
    renderPage();

    expect(await screen.findByText('No upcoming appointments')).toBeInTheDocument();
    expect(screen.getByText('No appointments yet')).toBeInTheDocument();
    expect(await screen.findByText('Nothing to pay right now')).toBeInTheDocument();
    expect(screen.getByText('Nothing due')).toBeInTheDocument();
    expect(screen.getByText('No visits in the last 6 months')).toBeInTheDocument();
    expect(screen.getByText('Doctors you visit will appear here.')).toBeInTheDocument();
    expect(screen.getByText('No visits yet')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Book now/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors');
  });

  it('shows an error with retry when the dashboard fails to load', async () => {
    patientApi.dashboard.mockRejectedValue(apiError(500, 'Internal server error'));
    renderPage();
    expect(await screen.findByText('Failed to load dashboard data.')).toBeInTheDocument();
    expect(screen.getByText('Internal server error')).toBeInTheDocument();

    patientApi.dashboard.mockResolvedValue(dashboard);
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    await waitFor(() => expect(screen.queryByText('Failed to load dashboard data.')).not.toBeInTheDocument());
    expect(patientApi.dashboard).toHaveBeenCalledTimes(2);
  });

  it('navigates from quick actions', async () => {
    renderPage();
    await screen.findByText('Quick actions');
    fireEvent.click(screen.getByRole('button', { name: /View all appointments/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/my-appointments');
    fireEvent.click(screen.getByRole('button', { name: /My profile/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/patient/profile');
    fireEvent.click(screen.getByRole('button', { name: /Appointment history/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/patient/appointment-history');
  });
});
