import { useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Flex, Result, Typography, theme } from 'antd';
import {
  CalendarOutlined, CheckOutlined, DashboardOutlined, FileSearchOutlined, MedicineBoxOutlined, SearchOutlined, ShopOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import StatusTag from '../../components/common/StatusTag';
import BookingSteps from '../../components/patient/BookingSteps';
import { useClinicText } from '../../components/public/clinicText';
import { isIsoDay } from '../../components/patient/appointmentRules';
import { usePatientFormat } from '../../components/patient/usePatientFormat';
import { formatCurrency, formatTime } from '../../utils/format';
import '../../components/patient/patient.css';
import { useSpecialtyLabel } from '../../hooks/useSpecialties';

// Shown after POST /appointments. location.state carries the original fields
// { reason, date, time, provider } plus { specialisation, clinic, appointmentId, doctorId, status, consultationFee }.
// Payment is made at the clinic (cash or card) at the visit; nothing is paid online.
// `date` may be 'YYYY-MM-DD' (formatted here in the UI language) or an already formatted string.
export default function AppointmentConfirmationPage() {
  const { t } = useTranslation();
  const specialtyName = useSpecialtyLabel();
  const clinicText = useClinicText();
  const navigate = useNavigate();
  const { state } = useLocation();
  const { token } = theme.useToken();
  const f = usePatientFormat();

  const actions = (
    <Flex vertical gap={10} style={{ width: '100%' }}>
      <Button type="primary" size="large" block icon={<CalendarOutlined />} onClick={() => navigate('/my-appointments')}>
        {t('patient.confirmation.viewAppointments')}
      </Button>
      <Button size="large" block icon={<DashboardOutlined />} onClick={() => navigate('/patient/dashboard')}>
        {t('patient.confirmation.backToDashboard')}
      </Button>
      <Button type="link" block icon={<SearchOutlined />} onClick={() => navigate('/doctors')}>
        {t('patient.confirmation.browseMore')}
      </Button>
    </Flex>
  );

  if (!state) {
    return (
      <Card className="surface-card confirm-shell">
        <Result
          icon={<FileSearchOutlined style={{ color: 'var(--app-primary)' }} />}
          title={t('patient.confirmation.noData')}
          subTitle={t('patient.confirmation.noDataHint')}
          extra={<div style={{ maxWidth: 360, margin: '0 auto' }}>{actions}</div>}
        />
      </Card>
    );
  }

  const { reason, date, time, provider, specialisation, clinic, status, consultationFee } = state;
  const fee = Number(consultationFee) || 0;
  const shownDate = isIsoDay(date) ? f.day(date, 'dddd, D MMMM YYYY') : date || '—';

  const rows = [
    { key: 'reason', label: t('patient.confirmation.reason'), value: reason || '—' },
    { key: 'date', label: t('patient.confirmation.date'), value: shownDate },
    { key: 'time', label: t('patient.confirmation.time'), value: <span dir="ltr">{time ? formatTime(time) : '—'}</span> },
    {
      key: 'provider',
      label: t('patient.confirmation.provider'),
      value: (
        <Flex vertical align="flex-end">
          <span>{provider || '—'}</span>
          {specialisation && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{specialtyName(specialisation)}</Typography.Text>}
        </Flex>
      ),
    },
    ...(clinic?.name
      ? [{
          key: 'clinic',
          label: t('patient.confirmation.clinic'),
          value: (
            <span>
              <MedicineBoxOutlined style={{ color: 'var(--app-primary)', marginInlineEnd: 6 }} />
              {clinicText(clinic)}
            </span>
          ),
        }]
      : []),
    ...(status ? [{ key: 'status', label: t('patient.confirmation.status'), value: <StatusTag status={status} /> }] : []),
    {
      key: 'payment',
      label: t('patient.confirmation.payment'),
      value: (
        <span>
          <ShopOutlined style={{ color: 'var(--app-secondary)', marginInlineEnd: 6 }} />
          {t('patient.booking.payAtClinic')}
        </span>
      ),
    },
    ...(fee > 0
      ? [{
          key: 'fee',
          label: t('patient.confirmation.dueAtVisit'),
          value: <span className="text-ltr">{formatCurrency(fee)}</span>,
        }]
      : []),
  ];

  return (
    <div className="confirm-shell">
      <BookingSteps current={2} done />
      <Card className="surface-card">
        <Flex vertical align="center" gap={8} style={{ textAlign: 'center', marginBottom: 20 }}>
          <span
            className="success-badge"
            style={{ color: token.colorSuccess, background: `color-mix(in srgb, ${token.colorSuccess} 14%, transparent)` }}
          >
            <CheckOutlined />
          </span>
          <Typography.Title level={3} style={{ margin: '8px 0 0' }}>{t('patient.confirmation.title')}</Typography.Title>
          <Typography.Paragraph type="secondary" style={{ maxWidth: 440, margin: 0 }}>
            {t('patient.confirmation.message')}
          </Typography.Paragraph>
        </Flex>

        <div className="info-box" style={{ paddingBlock: 4, marginBottom: 20 }}>
          {rows.map((row) => (
            <div key={row.key} className="booking-summary__row">
              <Typography.Text type="secondary">{row.label}</Typography.Text>
              <Typography.Text strong style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{row.value}</Typography.Text>
            </div>
          ))}
        </div>

        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 20 }}
          title={t('patient.confirmation.nextTitle')}
          description={t('patient.confirmation.nextText')}
        />

        {actions}
      </Card>
    </div>
  );
}
