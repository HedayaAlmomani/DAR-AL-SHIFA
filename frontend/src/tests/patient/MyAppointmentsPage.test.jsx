import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import MyAppointmentsPage from '../../pages/patient/MyAppointmentsPage';
import { patientApi } from '../../services/patient';
import { renderPatientPage } from './renderPatientPage';
import {
  apiError, cancelledWithNote, makeAppointment, pastCompleted, pastMissed, todayConfirmed, upcomingConfirmed, upcomingPaid,
  upcomingPending,
} from './fixtures';

const { mockNavigate, slotDays } = vi.hoisted(() => {
  const pad = (n) => String(n).padStart(2, '0');
  const at = (offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  return { mockNavigate: vi.fn(), slotDays: { today: at(0), in10: at(10), in12: at(12) } };
});

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

vi.mock('../../services/patient', async () => {
  const actual = await vi.importActual('../../services/patient');
  return {
    ...actual,
    patientApi: { myAppointments: vi.fn(), cancelAppointment: vi.fn(), rescheduleAppointment: vi.fn() },
  };
});

// The real SlotPicker is covered by its own tests; here it only needs to report a choice.
vi.mock('../../components/booking/SlotPicker', () => ({
  default: ({ onChange, excludeSlot }) => (
    <div data-testid="slot-picker" data-exclude={excludeSlot || ''}>
      <button type="button" onClick={() => onChange({ date: slotDays.in12, time: '10:00 AM' })}>pick-new-slot</button>
      <button type="button" onClick={() => onChange({ date: slotDays.today, time: '05:00 PM' })}>pick-today</button>
      <button type="button" onClick={() => onChange({ date: slotDays.in10, time: '09:00 AM' })}>pick-current</button>
      <button type="button" onClick={() => onChange({ date: slotDays.in12, time: null })}>pick-day-only</button>
    </div>
  ),
}));

const renderPage = () => renderPatientPage(<MyAppointmentsPage />, { route: '/my-appointments' });
const mockList = (appointments) => patientApi.myAppointments.mockResolvedValue({ success: true, appointments });
const cardOf = (text) => screen.getByText(text).closest('.appt-card');

async function openReschedule() {
  renderPage();
  const buttons = await screen.findAllByRole('button', { name: /Reschedule/ });
  fireEvent.click(buttons[0]);
  return screen.findByRole('dialog');
}

describe('MyAppointmentsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockList([upcomingPending, upcomingConfirmed, cancelledWithNote]);
  });

  it('lists upcoming appointments soonest first with status badges and "pay at clinic" for confirmed visits', async () => {
    renderPage();
    expect(await screen.findByText('Pending')).toBeInTheDocument();
    expect(screen.getByText('Confirmed')).toBeInTheDocument();
    expect(screen.getAllByText('Dr. Tharindu Herath')).toHaveLength(2);
    expect(screen.queryByText('Cancelled')).not.toBeInTheDocument();
    expect(screen.queryByText('Unpaid')).not.toBeInTheDocument();

    const cards = document.querySelectorAll('.appt-card');
    expect(cards[0]).toHaveTextContent('09:00 AM');
    expect(cards[1]).toHaveTextContent('10:00 AM');
    expect(screen.getAllByRole('button', { name: /Reschedule/ })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /Cancel/ })).toHaveLength(2);

    // The confirmed visit is paid at the clinic: a tag and the fee to bring, no pay button.
    const confirmed = screen.getByTestId('appointment-2');
    expect(within(confirmed).getByText('Pay at clinic')).toBeInTheDocument();
    expect(within(confirmed).getByTestId('pay-at-clinic-hint')).toHaveTextContent('Pay Rs. 2,500.00 at the clinic (cash or card)');
    expect(within(screen.getByTestId('appointment-1')).queryByText('Pay at clinic')).not.toBeInTheDocument();
  });

  it('never offers online payment', async () => {
    mockList([upcomingPending, upcomingConfirmed, todayConfirmed, upcomingPaid]);
    renderPage();
    await screen.findAllByText('Pending');
    expect(screen.queryByRole('button', { name: /pay now|^pay /i })).not.toBeInTheDocument();
    expect(document.querySelector('a[href^="/patient/payment"]')).toBeNull();
    expect(screen.getAllByText('Pay at clinic')).toHaveLength(2);
  });

  it('shows cancelled visits under Past with the doctor note and no actions', async () => {
    renderPage();
    await screen.findByText('Pending');
    fireEvent.click(screen.getByRole('tab', { name: /Past/ }));
    expect(await screen.findByText('Cancelled')).toBeInTheDocument();
    expect(screen.getByText('Note from doctor')).toBeInTheDocument();
    expect(screen.getByText('Doctor unavailable')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reschedule/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Pay at clinic')).not.toBeInTheDocument();
  });

  it('flags a missed appointment in red with an explanation', async () => {
    mockList([upcomingPending, pastMissed]);
    renderPage();
    await screen.findByText('Pending');
    const summary = screen.getByTestId('no-show-summary');
    expect(summary).toHaveTextContent('You missed 1 appointment');
    fireEvent.click(within(summary).getByRole('button', { name: 'Show past visits' }));

    const card = await screen.findByTestId('appointment-7');
    const flag = within(card).getByTestId('no-show-flag');
    expect(flag).toHaveTextContent('No-Show');
    expect(flag).toHaveClass('ant-tag-red', 'ant-tag-solid');
    expect(within(card).getByTestId('no-show-notice')).toHaveTextContent('You did not attend this appointment.');
    expect(within(card).queryByRole('button', { name: /Reschedule|Cancel/ })).not.toBeInTheDocument();
  });

  it('lists a visit marked as No-Show today under Past', async () => {
    mockList([makeAppointment({ id: 9, status: 'Missed', noShow: true, date: todayConfirmed.date })]);
    renderPage();
    expect(await screen.findByText('You have no upcoming appointments')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Past/ }));
    expect(await screen.findByTestId('no-show-flag')).toBeInTheDocument();
  });

  it('shows the empty state with a booking link', async () => {
    mockList([]);
    renderPage();
    expect(await screen.findByText('No appointments')).toBeInTheDocument();
    expect(screen.getByText('You have no upcoming appointments')).toBeInTheDocument();
    const bookButtons = screen.getAllByRole('button', { name: /Book an appointment/ });
    fireEvent.click(bookButtons[bookButtons.length - 1]);
    expect(mockNavigate).toHaveBeenCalledWith('/doctors');
  });

  it('shows an error state with retry when loading fails', async () => {
    patientApi.myAppointments.mockRejectedValue(apiError(500, 'Internal server error'));
    renderPage();
    expect(await screen.findByText('Failed to load your appointments.')).toBeInTheDocument();
    mockList([upcomingPending]);
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    expect(await screen.findByText('Pending')).toBeInTheDocument();
  });

  it('treats legacy paid visits as confirmed + paid, without cancel or the clinic tag', async () => {
    mockList([upcomingPaid]);
    renderPage();
    expect(await screen.findByText('Paid')).toBeInTheDocument();
    expect(screen.getByText('Confirmed')).toBeInTheDocument();
    expect(screen.queryByText('Pay at clinic')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cancel/ })).not.toBeInTheDocument();
    expect(screen.getByText('Go to billing')).toBeInTheDocument();
  });

  it('shows a completed visit as paid at the clinic with its method', async () => {
    mockList([{ ...pastCompleted, payment: { amount: 2500, method: 'CASH', status: 'SUCCESS', paidAt: '2026-03-15T07:05:27.565Z' } }]);
    renderPage();
    expect(await screen.findByText('You have no upcoming appointments')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Past/ }));
    expect(await screen.findByText('Paid')).toBeInTheDocument();
    expect(screen.getByText('Cash at clinic')).toBeInTheDocument();
    expect(screen.queryByText(/••••/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('no-show-summary')).not.toBeInTheDocument();
  });

  it('disables rescheduling on the day of the visit', async () => {
    mockList([todayConfirmed]);
    renderPage();
    expect(await screen.findByText('Today')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reschedule/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Cancel/ })).toBeEnabled();
  });

  describe('reschedule', () => {
    it('opens the dialog with steps and the current appointment', async () => {
      const dialog = await openReschedule();
      expect(within(dialog).getByText('Reschedule appointment')).toBeInTheDocument();
      expect(within(dialog).getByText('Dr. Tharindu Herath')).toBeInTheDocument();
      expect(within(dialog).getByText('Select date')).toBeInTheDocument();
      expect(within(dialog).getByText('Pick time slot')).toBeInTheDocument();
      expect(within(dialog).getByText('Confirm')).toBeInTheDocument();
      expect(within(dialog).getByText('Current appointment')).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Confirm reschedule' })).toBeDisabled();
    });

    it('sends the new date and time and closes on success', async () => {
      patientApi.rescheduleAppointment.mockResolvedValue({ success: true, message: 'ok' });
      const dialog = await openReschedule();
      fireEvent.click(within(dialog).getByText('pick-new-slot'));
      expect(within(dialog).getByText('New appointment time')).toBeInTheDocument();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm reschedule' }));

      await waitFor(() => expect(patientApi.rescheduleAppointment).toHaveBeenCalledWith(1, { date: slotDays.in12, time: '10:00 AM' }));
      expect(await screen.findByText('Appointment rescheduled. Awaiting doctor confirmation.')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByText('Current appointment')).not.toBeInTheDocument());
      // The list is refreshed after the change.
      await waitFor(() => expect(patientApi.myAppointments).toHaveBeenCalledTimes(2));
    });

    it('shows the server error, e.g. a slot that was just taken', async () => {
      patientApi.rescheduleAppointment.mockRejectedValue(apiError(409, 'This time slot is already booked'));
      const dialog = await openReschedule();
      fireEvent.click(within(dialog).getByText('pick-new-slot'));
      fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm reschedule' }));
      expect(await within(dialog).findByText('This time slot is already booked')).toBeInTheDocument();
    });

    it('does not allow today, the current slot or a missing time', async () => {
      const dialog = await openReschedule();
      const confirm = within(dialog).getByRole('button', { name: 'Confirm reschedule' });

      fireEvent.click(within(dialog).getByText('pick-today'));
      expect(within(dialog).getByText(/must be on a future date/)).toBeInTheDocument();
      expect(confirm).toBeDisabled();

      fireEvent.click(within(dialog).getByText('pick-current'));
      expect(within(dialog).getByText(/This is your current time/)).toBeInTheDocument();
      expect(within(dialog).getByTestId('slot-picker')).toHaveAttribute('data-exclude', '09:00 AM');
      expect(confirm).toBeDisabled();

      fireEvent.click(within(dialog).getByText('pick-day-only'));
      expect(within(dialog).getByText('Step 2 of 3: pick a time slot')).toBeInTheDocument();
      expect(confirm).toBeDisabled();
      expect(patientApi.rescheduleAppointment).not.toHaveBeenCalled();
    });

    it('closes with the Cancel button', async () => {
      const dialog = await openReschedule();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByText('Current appointment')).not.toBeInTheDocument());
    });
  });

  describe('cancel', () => {
    it('asks for confirmation and cancels the appointment', async () => {
      patientApi.cancelAppointment.mockResolvedValue({ success: true });
      renderPage();
      await screen.findByText('Pending');
      fireEvent.click(within(cardOf('Pending')).getByRole('button', { name: /Cancel/ }));

      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('Cancel appointment?')).toBeInTheDocument();
      expect(within(dialog).getByText('Selected appointment')).toBeInTheDocument();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Yes, cancel appointment' }));

      await waitFor(() => expect(patientApi.cancelAppointment).toHaveBeenCalledWith(1));
      expect(await screen.findByText('Appointment cancelled.')).toBeInTheDocument();
    });

    it('keeps the appointment when the patient changes their mind', async () => {
      renderPage();
      await screen.findByText('Pending');
      fireEvent.click(within(cardOf('Pending')).getByRole('button', { name: /Cancel/ }));
      const dialog = await screen.findByRole('dialog');
      fireEvent.click(within(dialog).getByRole('button', { name: 'No, keep appointment' }));
      await waitFor(() => expect(screen.queryByText('Cancel appointment?')).not.toBeInTheDocument());
      expect(patientApi.cancelAppointment).not.toHaveBeenCalled();
    });

    it('shows the server error inside the dialog', async () => {
      patientApi.cancelAppointment.mockRejectedValue(apiError(400, 'Only pending or confirmed appointments can be cancelled'));
      renderPage();
      await screen.findByText('Pending');
      fireEvent.click(within(cardOf('Pending')).getByRole('button', { name: /Cancel/ }));
      const dialog = await screen.findByRole('dialog');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Yes, cancel appointment' }));
      expect(await within(dialog).findByText('Only pending or confirmed appointments can be cancelled')).toBeInTheDocument();
    });
  });
});
