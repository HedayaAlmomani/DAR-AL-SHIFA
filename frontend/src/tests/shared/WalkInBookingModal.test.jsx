import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import dayjs from 'dayjs';
import WalkInBookingModal from '../../components/walkIn/WalkInBookingModal';
import { renderWithProviders } from '../renderWithProviders';
import { toLocalDateStr } from '../../utils/booking';

const TODAY = toLocalDateStr(dayjs());
const huda = { id: 7, name: 'Huda Saleh', firstName: 'Huda', lastName: 'Saleh', phone: '+962795551234', visits: 2 };

const makeApi = () => ({
  searchPatients: vi.fn().mockResolvedValue({ success: true, patients: [huda] }),
  slots: vi.fn().mockResolvedValue({ success: true, slots: ['09:00 AM', '09:30 AM'] }),
  book: vi.fn().mockResolvedValue({
    success: true,
    appointment: { id: 50, date: `${TODAY}T00:00:00.000Z`, time: '09:00 AM', patientName: 'Huda Saleh' },
  }),
});

const slotsKey = (doctor, date) => ['test-slots', doctor, date];
let api;
let onBooked;
let onClose;

const renderModal = (props = {}) =>
  renderWithProviders(
    <WalkInBookingModal open onClose={onClose} api={api} slotsKey={slotsKey} onBooked={onBooked} {...props} />,
    { route: '/doctor/appointments', session: { role: 'doctor', user: { id: 3, firstName: 'Khaled' } } }
  );

const dialog = () => screen.getByRole('dialog');
const bookButton = () => within(dialog()).getByText('Book appointment').closest('button');
const fillNewPatient = () => {
  fireEvent.click(within(dialog()).getByText('New patient'));
  fireEvent.change(within(dialog()).getByLabelText('First name'), { target: { value: 'Huda' } });
  fireEvent.change(within(dialog()).getByLabelText('Last name'), { target: { value: 'Saleh' } });
  fireEvent.change(within(dialog()).getByLabelText('Phone number'), { target: { value: '079 555 1234' } });
};

describe('WalkInBookingModal', () => {
  beforeEach(() => {
    api = makeApi();
    onBooked = vi.fn();
    onClose = vi.fn();
  });

  it('books a new patient in the first free time, confirmed at once', async () => {
    renderModal();
    expect(await within(dialog()).findByText('09:30 AM')).toBeInTheDocument();
    expect(api.slots).toHaveBeenCalledWith('me', TODAY);
    expect(within(dialog()).getByText('The first free time is selected.')).toBeInTheDocument();
    expect(within(dialog()).getByText('Walk-in appointments are confirmed straight away.')).toBeInTheDocument();

    fillNewPatient();
    fireEvent.change(within(dialog()).getByLabelText('Reason for visit (optional)'), { target: { value: ' Fever ' } });
    fireEvent.click(bookButton());

    await waitFor(() => expect(api.book).toHaveBeenCalled());
    expect(api.book.mock.calls[0][0]).toEqual({
      date: TODAY,
      time: '09:00 AM',
      reason: 'Fever',
      patient: { firstName: 'Huda', lastName: 'Saleh', phone: '079 555 1234', email: undefined, dateOfBirth: undefined },
    });
    await waitFor(() => expect(onBooked).toHaveBeenCalledWith(expect.objectContaining({ id: 50 })));
    expect(onClose).toHaveBeenCalled();
  });

  it('checks the new patient fields before booking', async () => {
    renderModal();
    await within(dialog()).findByText('09:30 AM');
    fireEvent.click(within(dialog()).getByText('New patient'));
    fireEvent.change(within(dialog()).getByLabelText('Phone number'), { target: { value: '12' } });
    fireEvent.click(bookButton());
    expect(await within(dialog()).findByText('Enter the first name')).toBeInTheDocument();
    expect(within(dialog()).getByText('Enter a phone number with 7 to 15 digits')).toBeInTheDocument();
    expect(api.book).not.toHaveBeenCalled();
  });

  it('finds an existing patient file by phone and books it in the chosen time', async () => {
    renderModal();
    await within(dialog()).findByText('09:30 AM');
    fireEvent.click(within(dialog()).getByText('09:30 AM'));

    const search = within(dialog()).getByLabelText('Search by phone number or name');
    fireEvent.mouseDown(search);
    fireEvent.change(search, { target: { value: '0795' } });
    await waitFor(() => expect(api.searchPatients).toHaveBeenCalledWith('0795'));
    fireEvent.click(await screen.findByText('Huda Saleh'));
    fireEvent.click(bookButton());

    await waitFor(() => expect(api.book).toHaveBeenCalled());
    expect(api.book.mock.calls[0][0]).toEqual({ date: TODAY, time: '09:30 AM', reason: undefined, clinicPatientId: 7 });
  });

  it("offers the clinic's existing file instead of making a duplicate", async () => {
    api.book
      .mockRejectedValueOnce({
        response: { status: 409, data: { code: 'DUPLICATE_PATIENT', patient: { ...huda, id: 9 } } },
      });
    renderModal();
    await within(dialog()).findByText('09:30 AM');
    fillNewPatient();
    fireEvent.click(bookButton());

    expect(await within(dialog()).findByText('This clinic already has a file for Huda Saleh (+962795551234).')).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByText('Use this file'));
    fireEvent.click(bookButton());

    await waitFor(() => expect(api.book).toHaveBeenCalledTimes(2));
    expect(api.book.mock.calls[1][0]).toEqual({ date: TODAY, time: '09:00 AM', reason: undefined, clinicPatientId: 9 });
  });

  it('says so when the time was just taken and reloads the free times', async () => {
    api.book.mockRejectedValueOnce({ response: { status: 409, data: { message: 'This time slot is already booked' } } });
    renderModal();
    await within(dialog()).findByText('09:30 AM');
    fillNewPatient();
    fireEvent.click(bookButton());
    expect(await screen.findByText('That time was just taken. Choose another time.')).toBeInTheDocument();
    await waitFor(() => expect(api.slots).toHaveBeenCalledTimes(2));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('cannot book on a day without free times', async () => {
    api.slots.mockResolvedValue({ success: true, slots: [] });
    renderModal();
    expect(await within(dialog()).findByText('No free times on this day. Choose another date.')).toBeInTheDocument();
    expect(bookButton()).toBeDisabled();
  });

  it('lets a clinic admin choose the doctor first', async () => {
    renderModal({ doctors: [{ id: 5, name: 'Dr. Khaled Mansour', specialisation: 'General Practice' }] });
    expect(within(dialog()).getByText('Choose a doctor to see the free times.')).toBeInTheDocument();
    expect(api.slots).not.toHaveBeenCalled();

    fireEvent.mouseDown(within(dialog()).getByLabelText('Doctor'));
    fireEvent.click(await screen.findByText('General Practice'));
    await waitFor(() => expect(api.slots).toHaveBeenCalledWith(5, TODAY));
    await within(dialog()).findByText('09:30 AM');

    fillNewPatient();
    fireEvent.click(bookButton());
    await waitFor(() => expect(api.book).toHaveBeenCalled());
    expect(api.book.mock.calls[0][0]).toMatchObject({ doctorId: 5, date: TODAY, time: '09:00 AM' });
  });
});
