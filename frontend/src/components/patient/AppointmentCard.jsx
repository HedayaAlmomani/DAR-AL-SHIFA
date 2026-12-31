import { Link } from 'react-router-dom';
import { Alert, Button, Card, Flex, Tag, Tooltip, Typography, theme } from 'antd';
import { CalendarOutlined, ClockCircleOutlined, CloseOutlined, ShopOutlined, SwapOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import DoctorAvatar from '../common/DoctorAvatar';
import StatusTag from '../common/StatusTag';
import { PayAtClinicTag } from '../billing/PayAtClinic';
import PaymentMethod from '../billing/PaymentMethod';
import { formatCurrency, formatTime } from '../../utils/format';
import {
  appointmentDay, canCancel, isNoShow, isUpcoming, paymentStatus, personFromName, rescheduleAccess, statusKey, tomorrowStr,
} from './appointmentRules';
import DateTile from './DateTile';
import { NoShowNotice, NoShowTag } from './NoShowFlag';
import { usePatientFormat } from './usePatientFormat';
import './patient.css';

// One appointment in "My appointments": date tile, doctor, time, status + payment badges and actions.
// Visits are paid at the clinic, so there is no pay action; a missed visit carries the red No-Show flag.
export default function AppointmentCard({ appointment, today, onReschedule, onCancel }) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const f = usePatientFormat();

  const status = statusKey(appointment.status);
  const day = appointmentDay(appointment.date);
  const upcoming = isUpcoming(appointment, today);
  const reschedule = rescheduleAccess(appointment, today);
  const cancellable = canCancel(appointment, today);
  const payState = paymentStatus(appointment, appointment.payment);
  const noShow = isNoShow(appointment);
  // A paid visit is still a confirmed visit; the payment badge says it is paid (as before).
  const shownStatus = status === 'PAID' ? 'CONFIRMED' : status;
  const fee = Number(appointment.consultationFee) || 0;

  return (
    <Card
      className={`surface-card appt-card${noShow ? ' appt-card--no-show' : ''}`}
      data-testid={`appointment-${appointment.id}`}
      style={noShow ? { borderInlineStart: `4px solid ${token.colorError}` } : undefined}
    >
      <div className="appt-card__grid">
        <DateTile date={appointment.date} tone={upcoming ? 'primary' : 'muted'} />

        <div className="appt-card__info">
          <Flex align="center" gap={12} style={{ minWidth: 0 }}>
            <DoctorAvatar person={personFromName(appointment.doctorName)} src={appointment.profilePhoto} size={40} />
            <Flex vertical style={{ minWidth: 0 }}>
              {appointment.doctorId ? (
                <Link to={`/doctors/${appointment.doctorId}`} className="appt-card__doctor truncate">
                  {appointment.doctorName}
                </Link>
              ) : (
                <Typography.Text strong className="truncate">{appointment.doctorName}</Typography.Text>
              )}
              <Typography.Text type="secondary" className="truncate" style={{ fontSize: 13 }}>
                {appointment.specialisation}
              </Typography.Text>
            </Flex>
          </Flex>

          <Flex wrap align="center" gap="4px 14px" style={{ fontSize: 13 }}>
            <span className="icon-text"><CalendarOutlined />{f.day(appointment.date, 'dddd, D MMM YYYY')}</span>
            <span className="icon-text"><ClockCircleOutlined /><span dir="ltr">{formatTime(appointment.time)}</span></span>
            {day === today && <Tag color="blue" variant="filled">{t('patient.common.today')}</Tag>}
            {day === tomorrowStr() && <Tag color="purple" variant="filled">{t('patient.common.tomorrow')}</Tag>}
          </Flex>

          {appointment.reason && (
            <Typography.Paragraph type="secondary" ellipsis={{ rows: 2 }} className="appt-card__reason" style={{ fontSize: 13 }}>
              {t('patient.appointments.reasonLine', { reason: appointment.reason })}
            </Typography.Paragraph>
          )}
        </div>

        <div className="appt-card__side">
          <Flex gap={6} wrap justify="flex-end" className="appt-card__tags">
            {noShow ? <NoShowTag /> : <StatusTag status={shownStatus} />}
            {payState === 'PAY_AT_CLINIC' ? <PayAtClinicTag /> : payState && <StatusTag status={payState} />}
          </Flex>

          {(reschedule !== 'none' || cancellable) && (
            <Flex gap={8} wrap className="appt-card__actions">
              {reschedule === 'allowed' && (
                <Button icon={<SwapOutlined />} onClick={() => onReschedule(appointment)}>
                  {t('patient.appointments.reschedule')}
                </Button>
              )}
              {reschedule === 'sameDay' && (
                <Tooltip title={t('patient.appointments.sameDayReschedule')}>
                  <Button icon={<SwapOutlined />} disabled>{t('patient.appointments.reschedule')}</Button>
                </Tooltip>
              )}
              {cancellable && (
                <Button danger icon={<CloseOutlined />} onClick={() => onCancel(appointment)}>
                  {t('patient.appointments.cancel')}
                </Button>
              )}
            </Flex>
          )}

          {payState === 'PAY_AT_CLINIC' && (
            <Typography.Text type="secondary" className="appt-card__hint" data-testid="pay-at-clinic-hint">
              <ShopOutlined />{' '}
              {fee > 0
                ? t('patient.appointments.payAtClinicFee', { amount: formatCurrency(fee) })
                : t('patient.appointments.payAtClinic')}
            </Typography.Text>
          )}

          {payState === 'PAID' && appointment.payment && (
            <Typography.Text type="secondary" className="appt-card__hint">
              {t('patient.appointments.paymentLine')} <PaymentMethod payment={appointment.payment} />
            </Typography.Text>
          )}

          {status === 'PAID' && upcoming && (
            <Typography.Text type="secondary" className="appt-card__hint">
              {t('patient.appointments.paidCancelHint')}{' '}
              <Link to="/patient/billing">{t('patient.appointments.goToBilling')}</Link>
            </Typography.Text>
          )}
        </div>
      </div>

      {noShow && <NoShowNotice className="appt-card__note" />}

      {appointment.rejectionReason && (
        <Alert
          className="appt-card__note"
          type="error"
          showIcon
          title={t('patient.appointments.noteFromDoctor')}
          description={appointment.rejectionReason}
        />
      )}
    </Card>
  );
}
