import { describe, expect, it, vi } from 'vitest';
import {
  feeBreakdown, invoiceNumber, isClinicPayment, isOnlinePayment, normalizeAppointment, paymentMatches, paymentMethod,
  refundBlockReason,
} from '../../components/billing/billingUtils';

describe('billingUtils', () => {
  it('formats invoice numbers like the original app', () => {
    expect(invoiceNumber(1)).toBe('INV-000001');
    expect(invoiceNumber(123456)).toBe('INV-123456');
    expect(invoiceNumber(null)).toBe('');
  });

  it('reads the payment method from every backend shape', () => {
    expect(paymentMethod({ method: 'CASH' })).toBe('CASH');
    expect(paymentMethod({ method: 'card' })).toBe('CARD');
    expect(paymentMethod({ method: 'ONLINE_CARD', cardLast4: '1234' })).toBe('ONLINE_CARD');
    // Raw row of GET /payments/appointment/:id: clinic payments are marked with cardName 'CLINIC'.
    expect(paymentMethod({ cardName: 'CLINIC', cardLast4: 'CARD' })).toBe('CARD');
    expect(paymentMethod({ cardName: 'CLINIC', cardLast4: 'CASH' })).toBe('CASH');
    expect(paymentMethod({ cardName: 'John Smith', cardLast4: '3456' })).toBe('ONLINE_CARD');
    expect(paymentMethod(null)).toBeNull();
    expect(isClinicPayment({ method: 'CASH' })).toBe(true);
    expect(isOnlinePayment({ method: 'CASH' })).toBe(false);
    expect(isOnlinePayment({ method: 'ONLINE_CARD' })).toBe(true);
  });

  it('charges clinic payments the consultation fee only, and keeps legacy online totals', () => {
    expect(feeBreakdown({ amount: 150, serviceFee: 0, total: 150, method: 'CASH' })).toEqual({ amount: 150, serviceFee: 0, total: 150 });
    expect(feeBreakdown({ amount: 150, total: 0, cardName: 'CLINIC', cardLast4: 'CARD' })).toEqual({ amount: 150, serviceFee: 0, total: 150 });
    expect(feeBreakdown({ amount: 2500, serviceFee: 500, total: 3000, method: 'ONLINE_CARD' })).toEqual({ amount: 2500, serviceFee: 500, total: 3000 });
    // Old online records saved before the backend stored the fee.
    expect(feeBreakdown({ amount: 1000, serviceFee: 0, total: 0 })).toEqual({ amount: 1000, serviceFee: 500, total: 1500 });
    expect(feeBreakdown({ amount: 1000 })).toEqual({ amount: 1000, serviceFee: 500, total: 1500 });
  });

  it('offers refunds for online card payments only, with the old backend rules', () => {
    expect(refundBlockReason({ status: 'SUCCESS', method: 'ONLINE_CARD' }, 'Paid')).toBeNull();
    expect(refundBlockReason({ status: 'SUCCESS', method: 'ONLINE_CARD' }, undefined)).toBeNull();
    expect(refundBlockReason({ status: 'REFUNDED', method: 'ONLINE_CARD' }, 'Cancelled')).toBe('refunded');
    expect(refundBlockReason({ status: 'SUCCESS', method: 'ONLINE_CARD' }, 'Completed')).toBe('visitTookPlace');
    expect(refundBlockReason({ status: 'SUCCESS', method: 'ONLINE_CARD' }, 'MISSED')).toBe('visitTookPlace');
    expect(refundBlockReason({ status: 'SUCCESS', method: 'CASH' }, 'Completed')).toBe('clinic');
    expect(refundBlockReason({ status: 'SUCCESS', method: 'CARD' }, 'Paid')).toBe('clinic');
  });

  it('normalises appointments from navigation state and from the API, with the no-show flag', () => {
    expect(normalizeAppointment({ id: '3', doctorName: 'Dr. A B', consultationFee: 150, status: 'Confirmed' })).toMatchObject({
      id: 3, doctorName: 'Dr. A B', consultationFee: 150, status: 'CONFIRMED', noShow: false, payment: null,
    });
    expect(normalizeAppointment({ id: 4, doctor: { firstName: 'Ada', lastName: 'L', consultationFee: 90 } })).toMatchObject({
      doctorName: 'Dr. Ada L', consultationFee: 90, status: undefined,
    });
    expect(normalizeAppointment({ id: 5, status: 'Missed', noShow: true })).toMatchObject({ status: 'MISSED', noShow: true });
    expect(normalizeAppointment({ id: 6, status: 'Completed', payment: { method: 'CARD', status: 'SUCCESS' } }).payment).toEqual({
      method: 'CARD', status: 'SUCCESS',
    });
    expect(normalizeAppointment(null)).toBeNull();
  });

  it('matches searches on doctor, invoice number, method and date', () => {
    const p = { id: 42, doctorName: 'Dr. Sandun Perera', specialisation: 'Cardiology', paidAt: '2026-03-12T09:30:00.000Z', method: 'CASH' };
    expect(paymentMatches(p, 'sandun')).toBe(true);
    expect(paymentMatches(p, 'cardio')).toBe(true);
    expect(paymentMatches(p, 'inv-000042')).toBe(true);
    expect(paymentMatches(p, '2026-03-12')).toBe(true);
    expect(paymentMatches(p, 'cash')).toBe(true);
    expect(paymentMatches(p, 'clinic')).toBe(true);
    expect(paymentMatches(p, 'online')).toBe(false);
    expect(paymentMatches(p, 'nimal')).toBe(false);
    expect(paymentMatches(p, '')).toBe(true);
  });

  it('no longer offers online payment (POST /payments was removed)', async () => {
    const actual = await vi.importActual('../../services/payments');
    expect(actual.paymentsApi.pay).toBeUndefined();
    expect(actual.SERVICE_FEE).toBeUndefined();
    expect(typeof actual.paymentsApi.refund).toBe('function');
  });
});
