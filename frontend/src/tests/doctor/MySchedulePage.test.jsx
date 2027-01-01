import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import dayjs from 'dayjs';
import { renderWithProviders } from '../renderWithProviders';
import MySchedulePage from '../../pages/doctor/MySchedulePage';
import { doctorPortalApi } from '../../services/doctorPortal';
import { toLocalDateStr } from '../../utils/booking';
import { expectModalClosed } from './helpers';

vi.mock('../../services/doctorPortal', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    doctorPortalApi: {
      schedule: vi.fn(),
      blockSlot: vi.fn(),
      unblockSlot: vi.fn(),
      patientNotes: vi.fn(),
      saveNotes: vi.fn(),
      complete: vi.fn(),
      noShow: vi.fn(),
      profile: vi.fn(),
    },
  };
});

const session = { role: 'doctor', user: { id: 2, firstName: 'Arjun', lastName: 'Kumar' } };
const today = toLocalDateStr(new Date());
const monday = dayjs().startOf('day').subtract((dayjs().day() + 6) % 7, 'day');
const weekStart = toLocalDateStr(monday);
const weekEnd = toLocalDateStr(monday.add(6, 'day'));

const schedule = {
  success: true,
  appointments: [
    {
      id: 1, patientId: 9, patientName: 'John Smith', patientPhone: '0771234567', date: `${today}T00:00:00.000Z`,
      time: '10:00 AM', reason: 'Checkup', status: 'CONFIRMED', notes: null, rejectionReason: null,
      noShowCount: 1, repeatNoShow: false,
    },
  ],
  blockedSlots: [{ id: 4, doctorId: 2, date: `${today}T00:00:00.000Z`, startTime: '08:00', endTime: '09:00', reason: 'Lunch break' }],
};

const renderPage = () => renderWithProviders(<MySchedulePage />, { route: '/doctor/schedule', session });

const useWideScreen = () => {
  const original = window.matchMedia;
  beforeEach(() => {
    window.matchMedia = (query) => ({
      matches: /min-width/.test(query),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    });
  });
  afterEach(() => {
    window.matchMedia = original;
  });
};

