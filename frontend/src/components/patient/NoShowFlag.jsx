import { Alert, Tag } from 'antd';
import { WarningFilled } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import StatusTag from '../common/StatusTag';
import { isNoShow } from './appointmentRules';

// The red "No-Show" flag: solid red with a warning icon so it stands out from the other status tags.
export function NoShowTag({ style }) {
  const { t } = useTranslation();
  return (
    <Tag
      color="red"
      variant="solid"
      icon={<WarningFilled />}
      data-testid="no-show-flag"
      style={{ fontWeight: 600, ...style }}
    >
      {t('patient.noShow.tag')}
    </Tag>
  );
}

// Status tag for an appointment, replaced by the red No-Show flag for missed visits.
export function AppointmentStatusTag({ appointment, status, style }) {
  if (isNoShow(appointment ?? { status })) return <NoShowTag style={style} />;
  return <StatusTag status={status ?? appointment?.status} style={style} />;
}

// "No-Show: you did not attend this appointment." shown with the appointment.
export function NoShowNotice({ className, style }) {
  const { t } = useTranslation();
  return (
    <Alert
      className={className}
      style={style}
      type="error"
      showIcon
      icon={<WarningFilled />}
      title={t('patient.noShow.title')}
      description={t('patient.noShow.explanation')}
      data-testid="no-show-notice"
    />
  );
}
