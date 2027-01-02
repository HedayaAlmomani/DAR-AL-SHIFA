import dayjs from 'dayjs';
import { appointmentDay, WEEK_ORDER } from '../doctorUtils';

// Practice statistics for the doctor dashboard, computed from the doctor's own appointment list
// (GET /doctor/appointments). Nothing here is estimated: every figure is a count or a sum of real rows.

// Outcome groups, in chart order. The same order is used by every chart so each colour keeps its meaning.
export const OUTCOMES = ['completed', 'booked', 'noShow', 'cancelled'];

// Booked = still open: a pending request, a confirmed visit, or one paid online that hasn't happened yet.
const OPEN = ['PENDING', 'CONFIRMED', 'PAID'];
// Same rule as the Earnings page: a successful payment on a completed (or paid-online) visit.
const PAID_VISIT = ['COMPLETED', 'PAID'];

const statusOf = (appt) => String(appt?.status || '').toUpperCase();

export function outcomeOf(appt) {
  const status = statusOf(appt);
  if (status === 'COMPLETED') return 'completed';
  if (status === 'MISSED') return 'noShow';
  if (status === 'CANCELLED') return 'cancelled';
  if (OPEN.includes(status)) return 'booked';
  return null;
}

const emptyOutcomes = () => ({ completed: 0, booked: 0, noShow: 0, cancelled: 0 });

// `today` is a dayjs value; passing it in keeps the figures testable and stable within a day.
export function buildDashboardStats(appointments = [], today = dayjs()) {
  const todayKey = today.format('YYYY-MM-DD');
  const thisMonth = today.format('YYYY-MM');
  const lastMonth = today.subtract(1, 'month').format('YYYY-MM');

  const monthKeys = Array.from({ length: 6 }, (_, i) => today.subtract(5 - i, 'month').format('YYYY-MM'));
  const months = Object.fromEntries(monthKeys.map((key) => [key, { key, ...emptyOutcomes(), earnings: 0 }]));

  const dayKeys = Array.from({ length: 7 }, (_, i) => today.add(i, 'day').format('YYYY-MM-DD'));
  const week = Object.fromEntries(dayKeys.map((key) => [key, { key, confirmed: 0, pending: 0 }]));

  const weekdays = Object.fromEntries(WEEK_ORDER.map((day) => [day, 0]));
  const outcomes = emptyOutcomes();
  // Per patient: an account or a walk-in's clinic file, named by patientKey ("P12" / "C5").
  const completedVisits = new Map(); // patient -> completed visits
  const firstBooking = new Map(); // patient -> first non-cancelled appointment day
  const repeatNoShowSoon = new Set();
  let awaitingOutcome = 0;
  let earningsThisMonth = 0;
  let earningsLastMonth = 0;

  for (const appt of appointments) {
    const patient = appt.patientKey ?? appt.patientId;
    const outcome = outcomeOf(appt);
    const day = appointmentDay(appt.date);
    if (!outcome || !day) continue;
    const status = statusOf(appt);
    const month = day.slice(0, 7);

    outcomes[outcome] += 1;
    if (months[month]) months[month][outcome] += 1;

    if (outcome !== 'cancelled') {
      // dayjs: 0 = Sunday; WEEK_ORDER starts on Monday.
      weekdays[WEEK_ORDER[(dayjs(day).day() + 6) % 7]] += 1;
      const first = firstBooking.get(patient);
      if (!first || day < first) firstBooking.set(patient, day);
    }

    if (outcome === 'completed') {
      completedVisits.set(patient, (completedVisits.get(patient) || 0) + 1);
    }

    if (outcome === 'booked') {
      if (week[day]) {
        week[day][status === 'PENDING' ? 'pending' : 'confirmed'] += 1;
        if (appt.repeatNoShow) repeatNoShowSoon.add(patient);
      }
      // A confirmed visit whose day has passed still needs "Completed" or "No-Show".
      if (status !== 'PENDING' && day < todayKey) awaitingOutcome += 1;
    }

    if (appt.payment && PAID_VISIT.includes(status)) {
      const amount = Number(appt.payment.amount) || 0;
      const paidMonth = appt.payment.paidAt ? dayjs(appt.payment.paidAt).format('YYYY-MM') : month;
      if (months[paidMonth]) months[paidMonth].earnings += amount;
      if (paidMonth === thisMonth) earningsThisMonth += amount;
      if (paidMonth === lastMonth) earningsLastMonth += amount;
    }
  }

  const due = outcomes.completed + outcomes.noShow;
  const seen = completedVisits.size;
  const returning = [...completedVisits.values()].filter((visits) => visits > 1).length;

  return {
    total: OUTCOMES.reduce((sum, key) => sum + outcomes[key], 0),
    outcomes,
    // Patients who came, out of the visits that reached a result (completed or no-show).
    attendanceRate: due ? outcomes.completed / due : null,
    months: monthKeys.map((key) => months[key]),
    week: dayKeys.map((key) => week[key]),
    weekdays: WEEK_ORDER.map((key) => ({ key, count: weekdays[key] })),
    awaitingOutcome,
    repeatNoShowSoon: repeatNoShowSoon.size,
    earnings: {
      thisMonth: earningsThisMonth,
      lastMonth: earningsLastMonth,
      sixMonths: monthKeys.reduce((sum, key) => sum + months[key].earnings, 0),
    },
    patients: {
      seen,
      returning,
      returningRate: seen ? returning / seen : null,
      newThisMonth: [...firstBooking.values()].filter((day) => day.startsWith(thisMonth)).length,
    },
  };
}

// Round axis steps (1, 2, 5 × 10^n) so tick labels stay clean. Counts use whole-number steps.
export function niceTicks(max, { count = 4, integer = false } = {}) {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw) || 10 * power;
  if (integer) step = Math.max(1, Math.round(step));
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => +(i * step).toFixed(10));
}