describe('MySchedulePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    doctorPortalApi.schedule.mockResolvedValue(schedule);
    doctorPortalApi.patientNotes.mockResolvedValue({ success: true, notes: [] });
  });

  it('loads the current Monday-to-Sunday week and shows today\'s agenda', async () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'My Schedule' })).toBeInTheDocument();
    // The name can also show in the Next patient card, depending on the time of day.
    expect((await screen.findAllByText('John Smith')).length).toBeGreaterThan(0);
    expect(doctorPortalApi.schedule).toHaveBeenCalledWith(weekStart, weekEnd);
    expect(screen.getByText('Lunch break')).toBeInTheDocument();
    expect(screen.getAllByText('Blocked').length).toBeGreaterThan(0);
  });

  it('opens the appointment details and closes them', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Open appointment with John Smith/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Appointment Details')).toBeInTheDocument();
    expect(within(dialog).getByText('John Smith')).toBeInTheDocument();
    expect(within(dialog).getByText('Checkup')).toBeInTheDocument();
    expect(within(dialog).getByText('0771234567')).toBeInTheDocument();
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1));
    await expectModalClosed('Appointment Details');
  });

  it('records a no-show from the appointment details', async () => {
    doctorPortalApi.noShow.mockResolvedValue({ success: true, noShowCount: 2, repeatNoShow: true });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Open appointment with John Smith/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('1 no-show')).toBeInTheDocument();
    expect(within(dialog).getByText('After the visit, record the outcome:')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: /No-Show/ }));
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Mark No-Show' }).length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByRole('button', { name: 'Mark No-Show' }).at(-1));
    await waitFor(() => expect(doctorPortalApi.noShow).toHaveBeenCalledWith(1));
    await expectModalClosed('Appointment Details');
    await waitFor(() => expect(doctorPortalApi.schedule).toHaveBeenCalledTimes(2));
  });

  it('opens the patient notes from the appointment details', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Open appointment with John Smith/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Add notes/ }));
    expect(await screen.findByText('Patient Notes - John Smith')).toBeInTheDocument();
    await waitFor(() => expect(doctorPortalApi.patientNotes).toHaveBeenCalledWith(9));
  });

  it('requires a reason to block a slot and sends the original payload', async () => {
    doctorPortalApi.blockSlot.mockResolvedValue({ success: true, blockedSlot: { id: 5 } });
    renderPage();
    await screen.findAllByText('John Smith');
    fireEvent.click(screen.getByRole('button', { name: /Block Slot/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Block a Time Slot')).toBeInTheDocument();
    expect(within(dialog).getByText(/Blocking .* from 08:00 AM to 09:00 AM/)).toBeInTheDocument();
    // A block already starts at 8 AM today in the mock data.
    expect(within(dialog).getByText('A block already starts at this time.')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Block Slot' }));
    expect(await within(dialog).findByText('Please enter a reason for blocking this slot.')).toBeInTheDocument();
    expect(doctorPortalApi.blockSlot).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByPlaceholderText(/Lunch break/), { target: { value: 'Meeting' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Block Slot' }));
    await waitFor(() =>
      expect(doctorPortalApi.blockSlot).toHaveBeenCalledWith({ date: today, startTime: '08:00', endTime: '09:00', reason: 'Meeting' })
    );
    expect(await screen.findByText('Time slot blocked')).toBeInTheDocument();
    await waitFor(() => expect(doctorPortalApi.schedule).toHaveBeenCalledTimes(2));
  });

  it('shows the server error inside the block modal', async () => {
    doctorPortalApi.blockSlot.mockRejectedValue({ response: { data: { message: 'A non-cancelled appointment already exists in this slot' } } });
    renderPage();
    await screen.findAllByText('John Smith');
    fireEvent.click(screen.getByRole('button', { name: /Block Slot/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByPlaceholderText(/Lunch break/), { target: { value: 'Meeting' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Block Slot' }));
    expect(await within(dialog).findByText('A non-cancelled appointment already exists in this slot')).toBeInTheDocument();
  });

  it('unblocks a slot after confirmation', async () => {
    doctorPortalApi.unblockSlot.mockResolvedValue({ success: true });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Unblock/ }));
    expect((await screen.findAllByText('Unblock this time?')).length).toBeGreaterThan(0);
    // The confirmation's OK button renders after the chip's own Unblock button.
    await waitFor(() => expect(screen.getAllByRole('button', { name: /Unblock/ }).length).toBeGreaterThan(1));
    fireEvent.click(screen.getAllByRole('button', { name: /Unblock/ }).at(-1));
    await waitFor(() => expect(doctorPortalApi.unblockSlot).toHaveBeenCalledWith(4));
    expect(await screen.findByText('Time slot unblocked')).toBeInTheDocument();
  });

  it('moves between weeks and back to this week', async () => {
    renderPage();
    await screen.findAllByText('John Smith');
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    await waitFor(() =>
      expect(doctorPortalApi.schedule).toHaveBeenLastCalledWith(toLocalDateStr(monday.add(7, 'day')), toLocalDateStr(monday.add(13, 'day')))
    );
    fireEvent.click(screen.getByRole('button', { name: /This week/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: /This week/ })).toBeDisabled());
  });

  it('goes to the availability page', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Edit Availability/ }));
    expect(await screen.findByTestId('navigated-away')).toBeInTheDocument();
  });

  it('shows an error when the schedule cannot be loaded', async () => {
    doctorPortalApi.schedule.mockRejectedValue({ response: { status: 500, data: { message: 'Internal server error' } } });
    renderPage();
    expect(await screen.findByText('Failed to load your schedule.')).toBeInTheDocument();
  });

  it('switches to the month view and opens a day from it', async () => {
    renderPage();
    await screen.findAllByText('John Smith');
    fireEvent.click(screen.getByRole('radio', { name: 'Month' }));
    const first = dayjs().startOf('month');
    const last = dayjs().endOf('month').startOf('day');
    const gridStart = first.subtract((first.day() + 6) % 7, 'day');
    const gridEnd = last.subtract((last.day() + 6) % 7, 'day').add(6, 'day');
    await waitFor(() =>
      expect(doctorPortalApi.schedule).toHaveBeenLastCalledWith(toLocalDateStr(gridStart), toLocalDateStr(gridEnd))
    );
    expect(screen.getByTestId('week-range')).toHaveTextContent(dayjs().format('MMMM YYYY'));
    expect(screen.getByRole('button', { name: /This month/ })).toBeDisabled();

    fireEvent.click(await screen.findByRole('button', { name: `${dayjs().format('dddd, D MMMM')}, 1 visit, Blocked` }));
    expect(screen.getByRole('radio', { name: 'Day' })).toBeChecked();
    expect(screen.getByTestId('week-range')).toHaveTextContent(dayjs().format('dddd, D MMM YYYY'));
    expect(screen.getByRole('button', { name: /Open appointment with John Smith/ })).toBeInTheDocument();
  });

  it('steps through single days in the day view', async () => {
    renderPage();
    await screen.findAllByText('John Smith');
    fireEvent.click(screen.getByRole('radio', { name: 'Day' }));
    expect(screen.getByRole('button', { name: /Today/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Next day' }));
    expect(screen.getByTestId('week-range')).toHaveTextContent(dayjs().add(1, 'day').format('dddd, D MMM YYYY'));
    fireEvent.click(screen.getByRole('button', { name: /Today/ }));
    expect(screen.getByRole('button', { name: /Today/ })).toBeDisabled();
    expect(screen.getByTestId('week-range')).toHaveTextContent(dayjs().format('dddd, D MMM YYYY'));
  });

  describe('today panel', () => {
    const todayAt = (hour) => dayjs(today).hour(hour).toDate();
    const withMoreVisits = {
      ...schedule,
      appointments: [
        ...schedule.appointments,
        { ...schedule.appointments[0], id: 2, patientId: 10, patientName: 'Mary Jones', time: '11:30 AM', status: 'PENDING', noShowCount: 0 },
        { ...schedule.appointments[0], id: 3, patientId: 11, patientName: 'Sam Lee', time: '08:30 AM', status: 'COMPLETED', noShowCount: 0 },
      ],
    };
    const kpi = (label) => screen.getByText(label).previousSibling;

    afterEach(() => vi.useRealTimers());

    it('shows the next patient, the rest of today and the summary strip', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(todayAt(9));
      doctorPortalApi.schedule.mockResolvedValue(withMoreVisits);
      renderPage();
      fireEvent.click(await screen.findByRole('button', { name: 'View appointment' }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('John Smith')).toBeInTheDocument();

      expect(screen.getByText('Later today')).toBeInTheDocument();
      expect(screen.getAllByText('Mary Jones')).toHaveLength(2); // day list + Later today
      expect(screen.getAllByText('Sam Lee')).toHaveLength(1); // already seen, so only in the day list
      expect(kpi('appointments')).toHaveTextContent('3');
      expect(kpi('completed')).toHaveTextContent('1');
      expect(kpi('upcoming')).toHaveTextContent('2');
      expect(kpi('blocked')).toHaveTextContent('1');
    });

    it('says when nobody else is due today', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(todayAt(23));
      doctorPortalApi.schedule.mockResolvedValue(withMoreVisits);
      renderPage();
      expect(await screen.findByText('No more patients today.')).toBeInTheDocument();
      expect(screen.getByText('Nothing else today.')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'View appointment' })).not.toBeInTheDocument();
      expect(kpi('upcoming')).toHaveTextContent('0');
    });
  });

  describe('on wide screens', () => {
    useWideScreen();

    it('renders the weekly grid with hour rows, appointments and blocks', async () => {
      renderPage();
      // The name can also show in the Next patient card, depending on the time of day.
      expect((await screen.findAllByText('John Smith')).length).toBeGreaterThan(0);
      expect(screen.getAllByText('08:00 AM').length).toBeGreaterThan(0);
      expect(screen.getAllByText('06:00 PM').length).toBeGreaterThan(0);
      expect(screen.getByText('Lunch break')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Open appointment with John Smith/ }));
      expect(await screen.findByText('Appointment Details')).toBeInTheDocument();
    });

    it('counts visits per day and narrows the grid to one day in the day view', async () => {
      renderPage();
      await screen.findAllByText('John Smith');
      expect(screen.getByText('1 visit')).toBeInTheDocument();
      expect(screen.getAllByText('No visits')).toHaveLength(6);

      fireEvent.click(screen.getByRole('radio', { name: 'Day' }));
      expect(screen.getByRole('region', { name: `Schedule for ${dayjs().format('dddd, D MMM YYYY')}` })).toBeInTheDocument();
      expect(screen.queryAllByText('No visits')).toHaveLength(0);
      expect(screen.getByText('1 visit')).toBeInTheDocument();
      expect(screen.getByText('Lunch break')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Open appointment with John Smith/ })).toBeInTheDocument();
    });
  });
});
