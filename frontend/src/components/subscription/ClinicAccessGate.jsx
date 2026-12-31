import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button, Flex, Result } from 'antd';
import { useTranslation } from 'react-i18next';
import { CLINIC_ACCESS_EVENT } from '../../services/api';
import { formatDate } from '../../utils/format';
import { useClinicAccess } from './subscriptionUtils';
import './subscription.css';

// Warn ahead when a paid period is about to end (renewals are confirmed by hand).
const RENEWAL_NOTICE_DAYS = 14;

/**
 * Wraps the pages of the doctor and clinic-admin dashboards. Shows the clinic's
 * trial / renewal / read-only notices, and replaces the page with an explanation
 * when the clinic is blocked (the clinic admin can still open Subscription).
 */
export default function ClinicAccessGate({ role, children }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { applies, access, query } = useClinicAccess();
  const { refetch } = query;

  // A request refused with 402 means the access level changed: fetch it again.
  useEffect(() => {
    const onChange = () => refetch();
    window.addEventListener(CLINIC_ACCESS_EVENT, onChange);
    return () => window.removeEventListener(CLINIC_ACCESS_EVENT, onChange);
  }, [refetch]);

  if (!applies) return children;

  const isAdmin = role === 'admin';
  const onSubscriptionPage = pathname.startsWith('/admin/subscription');
  const who = isAdmin ? 'admin' : 'doctor';
  const vars = {
    date: formatDate(access.endsAt),
    graceDate: formatDate(access.graceEndsAt),
    lapseDate: formatDate(access.lapsesAt),
    count: access.daysLeft ?? 0,
  };
  const openSubscription =
    isAdmin && !onSubscriptionPage ? (
      <Button size="small" type="primary" onClick={() => navigate('/admin/subscription')}>
        {t('common.clinicAccess.openSubscription')}
      </Button>
    ) : null;

  if (access.access === 'BLOCKED' && !onSubscriptionPage) {
    return (
      <Result
        status="warning"
        title={t('common.clinicAccess.blockedTitle')}
        subTitle={t(`common.clinicAccess.${who}.${access.reason}`, vars)}
        extra={
          isAdmin ? (
            <Button type="primary" onClick={() => navigate('/admin/subscription')}>{t('common.clinicAccess.openSubscription')}</Button>
          ) : null
        }
      />
    );
  }

  const notices = [];
  if (access.access === 'BLOCKED') {
    notices.push({ key: 'blocked', type: 'error', title: t('common.clinicAccess.blockedTitle'), text: t(`common.clinicAccess.${who}.${access.reason}`, vars) });
  } else if (access.access === 'READ_ONLY') {
    notices.push({ key: 'readOnly', type: 'error', title: t('common.clinicAccess.readOnlyTitle'), text: t(`common.clinicAccess.${who}.${access.reason}`, vars), action: openSubscription });
  } else if (isAdmin && access.stage === 'GRACE') {
    notices.push({ key: 'grace', type: 'warning', title: t('common.clinicAccess.graceTitle'), text: t('common.clinicAccess.admin.GRACE', vars), action: openSubscription });
  } else if (isAdmin && access.stage === 'TRIAL') {
    notices.push({ key: 'trial', type: 'info', title: t('common.clinicAccess.trialTitle', vars), text: t('common.clinicAccess.admin.TRIAL', vars), action: openSubscription });
  } else if (isAdmin && access.stage === 'ACTIVE' && access.endsAt && access.daysLeft <= RENEWAL_NOTICE_DAYS) {
    notices.push({ key: 'renew', type: 'info', title: t('common.clinicAccess.renewTitle', vars), text: t('common.clinicAccess.admin.RENEW', vars), action: openSubscription });
  }
  if (isAdmin && access.clinicStatus === 'PENDING') {
    notices.push({ key: 'pending', type: 'info', title: t('common.clinicAccess.pendingTitle'), text: t('common.clinicAccess.admin.PENDING') });
  }

  return (
    <>
      {notices.length > 0 && (
        <Flex vertical gap={8} className="access-banner" role="region" aria-label={t('common.clinicAccess.region')}>
          {notices.map((n) => (
            <Alert key={n.key} type={n.type} showIcon title={n.title} description={n.text} action={n.action} />
          ))}
        </Flex>
      )}
      {children}
    </>
  );
}
