import { createContext, useContext } from 'react';

export const AuthContext = createContext(null);

export const DASHBOARD_PATH = {
  patient: '/patient/dashboard',
  doctor: '/doctor/dashboard',
  admin: '/admin/dashboard',
};

export const PROFILE_PATH = {
  patient: '/patient/profile',
  doctor: '/doctor/profile',
};

// { token, role, user, isAuthenticated, login({ token, role, user }), logout(), updateUser(changes) }
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
