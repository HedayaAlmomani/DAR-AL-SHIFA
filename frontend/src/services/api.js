import axios from 'axios';
import i18n from '../i18n/config';
import { clearStoredSession, getStoredSession } from '../contexts/session';

// VITE_API_URL is the server origin; every route lives under /api.
export const API_ORIGIN = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export const apiClient = axios.create({
  baseURL: `${API_ORIGIN}/api`,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use((config) => {
  const { token } = getStoredSession();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const LOGIN_PATHS = ['/auth/login', '/auth/doctor/login', '/admin/login'];

// Fired when the API refuses a request because of the clinic's subscription (HTTP 402).
export const CLINIC_ACCESS_EVENT = 'clinic-access-changed';

// API error codes that have their own translated message.
const CODED_ERRORS = ['CLINIC_READ_ONLY', 'CLINIC_BLOCKED', 'SEAT_LIMIT', 'CLINIC_UNAVAILABLE'];

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // A wrong password is also a 401; leave it to the login form.
    const isLogin = LOGIN_PATHS.includes(error.config?.url);
    // The clinic's subscription stopped this request: let the access banner refresh.
    if (error.response?.status === 402 && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CLINIC_ACCESS_EVENT));
    }
    if (error.response?.status === 401 && !isLogin && getStoredSession().token) {
      const { role } = getStoredSession();
      clearStoredSession();
      window.location.assign(role === 'admin' ? '/admin/login' : '/login');
    }
    return Promise.reject(error);
  }
);

// Turns any axios error into the most useful message for the user.
export function getErrorMessage(error, fallback) {
  const data = error?.response?.data;
  if (CODED_ERRORS.includes(data?.code)) {
    return i18n.t(`common.apiErrors.${data.code}`, { limit: data.limit, used: data.used, defaultValue: data.message });
  }
  if (data?.errors?.length) return data.errors[0].msg || data.errors[0].message;
  if (data?.message) return data.message;
  if (error?.request && !error?.response) return i18n.t('common.errors.network');
  return fallback || i18n.t('common.errors.generic');
}

export default apiClient;
