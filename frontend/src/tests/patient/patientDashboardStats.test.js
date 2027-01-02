import { describe, expect, it } from 'vitest';
import dayjs from 'dayjs';
import { buildPatientStats, outcomeOf } from '../../components/patient/patientDashboardStats';

// Wednesday 17 June 2026.
const today = dayjs('2026-06-17');
const at = (day) => `${day}T00:00:00.000Z`;
const appt = (id, status, day, extra = {}) => ({
  id, status, date: at(day), time: '09:00 AM', doctorId: 1, doctorName: 'Dr. Ada Lane', specialisation: 'Cardiology', ...extra,
});

const appointments = [
  // Dr. Lane (Cardiology): two completed visits, the later one at 11:00 on the same day as a no-show.
  appt(1, 'Completed', '2026-05-04'),
  appt(2, 'Completed', '2026-06-10', { time: '11:00 AM' }),
  appt(3, 'Missed', '2026-06-10', { noShow: true }),
  // Dr. Reed (Dermatology): one completed visit.
  appt(4, 'Completed', '2026-06-01', { doctorId: 2, doctorName: 'Dr. Sam Reed', specialisation: 'Dermatology' }),
  // A cancellation ahead: closed, so it is history, not upcoming.
  appt(5, 'Cancelled', '2026-06-20'),
  // Open visits: confirmed tomorrow, pending today at 08:00, paid online next week.
  appt(6, 'Confirmed', '2026-06-18'),
  appt(7, 'Pending', '2026-06-17', { time: '08:00 AM' }),
  appt(8, 'Paid', '2026-06-24'),
  // Confirmed last week with no outcome yet: booked, but past.
  appt(9, 'Confirmed', '2026-06-09'),
  // Older than six months: counted in the outcomes, not in the monthly chart.
  appt(10, 'Completed', '2025-11-20', { doctorId: 3, doctorName: 'Dr. Old Timer', specialisation: 'Cardiology' }),
  // Unknown status: ignored everywhere.
  appt(11, 'Archived', '2026-06-02'),
];

describe('buildPatientStats', () => {
  const stats = buildPatientStats(appointments, today);

  it('groups every appointment by outcome', () => {
    expect(outcomeOf({ status: 'Confirmed' })).toBe('booked');
    expect(outcomeOf({ status: 'Confirmed', noShow: true })).toBe('noShow');
    expect(outcomeOf({ status: 'unknown' })).toBeNull();
    expect(stats.outcomes).toEqual({ completed: 4, booked: 4, noShow: 1, cancelled: 1 });
    expect(stats.total).toBe(10);
    // 4 completed out of 4 completed + 1 no-show.
    expect(stats.attendanceRate).toBeCloseTo(0.8);
  });

  it('counts the last six months by appointment date, oldest first', () => {
    expect(stats.months.map((m) => m.key)).toEqual(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']);
    expect(stats.months[4]).toMatchObject({ completed: 1, booked: 0, noShow: 0, cancelled: 0 });
    expect(stats.months[5]).toMatchObject({ completed: 2, booked: 4, noShow: 1, cancelled: 1 });
  });

  it('lists upcoming visits soonest first, without closed or past ones', () => {
    expect(stats.upcoming.map((a) => a.id)).toEqual([7, 6, 8]);
  });

  it('lists recent activity newest first, limited to five', () => {
    // Cancelled ahead (20th), then the 11:00 visit before the 09:00 no-show on the 10th, then older visits.
    expect(stats.recent.map((a) => a.id)).toEqual([5, 2, 3, 9, 4]);
  });

  it('summarises the doctors seen in completed visits', () => {
    expect(stats.lastVisit.id).toBe(2);
    expect(stats.doctorsSeen).toBe(3);
    expect(stats.specialitiesSeen).toBe(2);
    expect(stats.careTeam.map((d) => [d.doctorName, d.visits, d.last.id])).toEqual([
      ['Dr. Ada Lane', 2, 2],
      ['Dr. Sam Reed', 1, 4],
      ['Dr. Old Timer', 1, 10],
    ]);
  });

  it('handles a patient with no appointments', () => {
    const empty = buildPatientStats([], today);
    expect(empty.total).toBe(0);
    expect(empty.attendanceRate).toBeNull();
    expect(empty.lastVisit).toBeNull();
    expect(empty.careTeam).toEqual([]);
    expect(empty.months).toHaveLength(6);
  });
});
