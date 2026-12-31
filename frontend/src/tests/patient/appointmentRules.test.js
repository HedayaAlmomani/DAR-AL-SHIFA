import { describe, expect, it } from 'vitest';
import * as rules from '../../components/patient/appointmentRules';

const {
  appointmentDay, canCancel, compareAppointments, isHistory, isNoShow, isPast, isUpcoming, paymentStatus,
  paymentTotal, personFromName, rescheduleAccess, slotMinutes,
} = rules;

const today = '2026-06-15';
const appt = (date, status, time = '09:00 AM', extra = {}) => ({ date: `${date}T00:00:00.000Z`, status, time, ...extra });

describe('appointment rules (mirror the backend)', () => {
  it('splits upcoming and past like the original page', () => {
    expect(isUpcoming(appt('2026-06-15', 'Pending'), today)).toBe(true);
    expect(isUpcoming(appt('2026-06-20', 'Cancelled'), today)).toBe(false);
    expect(isPast(appt('2026-06-20', 'Cancelled'), today)).toBe(true);
    expect(isPast(appt('2026-06-14', 'Confirmed'), today)).toBe(true);
    expect(isHistory(appt('2026-06-20', 'Completed'), today)).toBe(true);
    expect(isHistory(appt('2026-06-20', 'Confirmed'), today)).toBe(false);
  });

  it('moves visits closed on the day (completed or no-show) to the past', () => {
    expect(isUpcoming(appt(today, 'Missed'), today)).toBe(false);
    expect(isPast(appt(today, 'Missed'), today)).toBe(true);
    expect(isUpcoming(appt(today, 'Completed'), today)).toBe(false);
    expect(isPast(appt(today, 'Completed'), today)).toBe(true);
    expect(isUpcoming(appt(today, 'Confirmed'), today)).toBe(true);
  });

  it('recognises a no-show from the flag or the Missed status', () => {
    expect(isNoShow(appt(today, 'Missed'))).toBe(true);
    expect(isNoShow(appt(today, 'MISSED'))).toBe(true);
    expect(isNoShow({ noShow: true })).toBe(true);
    expect(isNoShow(appt(today, 'Completed', '09:00 AM', { noShow: false }))).toBe(false);
    expect(isNoShow(null)).toBe(false);
  });

  it('only lets pending / confirmed future visits be cancelled or rescheduled', () => {
    expect(canCancel(appt('2026-06-20', 'Pending'), today)).toBe(true);
    expect(canCancel(appt('2026-06-20', 'Paid'), today)).toBe(false);
    expect(canCancel(appt('2026-06-10', 'Confirmed'), today)).toBe(false);
    expect(rescheduleAccess(appt('2026-06-20', 'CONFIRMED'), today)).toBe('allowed');
    expect(rescheduleAccess(appt('2026-06-15', 'Confirmed'), today)).toBe('sameDay');
    expect(rescheduleAccess(appt('2026-06-20', 'Completed'), today)).toBe('none');
  });

  it('has no online payment rule any more', () => {
    expect(rules.canPayOnline).toBeUndefined();
  });

  it('derives the payment badge: paid, refunded, or pay at the clinic for confirmed visits', () => {
    expect(paymentStatus(appt(today, 'Paid'))).toBe('PAID');
    expect(paymentStatus(appt(today, 'Completed'), { status: 'SUCCESS', method: 'CASH' })).toBe('PAID');
    // The payment sent with the appointment by GET /appointments/my is used by default.
    expect(paymentStatus(appt(today, 'Completed', '09:00 AM', { payment: { status: 'SUCCESS', method: 'CARD' } }))).toBe('PAID');
    expect(paymentStatus(appt(today, 'Cancelled'), { status: 'REFUNDED' })).toBe('REFUNDED');
    expect(paymentStatus(appt(today, 'Cancelled'))).toBeNull();
    expect(paymentStatus(appt(today, 'Confirmed'))).toBe('PAY_AT_CLINIC');
    expect(paymentStatus(appt(today, 'Pending'))).toBeNull();
    expect(paymentStatus(appt(today, 'Missed'))).toBeNull();
    expect(paymentStatus(appt(today, 'Completed'))).toBeNull();
  });

  it('computes payment totals for clinic and legacy online payments', () => {
    expect(paymentTotal({ total: 0, amount: 2500, serviceFee: 500 })).toBe(3000);
    expect(paymentTotal({ total: 1650 })).toBe(1650);
    expect(paymentTotal({ amount: 150, total: 150, serviceFee: 0, method: 'CASH' })).toBe(150);
    expect(paymentTotal({ amount: 150, total: 0, cardName: 'CLINIC', cardLast4: 'CARD' })).toBe(150);
  });

  it('parses times, dates and doctor names', () => {
    expect(slotMinutes('12:30 PM')).toBe(750);
    expect(slotMinutes('12:00 AM')).toBe(0);
    expect(slotMinutes('14:30')).toBe(870);
    expect(appointmentDay('2026-03-23T00:00:00.000Z')).toBe('2026-03-23');
    expect([appt(today, 'x', '02:00 PM'), appt(today, 'x', '09:00 AM')].sort(compareAppointments)[0].time).toBe('09:00 AM');
    expect(personFromName('Dr. John Michael Smith')).toEqual({ firstName: 'John', lastName: 'Michael Smith' });
  });
});
