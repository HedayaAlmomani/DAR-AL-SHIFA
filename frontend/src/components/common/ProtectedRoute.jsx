import { Navigate, useLocation } from 'react-router-dom';
import { DASHBOARD_PATH, useAuth } from '../../contexts/authContext';

// allowedRole: 'patient' | 'doctor' | 'admin' or an array of them.
export default function ProtectedRoute({ allowedRole, children }) {
  const { isAuthenticated, role } = useAuth();
  const location = useLocation();
  const allowed = Array.isArray(allowedRole) ? allowedRole : [allowedRole];

  if (!isAuthenticated) {
    const loginPath = allowed.length === 1 && allowed[0] === 'admin' ? '/admin/login' : '/login';
    return <Navigate to={loginPath} replace state={{ from: location.pathname + location.search }} />;
  }

  if (allowedRole && !allowed.includes(role)) {
    return <Navigate to={DASHBOARD_PATH[role] || '/'} replace />;
  }

  return children;
}
