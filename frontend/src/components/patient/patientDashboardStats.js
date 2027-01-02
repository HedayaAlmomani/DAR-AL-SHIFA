import dayjs from 'dayjs';
import { appointmentDay, compareAppointments, isHistory, isNoShow, isUpcoming, statusKey } from './appointmentRules';

// Figures for the patient dashboard, computed from the patient's own appointments (GET /appointments/my).
// Nothing is estimated: every figure is a count of real appointments. The clinic keeps no medical
// records (vitals, diagnoses), so the "health" overview is built from visits only.

// Outcome groups, in chart order; the same order and colours are used by every chart on the page.
export const OUTCOMES = ['completed', 'booked', 'noShow', 'cancelled'];

// Booked = still open: a pending request, a confirmed visit, or one paid online that hasn't happened yet.
const OPEN = ['PENDING', 'CONFIRMED', 'PAID'];

export function outcomeOf(appt) {
  if (isNoShow(appt)) return 'noShow';
  const status = statusKey(appt?.status);
  if (status === 'COMPLETED') return 'completed';
  if (status === 'CANCELLED') return 'cancelled';
  if (OPEN.includes(status)) return 'booked';
  return null;
}

const emptyOutcomes = () => ({ completed: 0, booked: 0, noShow: 0, cancelled: 0 });
const newestFirst = (a, b) => compareAppointments(b, a);
const later = (a, b) => (!b || compareAppointments(a, b) > 0 ? a : b);

// `today` is a dayjs value; passing it in keeps the figures testable and stable within a day.
export function buildPatientStats(appointments = [], today = dayjs(), { monthCount = 6, recentCount = 5, teamCount = 4 } = {}) {
  const todayKey = today.format('YYYY-MM-DD');
  const monthKeys = Array.from({ length: monthCount }, (_, i) => today.subtract(monthCount - 1 - i, 'month').format('YYYY-MM'));
  const months = Object.fromEntries(monthKeys.map((key) => [key, { key, ...emptyOutcomes() }]));

  const outcomes = emptyOutcomes();
  const doctors = new Map(); // doctor -> completed visits with them
  const specialities = new Set();
  const upcoming = [];
  const history = [];
  let lastVisit = null;

  for (const appt of appointments) {
    const outcome = outcomeOf(appt);
    const day = appointmentDay(appt.date);
    if (!outcome || !day) continue;

    outcomes[outcome] += 1;
    if (months[day.slice(0, 7)]) months[day.slice(0, 7)][outcome] += 1;

    if (isUpcoming(appt, todayKey)) upcoming.push(appt);
    if (isHistory(appt, todayKey)) history.push(appt);

    if (outcome === 'completed') {
      lastVisit = later(appt, lastVisit);
      const key = appt.doctorId ?? appt.doctorName;
      const doctor = doctors.get(key) || {
        key,
        doctorId: appt.doctorId,
        doctorName: appt.doctorName,
        specialisation: appt.specialisation,
        profilePhoto: appt.profilePhoto,
        visits: 0,
        last: null,
      };
      doctor.visits += 1;
      doctor.last = later(appt, doctor.last);
      doctors.set(key, doctor);
      if (appt.specialisation) specialities.add(appt.specialisation);
    }
  }

  // Most visits first, then the most recently seen.
  const careTeam = [...doctors.values()].sort((a, b) => b.visits - a.visits || compareAppointments(b.last, a.last));
  const due = outcomes.completed + outcomes.noShow;

  return {
    total: OUTCOMES.reduce((sum, key) => sum + outcomes[key], 0),
    outcomes,
    // Visits attended, out of those that reached a result (completed or no-show).
    attendanceRate: due ? outcomes.completed / due : null,
    months: monthKeys.map((key) => months[key]),
    upcoming: upcoming.sort(compareAppointments),
    // Latest past or closed appointments: visits, no-shows and cancellations.
    recent: history.sort(newestFirst).slice(0, recentCount),
    lastVisit,
    careTeam: careTeam.slice(0, teamCount),
    doctorsSeen: careTeam.length,
    specialitiesSeen: specialities.size,
  };
}
