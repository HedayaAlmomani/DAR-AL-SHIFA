import { useMutation } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { DASHBOARD_PATH, useAuth } from '../../contexts/authContext';
import { LOGIN_USER_FIELD, authApi } from '../../services/auth';
import { safeRedirect } from './authUtils';

// Signs in as patient, doctor or admin, stores the session and goes back to the page
// that asked for a login (location.state.from) or to the role's dashboard.
export function useSignIn() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  return useMutation({
    mutationFn: async ({ role, email, password }) => ({ role, data: await authApi.login(role, { email, password }) }),
    onSuccess: ({ role, data }) => {
      login({ token: data.token, role, user: data[LOGIN_USER_FIELD[role]] ?? {} });
      navigate(safeRedirect(location.state?.from) || DASHBOARD_PATH[role], { replace: true });
    },
  });
}
