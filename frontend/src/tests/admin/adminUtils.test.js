import { describe, expect, it } from 'vitest';
import en from '../../i18n/locales/en/admin.json';
import ar from '../../i18n/locales/ar/admin.json';
import {
  ACCOUNT_FILTERS,
  auditActionColor,
  decodeTokenClaims,
  doctorAccountActions,
  humanizeCode,
  isDeletedDoctor,
  KNOWN_AUDIT_ACTIONS,
  matchesSearch,
  patientActions,
} from '../../components/admin/adminUtils';
import { DOCTOR_ACTIONS, PATIENT_ACTIONS } from '../../components/admin/useAdminActions';
import { ACTOR_TYPES, PROFILE_STATUSES } from '../../services/admin';

const lookup = (obj, key) => key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);

describe('admin helpers', () => {
  it('reads isSuperAdmin and clinicId from a real-looking JWT', () => {
    const payload = btoa(JSON.stringify({ id: 3, role: 'admin', clinicId: 1, isSuperAdmin: false }))
      .replace(/=+$/, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    expect(decodeTokenClaims(`header.${payload}.signature`)).toMatchObject({ clinicId: 1, isSuperAdmin: false });
    expect(decodeTokenClaims('test-token')).toBeNull();
  });

  it('offers the original actions for each doctor status', () => {
    expect(doctorAccountActions({ status: 'PENDING', email: 'a@b.c' })).toEqual(['approve', 'reject']);
    expect(doctorAccountActions({ status: 'APPROVED', email: 'a@b.c' })).toEqual(['suspend', 'delete']);
    expect(doctorAccountActions({ status: 'SUSPENDED', email: 'a@b.c' })).toEqual(['activate', 'delete']);
    expect(doctorAccountActions({ status: 'REJECTED', email: 'a@b.c' })).toEqual(['delete']);
    expect(isDeletedDoctor({ email: 'deleted+doctor5@doctors.invalid' })).toBe(true);
    expect(doctorAccountActions({ status: 'SUSPENDED', email: 'deleted+doctor5@doctors.invalid' })).toEqual([]);
    expect(patientActions({ status: 'ACTIVE' })).toEqual(['suspend', 'delete']);
    expect(patientActions({ status: 'SUSPENDED' })).toEqual(['activate', 'delete']);
    expect(patientActions({ status: 'DELETED' })).toEqual([]);
  });

  it('colours audit actions by verb and humanizes unknown codes', () => {
    expect(auditActionColor('DOCTOR_APPROVED')).toBe('green');
    expect(auditActionColor('PATIENT_DELETED')).toBe('red');
    expect(auditActionColor('DOCTOR_SUSPENDED')).toBe('orange');
    expect(auditActionColor('PAYMENT_REFUNDED')).toBe('purple');
    expect(humanizeCode('DOCTOR_PROFILE_APPROVED')).toBe('Doctor profile approved');
    expect(matchesSearch('jo', 'John Doe', 'x@y.z')).toBe(true);
    expect(matchesSearch('zz', 'John Doe', null)).toBe(false);
  });

  // Keys built at runtime (t(`admin.doctors.actions.${type}`) ...) are invisible to
  // scripts/check-i18n.mjs, so they are verified here for both languages.
  it('has every dynamic translation key in English and Arabic', () => {
    const keys = [
      ...Object.keys(DOCTOR_ACTIONS).flatMap((type) => [
        `doctors.actions.${type}`,
        `doctors.confirm.${type}.title`,
        `doctors.confirm.${type}.content`,
        `doctors.success.${type}`,
      ]),
      ...Object.keys(PATIENT_ACTIONS).flatMap((type) => [
        `patients.actions.${type}`,
        `patients.confirm.${type}.title`,
        `patients.confirm.${type}.content`,
        `patients.success.${type}`,
      ]),
      ...ACCOUNT_FILTERS.map((f) => `doctors.filters.${f.key}`),
      ...PROFILE_STATUSES.flatMap((s) => [`doctors.profileTabs.${s}`, `doctors.emptyProfiles.${s}`]),
      ...ACTOR_TYPES.map((a) => `audit.actors.${a}`),
      ...KNOWN_AUDIT_ACTIONS.map((a) => `audit.actions.${a}`),
      ...['Doctor', 'Patient', 'Payment'].map((type) => `audit.targets.${type}`),
    ];
    const missing = keys.flatMap((key) => [
      ...(typeof lookup(en, key) === 'string' ? [] : [`en:${key}`]),
      ...(typeof lookup(ar, key) === 'string' ? [] : [`ar:${key}`]),
    ]);
    expect(missing).toEqual([]);
  });
});
