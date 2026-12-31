import { useMemo } from 'react';
import { Grid } from 'antd';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { useAuth } from '../../contexts/authContext';
import { REPEAT_NO_SHOW_THRESHOLD } from '../../services/admin';
import { formatAppointmentDate, formatTime } from '../../utils/format';

dayjs.extend(relativeTime);

// "3 hours ago" in the active language (dayjs follows the app locale).
export const fromNow = (value) => (value && dayjs(value).isValid() ? dayjs(value).fromNow() : '');

// Reads the claims of a JWT without verifying it (only used to decide what the UI
// offers; the server still enforces every permission).
export function decodeTokenClaims(token) {
  try {
    const part = String(token).split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = decodeURIComponent(
      atob(padded)
        .split('')
        .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join('')
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

// What the signed-in admin may do. POST /admin/login returns `admin.isSuperAdmin`
// and `admin.clinicId` (also present in the token). When neither is available,
// `known` is false and the UI shows every action and relies on the server's 403.
export function useAdminAccess() {
  const { user, token } = useAuth();
  return useMemo(() => {
    if (typeof user?.isSuperAdmin === 'boolean') {
      return { known: true, isSuperAdmin: user.isSuperAdmin, clinicId: user.clinicId ?? null };
    }
    const claims = token ? decodeTokenClaims(token) : null;
    if (claims && typeof claims.isSuperAdmin === 'boolean') {
      return { known: true, isSuperAdmin: claims.isSuperAdmin, clinicId: claims.clinicId ?? null };
    }
    return { known: false, isSuperAdmin: false, clinicId: null };
  }, [user, token]);
}

// Phones get stacked cards instead of tables.
export function useIsMobile() {
  const screens = Grid.useBreakpoint();
  return !screens.md;
}

export const isForbidden = (error) => error?.response?.status === 403;

// Deleted doctors are anonymized in place by the backend (status SUSPENDED and an
// "@doctors.invalid" e-mail), so reactivating them would revive an empty account.
export const isDeletedDoctor = (doctor) => /@doctors\.invalid$/i.test(doctor?.email || '');
export const isDeletedPatient = (patient) => String(patient?.status).toUpperCase() === 'DELETED';

// Case-insensitive match of a search term against any of the given fields.
export function matchesSearch(term, ...fields) {
  const q = term.trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) => String(f ?? '').toLowerCase().includes(q));
}

// Every action code the backend writes to the audit trail.
export const KNOWN_AUDIT_ACTIONS = [
  'DOCTOR_APPROVED',
  'DOCTOR_REJECTED',
  'DOCTOR_PROFILE_APPROVED',
  'DOCTOR_PROFILE_REJECTED',
  'DOCTOR_SUSPENDED',
  'DOCTOR_ACTIVATED',
  'DOCTOR_DELETED',
  'PATIENT_SUSPENDED',
  'PATIENT_ACTIVATED',
  'PATIENT_DELETED',
  'PATIENT_SELF_DELETED',
  'PAYMENT_REFUNDED',
  'SPECIALTY_CREATED',
  'SPECIALTY_UPDATED',
  'SPECIALTY_DELETED',
  'CLINIC_REGISTERED',
  'CLINIC_APPROVED',
  'CLINIC_SUSPENDED',
  'CLINIC_REACTIVATED',
  'PLAN_CREATED',
  'PLAN_UPDATED',
  'PLAN_DELETED',
  'SUBSCRIPTION_REQUESTED',
  'SUBSCRIPTION_PLAN_CHANGED',
  'SUBSCRIPTION_ACTIVATED',
  'SUBSCRIPTION_RENEWED',
  'SUBSCRIPTION_UPDATED',
];

// Colour of an audit action tag, from the verb at the end of the code.
export function auditActionColor(action) {
  const code = String(action || '').toUpperCase();
  if (/(APPROVED|ACTIVATED|CREATED|CONFIRMED|COMPLETED|PAID|SUCCESS)$/.test(code)) return 'green';
  if (/(DELETED|REJECTED|CANCELLED|FAILED)$/.test(code)) return 'red';
  if (/SUSPENDED$/.test(code)) return 'orange';
  if (/REFUNDED$/.test(code)) return 'purple';
  if (/(LOGIN|LOGOUT|PASSWORD)/.test(code)) return 'blue';
  return 'default';
}

export const ACTOR_COLORS = { ADMIN: 'geekblue', DOCTOR: 'cyan', PATIENT: 'magenta', SYSTEM: 'default' };

// "DOCTOR_PROFILE_APPROVED" -> "Doctor profile approved" (fallback for unknown codes).
export function humanizeCode(code) {
  const text = String(code || '').toLowerCase().replace(/_/g, ' ').trim();
  return text ? text[0].toUpperCase() + text.slice(1) : '';
}

// "Jane Doe" -> { firstName: 'Jane', lastName: 'Doe' } so patients get initials too.
export function splitName(name = '') {
  const [firstName = '', ...rest] = String(name || '').trim().split(/\s+/);
  return { firstName, lastName: rest.join(' ') };
}

// Account actions a doctor allows, by status (same rules as the original page).
export function doctorAccountActions(doctor) {
  if (!doctor || isDeletedDoctor(doctor)) return [];
  switch (String(doctor.status).toUpperCase()) {
    case 'PENDING':
      return ['approve', 'reject'];
    case 'APPROVED':
      return ['suspend', 'delete'];
    case 'SUSPENDED':
      return ['activate', 'delete'];
    case 'REJECTED':
      return ['delete'];
    default:
      return [];
  }
}

// Patient actions: suspend/reactivate toggle and delete; none for deleted accounts.
export function patientActions(patient) {
  if (!patient || isDeletedPatient(patient)) return [];
  return [String(patient.status).toUpperCase() === 'ACTIVE' ? 'suspend' : 'activate', 'delete'];
}

// ---- No-shows (appointments a doctor marked MISSED) ----

// No-show dates are appointment days (stored at UTC midnight): format the calendar day.
export const noShowDate = (value) => formatAppointmentDate(value, 'DD MMM YYYY');

export const noShowCountOf = (patient) => Number(patient?.noShowCount) || 0;

// The backend sends `repeatNoShow`; fall back to the threshold when it is missing.
export const isRepeatNoShow = (patient, threshold = REPEAT_NO_SHOW_THRESHOLD) =>
  typeof patient?.repeatNoShow === 'boolean' ? patient.repeatNoShow : noShowCountOf(patient) >= threshold;

// Most no-shows first, then the most recent one.
export const byNoShowsDesc = (a, b) =>
  noShowCountOf(b) - noShowCountOf(a) || String(b.lastNoShowAt || '').localeCompare(String(a.lastNoShowAt || ''));

// Patient filter of the no-show column: everyone, at least one no-show, repeat no-shows.
export const NO_SHOW_FILTERS = {
  all: () => true,
  has: (patient) => noShowCountOf(patient) > 0,
  repeat: (patient) => isRepeatNoShow(patient),
};

// Sortable "YYYY-MM-DD HH:mm" of an appointment day and its "09:00 AM" slot.
export function appointmentSortKey(date, time) {
  const day = date ? String(typeof date === 'string' ? date : dayjs(date).toISOString()).slice(0, 10) : '';
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(formatTime(time));
  if (!match) return day;
  const hours = (Number(match[1]) % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0);
  return `${day} ${String(hours).padStart(2, '0')}:${match[2]}`;
}

// Backend doctor names come as "Dr. First Last"; use the translated prefix instead.
export const stripDoctorPrefix = (name) => String(name || '').replace(/^dr\.?\s+/i, '').trim();

// Filter tabs of the original page and the account status each one shows.
export const ACCOUNT_FILTERS = [
  { key: 'all', status: null },
  { key: 'pending', status: 'PENDING' },
  { key: 'active', status: 'APPROVED' },
  { key: 'suspended', status: 'SUSPENDED' },
  { key: 'rejected', status: 'REJECTED' },
];

