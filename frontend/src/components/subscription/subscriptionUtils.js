import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/authContext';
import { subscriptionKeys, subscriptionsApi } from '../../services/subscriptions';

const amount = new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 3 });

// 25000 fils -> "25 JOD" / "25 د.أ". null -> null (price on request).
export function formatJod(fils, t) {
  if (fils == null) return null;
  return t('admin.subscription.jod', { amount: amount.format(fils / 1000) });
}

// A plan's price for a billing cycle, or null when it is on request.
export const planPrice = (plan, cycle) => (cycle === 'YEARLY' ? plan?.yearlyPriceFils : plan?.monthlyPriceFils) ?? null;

// The localised name / description stored on the plan.
export function usePlanText() {
  const { i18n } = useTranslation();
  const ar = (i18n.resolvedLanguage || i18n.language) === 'ar';
  return {
    name: (plan) => (plan ? (ar && plan.nameAr) || plan.name : ''),
    description: (plan) => (plan ? (ar && plan.descriptionAr) || plan.description || '' : ''),
    clinicName: (clinic) => (clinic ? (ar && clinic.nameAr) || clinic.name : ''),
  };
}

// "Up to 5 doctors" / "Custom doctor limit".
export function doctorLimitLabel(limit, t) {
  return limit == null ? t('admin.subscription.customLimit') : t('admin.subscription.upToDoctors', { count: limit });
}

// Colour and label key for an access stage (TRIAL, ACTIVE, GRACE, EXPIRED, LAPSED, NONE).
export const STAGE_COLORS = {
  TRIAL: 'blue',
  ACTIVE: 'green',
  GRACE: 'gold',
  EXPIRED: 'red',
  LAPSED: 'red',
  NONE: 'default',
};
export const CLINIC_STATUS_COLORS = { PENDING: 'gold', ACTIVE: 'green', SUSPENDED: 'red' };

// What the signed-in doctor's or clinic admin's clinic may do right now.
// Platform admins and patients get { applies: false }.
export function useClinicAccess() {
  const { role, user } = useAuth();
  const staff = role === 'doctor' || (role === 'admin' && user?.isSuperAdmin !== true);
  const query = useQuery({
    queryKey: subscriptionKeys.access(),
    queryFn: subscriptionsApi.clinicAccess,
    enabled: staff,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
  const info = query.data;
  const applies = staff && !!info && !info.platformAdmin && !!info.access;
  return { applies, info: applies ? info : null, access: applies ? info.access : null, query };
}
