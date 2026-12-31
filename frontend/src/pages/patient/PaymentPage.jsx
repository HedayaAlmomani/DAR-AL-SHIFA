import { useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Card, Divider, Flex, Result, Skeleton, Typography } from 'antd';
import {
  CalendarOutlined, ClockCircleOutlined, CreditCardOutlined, FileTextOutlined, ReloadOutlined, ShopOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import DoctorAvatar from '../../components/common/DoctorAvatar';
import FeeBreakdown, { DetailRow } from '../../components/billing/FeeBreakdown';
import PaymentMethod from '../../components/billing/PaymentMethod';
import { useBillingAppointments, useMyPayments } from '../../components/billing/usePayments';
import { isRefunded, normalizeAppointment, personFromDoctorName } from '../../components/billing/billingUtils';
import { AppointmentStatusTag, NoShowNotice } from '../../components/patient/NoShowFlag';
import { formatAppointmentDate, formatTime } from '../../utils/format';
import '../../components/billing/billing.css';

// Visits that are still to be paid at the clinic.
const OPEN = ['PENDING', 'CONFIRMED'];

function AppointmentSummary({ appointment, payment }) {
  const { t } = useTranslation();
  const status = appointment.status;
  const paid = (!!payment && !isRefunded(payment)) || status === 'PAID';

  let outcome;
  if (appointment.noShow) {
    outcome = <NoShowNotice />;
  } else if (paid) {
    outcome = (
      <div className="billing-detail-panel">
        {payment && <DetailRow label={t('billing.shared.paymentMethod')}><PaymentMethod payment={payment} /></DetailRow>}
        <DetailRow label={t('billing.shared.status')}>{t('billing.clinic.alreadyPaid')}</DetailRow>
      </div>
    );
  } else if (OPEN.includes(status)) {
    outcome = (
      <Flex vertical gap={10}>
        <FeeBreakdown consultationFee={appointment.consultationFee} totalLabel={t('billing.clinic.dueAtVisit')} />
        {status === 'PENDING' && (
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>{t('billing.clinic.pendingNote')}</Typography.Text>
        )}
      </Flex>
    );
  } else {
    outcome = <Alert type="info" showIcon title={t('billing.clinic.nothingDue')} />;
  }

  return (
    <Flex vertical gap={16} style={{ textAlign: 'start' }} data-testid="payment-appointment-summary">
      <Flex align="center" justify="space-between" gap={12} wrap>
        <Flex align="center" gap={14} style={{ minWidth: 0 }}>
          <DoctorAvatar person={personFromDoctorName(appointment.doctorName)} src={appointment.profilePhoto} size={48} />
          <div style={{ minWidth: 0 }}>
            <Typography.Text strong style={{ fontSize: 15, display: 'block' }}>
              {t('billing.clinic.appointmentWith', { name: appointment.doctorName })}
            </Typography.Text>
            {appointment.specialisation && <Typography.Text type="secondary">{appointment.specialisation}</Typography.Text>}
          </div>
        </Flex>
        <AppointmentStatusTag appointment={appointment} style={{ marginInlineEnd: 0 }} />
      </Flex>
      <Flex gap="8px 24px" wrap>
        <Flex align="center" gap={8}>
          <CalendarOutlined style={{ color: 'var(--app-primary)' }} />
          <Typography.Text>{formatAppointmentDate(appointment.date)}</Typography.Text>
        </Flex>
        <Flex align="center" gap={8}>
          <ClockCircleOutlined style={{ color: 'var(--app-primary)' }} />
          <Typography.Text className="text-ltr">{formatTime(appointment.time)}</Typography.Text>
        </Flex>
      </Flex>
      {outcome}
    </Flex>
  );
}

/**
 * The old online checkout lived at /patient/payment/:appointmentId. Patients now pay at the clinic
 * (cash or card), so this page only explains that, with the appointment and the amount due at the visit.
 * It keeps old links and notifications working.
 */
export default function PaymentPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { appointmentId } = useParams();

  const id = Number(appointmentId);
  const validId = Number.isInteger(id) && id > 0;

  // Older pages passed the appointment in navigation state; a refresh or a link from a notification has none,
  // so the patient's appointments are loaded too and win once they arrive.
  const stateAppointment = location.state?.appointment;
  const fromState = useMemo(() => {
    if (!validId || !stateAppointment || (stateAppointment.id != null && Number(stateAppointment.id) !== id)) return null;
    return { ...normalizeAppointment(stateAppointment), id };
  }, [stateAppointment, id, validId]);

  const appointmentsQuery = useBillingAppointments({ enabled: validId });
  const fromServer = useMemo(
    () => normalizeAppointment(appointmentsQuery.data?.find((a) => Number(a.id) === id)),
    [appointmentsQuery.data, id]
  );
  const appointment = appointmentsQuery.isSuccess ? fromServer : fromState;

  // The invoice of a visit that has been paid (at the clinic or, for older visits, online).
  const hasPayment = !!appointment?.payment || appointment?.status === 'PAID';
  const paymentsQuery = useMyPayments({ enabled: validId && hasPayment });
  const payment = paymentsQuery.data?.find((p) => Number(p.appointmentId) === id) ?? appointment?.payment ?? null;

  let summary = null;
  if (validId) {
    if (appointment) {
      summary = <AppointmentSummary appointment={appointment} payment={payment} />;
    } else if (appointmentsQuery.isPending) {
      summary = <Skeleton avatar active paragraph={{ rows: 3 }} />;
    } else if (appointmentsQuery.isError) {
      summary = (
        <Alert
          type="warning"
          showIcon
          title={t('billing.clinic.loadFailed')}
          action={
            <Button size="small" icon={<ReloadOutlined />} onClick={() => appointmentsQuery.refetch()}>
              {t('common.actions.retry')}
            </Button>
          }
        />
      );
    } else {
      summary = <Alert type="warning" showIcon title={t('billing.clinic.notFound')} />;
    }
  }

  return (
    <>
      <PageHeader title={t('billing.clinic.pageTitle')} subtitle={t('billing.clinic.pageSubtitle')} icon={<CreditCardOutlined />} />

      <Card className="surface-card" style={{ maxWidth: 720, margin: '0 auto' }}>
        <Result
          icon={<ShopOutlined style={{ color: 'var(--app-secondary)' }} />}
          title={t('billing.clinic.resultTitle')}
          subTitle={t('billing.clinic.resultBody')}
          style={{ paddingBottom: summary ? 8 : undefined }}
          extra={
            !summary && (
              <Flex gap={12} justify="center" wrap>
                <Button type="primary" size="large" icon={<CalendarOutlined />} onClick={() => navigate('/my-appointments')}>
                  {t('billing.shared.myAppointments')}
                </Button>
                <Button size="large" onClick={() => navigate('/patient/billing')}>{t('billing.shared.backToBilling')}</Button>
              </Flex>
            )
          }
        />

        {summary && (
          <>
            <Divider style={{ marginTop: 0 }} />
            {summary}
            <Flex gap={12} justify="center" wrap style={{ marginTop: 24 }}>
              <Button type="primary" size="large" icon={<CalendarOutlined />} onClick={() => navigate('/my-appointments')}>
                {t('billing.shared.myAppointments')}
              </Button>
              {payment?.id && (
                <Button size="large" icon={<FileTextOutlined />} onClick={() => navigate(`/patient/billing/invoice/${payment.id}`)}>
                  {t('billing.shared.viewInvoice')}
                </Button>
              )}
              <Button size="large" onClick={() => navigate('/patient/billing')}>{t('billing.shared.backToBilling')}</Button>
            </Flex>
          </>
        )}
      </Card>
    </>
  );
}
