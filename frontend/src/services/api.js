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

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // A wrong password is also a 401; leave it to the login form.
    const isLogin = LOGIN_PATHS.includes(error.config?.url);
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
  if (data?.errors?.length) return data.errors[0].msg || data.errors[0].message;
  if (data?.message) return data.message;
  if (error?.request && !error?.response) return i18n.t('common.errors.network');
  return fallback || i18n.t('common.errors.generic');
}

export default apiClient;
