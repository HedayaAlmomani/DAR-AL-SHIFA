import { getErrorMessage } from '../../services/api';

// Same rule as the backend validators: at least 8 characters and one digit.
export const PASSWORD_PATTERN = /^(?=.*\d).{8,}$/;
export const PASSWORD_MIN = 8;

// Pages that make no sense to return to after signing in.
const AUTH_PATHS = ['/login', '/register', '/doctor/register', '/admin/login', '/forgot-password'];

// Only same-app paths ("/patient/billing"), never "//evil.com" or "/\evil.com".
export function safeRedirect(from) {
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return null;
  const pathname = from.split(/[?#]/)[0];
  if (AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;
  return from;
}

// "Remember me" keeps the email so the login form is pre-filled next time.
const REMEMBER_KEY = 'rememberedEmail';

export function getRememberedEmail() {
  try {
    return localStorage.getItem(REMEMBER_KEY) || '';
  } catch {
    return '';
  }
}

export function setRememberedEmail(email, remember) {
  try {
    if (remember && email) localStorage.setItem(REMEMBER_KEY, email);
    else localStorage.removeItem(REMEMBER_KEY);
  } catch {
    // Storage unavailable (private mode): nothing to remember.
  }
}

// Message for a failed sign-in: 401 is always "invalid credentials" (translated),
// 403 carries the server's reason (pending approval, suspended, rejected).
export function signInErrorMessage(error, t) {
  const status = error?.response?.status;
  if (status === 401) return t('auth.login.invalidCredentials');
  if (status === 403) return error.response.data?.message || t('auth.login.forbidden');
  return getErrorMessage(error, t('auth.login.failed'));
}

// Puts backend validation errors ({ field | path, message | msg }) on the matching form fields.
// names: the form field names that may receive a server error.
export function applyServerFieldErrors(form, error, names) {
  const list = error?.response?.data?.errors;
  if (!Array.isArray(list) || !list.length) return;
  const byField = new Map();
  for (const e of list) {
    const name = e.field ?? e.path;
    if (names.includes(name) && !byField.has(name)) byField.set(name, e.message ?? e.msg);
  }
  if (byField.size) form.setFields([...byField].map(([name, msg]) => ({ name, errors: [msg] })));
}

// Advisory strength score for the meter: 0 weak, 1 medium, 2 strong.
export function passwordStrength(value = '') {
  if (!value) return -1;
  let points = 0;
  if (value.length >= 8) points += 1;
  if (value.length >= 12) points += 1;
  if (/\d/.test(value)) points += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) points += 1;
  if (/[^A-Za-z0-9]/.test(value)) points += 1;
  if (value.length < 8 || points <= 2) return 0;
  if (points <= 3) return 1;
  return 2;
}
