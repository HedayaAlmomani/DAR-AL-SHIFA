import dayjs from 'dayjs';

// Dates relative to "now" so the upcoming / past rules stay valid whenever the tests run.
const day = (offset) => dayjs().add(offset, 'day').format('YYYY-MM-DD');
// The backend stores appointment dates at UTC midnight.
const apiDate = (offset) => `${day(offset)}T00:00:00.000Z`;

export const DAYS = {
  today: day(0),
  tomorrow: day(1),
  in10: day(10),
  in20: day(20),
  ago5: day(-5),
  ago40: day(-40),
};

export const patientSession = { role: 'patient', user: { id: 7, firstName: 'John', lastName: 'Doe' } };

export const makeAppointment = (overrides = {}) => ({
  id: 1,
  doctorId: 10,
  doctorName: 'Dr. Tharindu Herath',
  specialisation: 'Cardiology',
  profilePhoto: null,
  consultationFee: 2500,
  date: apiDate(10),
  time: '09:00 AM',
  reason: 'General checkup',
  status: 'Pending',
  rejectionReason: null,
  noShow: false,
  payment: null,
  ...overrides,
});

export const upcomingPending = makeAppointment();
export const upcomingConfirmed = makeAppointment({ id: 2, time: '10:00 AM', reason: 'Follow up', status: 'Confirmed', date: apiDate(20) });
export const cancelledWithNote = makeAppointment({
  id: 3, time: '11:00 AM', reason: 'Chest pain', status: 'Cancelled', rejectionReason: 'Doctor unavailable',
});
export const todayConfirmed = makeAppointment({ id: 4, status: 'Confirmed', date: apiDate(0), time: '04:00 PM' });
export const upcomingPaid = makeAppointment({ id: 5, status: 'Paid', date: apiDate(3), doctorName: 'Dr. Jane Doe', doctorId: 12 });
export const pastCompleted = makeAppointment({
  id: 6, status: 'Completed', date: apiDate(-5), doctorName: 'Dr. Kaveesha Ekanayake', specialisation: 'Radiology',
  reason: 'Back pain', notes: 'Patient needs follow-up in 2 weeks',
});
// Marked as No-Show by the doctor (GET /appointments/my sends noShow: true).
export const pastMissed = makeAppointment({
  id: 7, status: 'Missed', noShow: true, date: apiDate(-40), doctorName: 'Dr. John Smith', specialisation: 'Neurology', reason: 'Headache',
});

export const apiError = (status, message) => Object.assign(new Error(message), { response: { status, data: { message } } });

export { apiDate };
