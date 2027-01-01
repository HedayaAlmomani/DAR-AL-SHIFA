import { describe, expect, it } from 'vitest';
import dayjs from 'dayjs';
import { buildDashboardStats, niceTicks, outcomeOf } from '../../components/doctor/dashboard/dashboardStats';

// Wednesday 17 June 2026.
const today = dayjs('2026-06-17');
const at = (day) => `${day}T00:00:00.000Z`;

const appointments = [
  // Patient 1: two completed visits (a returning patient), both paid.
  { id: 1, patientId: 1, status: 'COMPLETED', date: at('2026-05-04'), payment: { amount: 2000, paidAt: '2026-05-04T10:00:00.000Z' } },
  { id: 2, patientId: 1, status: 'COMPLETED', date: at('2026-06-10'), payment: { amount: 3000, paidAt: '2026-06-10T10:00:00.000Z' } },
  // Patient 2: one completed visit without a recorded payment, and one no-show.
  { id: 3, patientId: 2, status: 'COMPLETED', date: at('2026-06-01'), payment: null },
  { id: 4, patientId: 2, status: 'MISSED', date: at('2026-06-03') },
  // Patient 3: cancelled only, so never counted as new or seen.
  { id: 5, patientId: 3, status: 'CANCELLED', date: at('2026-06-12') },
  // Patient 4: first booked this month: confirmed tomorrow, flagged for repeat no-shows.
  { id: 6, patientId: 4, status: 'CONFIRMED', date: at('2026-06-18'), repeatNoShow: true },
  // Patient 5: a pending request in two days, and a confirmed visit last week with no outcome yet.
  { id: 7, patientId: 5, status: 'PENDING', date: at('2026-06-19') },
  { id: 8, patientId: 5, status: 'CONFIRMED', date: at('2026-06-09') },
  // Paid online, visit still ahead (booked): earns money but is not yet completed.
  { id: 9, patientId: 6, status: 'PAID', date: at('2026-06-23'), payment: { amount: 1500, paidAt: '2026-06-15T09:00:00.000Z' } },
  // Older than six months: counted in the all-time outcomes, not in the monthly chart.
  { id: 10, patientId: 1, status: 'COMPLETED', date: at('2025-11-20') },
  // A cancelled visit that had been paid: not earnings (same rule as the Earnings page).
  { id: 11, patientId: 7, status: 'CANCELLED', date: at('2026-06-05'), payment: { amount: 999, paidAt: '2026-06-01T09:00:00.000Z' } },
];

describe('buildDashboardStats', () => {
  const stats = buildDashboardStats(appointments, today);

  it('groups every appointment by outcome', () => {
    expect(outcomeOf({ status: 'Confirmed' })).toBe('booked');
    expect(outcomeOf({ status: 'unknown' })).toBeNull();
    expect(stats.outcomes).toEqual({ completed: 4, booked: 4, noShow: 1, cancelled: 2 });
    expect(stats.total).toBe(11);
    // 4 completed out of 4 completed + 1 no-show.
    expect(stats.attendanceRate).toBeCloseTo(0.8);
  });

  it('builds the last six months, oldest first', () => {
    expect(stats.months.map((m) => m.key)).toEqual(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']);
    const june = stats.months.at(-1);
    expect(june).toMatchObject({ completed: 2, booked: 4, noShow: 1, cancelled: 2, earnings: 4500 });
    expect(stats.months[4]).toMatchObject({ completed: 1, earnings: 2000 });
  });

  it('sums earnings by the month they were paid, with last month for context', () => {
    expect(stats.earnings).toEqual({ thisMonth: 4500, lastMonth: 2000, sixMonths: 6500 });
    const noHistory = buildDashboardStats([appointments[1]], today);
    expect(noHistory.earnings).toMatchObject({ thisMonth: 3000, lastMonth: 0 });
  });

  it('counts open bookings for the next seven days and what needs attention', () => {
    expect(stats.week.map((d) => d.key)).toEqual([
      '2026-06-17', '2026-06-18', '2026-06-19', '2026-06-20', '2026-06-21', '2026-06-22', '2026-06-23',
    ]);
    expect(stats.week[1]).toMatchObject({ confirmed: 1, pending: 0 });
    expect(stats.week[2]).toMatchObject({ confirmed: 0, pending: 1 });
    expect(stats.week[6]).toMatchObject({ confirmed: 1, pending: 0 });
    expect(stats.awaitingOutcome).toBe(1);
    expect(stats.repeatNoShowSoon).toBe(1);
  });

  it('describes the patients: seen, returning and new this month', () => {
    expect(stats.patients).toEqual({ seen: 2, returning: 1, returningRate: 0.5, newThisMonth: 4 });
  });

  it('counts busy weekdays without cancelled visits', () => {
    const byDay = Object.fromEntries(stats.weekdays.map((d) => [d.key, d.count]));
    expect(stats.weekdays[0].key).toBe('MONDAY');
    // Mon: 4 May, 1 Jun. Tue: 9, 23 Jun. Wed: 3, 10 Jun. Thu: 18 Jun, 20 Nov 2025. Fri: 19 Jun.
    expect(byDay).toEqual({ MONDAY: 2, TUESDAY: 2, WEDNESDAY: 2, THURSDAY: 2, FRIDAY: 1, SATURDAY: 0, SUNDAY: 0 });
  });

  it('returns empty figures without appointments', () => {
    const empty = buildDashboardStats([], today);
    expect(empty.total).toBe(0);
    expect(empty.attendanceRate).toBeNull();
    expect(empty.patients.returningRate).toBeNull();
    expect(empty.months).toHaveLength(6);
  });
});

describe('niceTicks', () => {
  it('uses round steps and whole numbers for counts', () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(1, { integer: true })).toEqual([0, 1]);
    expect(niceTicks(3, { integer: true })).toEqual([0, 1, 2, 3]);
    expect(niceTicks(7, { integer: true })).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(4500)).toEqual([0, 2000, 4000, 6000]);
  });
});
