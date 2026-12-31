import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { App } from 'antd';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/authContext';

/**
 * Booking is for patients only, as in the original app:
 * - signed out  -> /login, coming back to `returnTo` afterwards
 * - doctor      -> "Please use a patient account to book appointments."
 * - admin       -> "Admins cannot book appointments."
 * Returns `ensurePatient(returnTo)`, which is true when the visitor may book.
 */
export function useBookingGuard() {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const { t } = useTranslation();
  const { isAuthenticated, role } = useAuth();

  return useCallback(
    (returnTo) => {
      if (!isAuthenticated) {
        navigate('/login', { state: { from: returnTo } });
        return false;
      }
      if (role === 'doctor') {
        message.warning(t('public.booking.doctorAccount'));
        return false;
      }
      if (role === 'admin') {
        message.warning(t('public.booking.adminAccount'));
        return false;
      }
      return true;
    },
    [isAuthenticated, role, navigate, message, t]
  );
}
