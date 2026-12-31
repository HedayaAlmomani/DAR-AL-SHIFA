import { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AuthContext } from './authContext';
import { clearStoredSession, getStoredSession, setStoredSession } from './session';

export default function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState(getStoredSession);

  const login = useCallback(({ token, role, user }) => {
    setStoredSession({ token, role, user });
    setSession({ token, role, user: user ?? {} });
  }, []);

  const logout = useCallback(() => {
    clearStoredSession();
    setSession({ token: null, role: null, user: null });
    queryClient.clear();
  }, [queryClient]);

  // Merge changed profile fields into the stored user (e.g. after a profile edit).
  const updateUser = useCallback((changes) => {
    setSession((prev) => {
      const user = { ...(prev.user || {}), ...changes };
      localStorage.setItem('user', JSON.stringify(user));
      return { ...prev, user };
    });
  }, []);

  const value = useMemo(
    () => ({
      token: session.token,
      role: session.role,
      user: session.user || {},
      isAuthenticated: !!session.token && !!session.role,
      login,
      logout,
      updateUser,
    }),
    [session, login, logout, updateUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
