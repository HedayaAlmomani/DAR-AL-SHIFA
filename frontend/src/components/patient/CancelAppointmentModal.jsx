import { Alert, App, Button, Flex, Modal, Typography, theme } from 'antd';
import { ExclamationCircleOutlined } from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import DoctorAvatar from '../common/DoctorAvatar';
import { getErrorMessage } from '../../services/api';
import { patientApi } from '../../services/patient';
import { formatTime } from '../../utils/format';
import { personFromName } from './appointmentRules';
import { usePatientFormat } from './usePatientFormat';
import { useRefreshPatientData } from './useRefreshPatientData';
import './patient.css';

// Confirmation before PATCH /appointments/:id/cancel. Errors stay inside the dialog.
export default function CancelAppointmentModal({ open, appointment, onClose }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const f = usePatientFormat();
  const refresh = useRefreshPatientData();

  const mutation = useMutation({
    mutationFn: (id) => patientApi.cancelAppointment(id),
    onSuccess: async () => {
      message.success(t('patient.cancel.success'));
      onClose();
      await refresh(appointment?.doctorId);
    },
  });

  const busy = mutation.isPending;

  return (
    <Modal
      open={open}
      onCancel={busy ? undefined : onClose}
      afterClose={() => mutation.reset()}
      footer={null}
      width={440}
      centered
      closable={!busy}
      mask={{ closable: !busy }}
      destroyOnHidden
    >
      {appointment && (
        <Flex vertical align="center" gap={12} style={{ textAlign: 'center', paddingTop: 8 }}>
          <span
            className="modal-icon"
            style={{ color: token.colorError, background: `color-mix(in srgb, ${token.colorError} 12%, transparent)` }}
          >
            <ExclamationCircleOutlined />
          </span>
          <Typography.Title level={4} style={{ margin: 0 }}>{t('patient.cancel.title')}</Typography.Title>
          <Typography.Paragraph type="secondary" style={{ margin: 0 }}>{t('patient.cancel.message')}</Typography.Paragraph>

          <Flex align="center" gap={12} className="info-box" style={{ width: '100%', textAlign: 'start' }}>
            <DoctorAvatar person={personFromName(appointment.doctorName)} src={appointment.profilePhoto} size={36} />
            <div style={{ minWidth: 0 }}>
              <span className="info-box__label">{t('patient.cancel.selected')}</span>
              <Typography.Text strong>{appointment.doctorName}</Typography.Text>
              <div style={{ fontSize: 13 }}>
                <Typography.Text type="secondary">
                  {f.day(appointment.date, 'ddd, D MMM YYYY')} <span dir="ltr">{formatTime(appointment.time)}</span>
                </Typography.Text>
              </div>
            </div>
          </Flex>

          {mutation.isError && (
            <Alert
              type="error"
              showIcon
              style={{ width: '100%', textAlign: 'start' }}
              title={getErrorMessage(mutation.error, t('patient.cancel.error'))}
            />
          )}

          <Flex vertical gap={8} style={{ width: '100%', marginTop: 4 }}>
            <Button type="primary" danger block size="large" loading={busy} onClick={() => mutation.mutate(appointment.id)}>
              {t('patient.cancel.confirm')}
            </Button>
            <Button block size="large" disabled={busy} onClick={onClose}>{t('patient.cancel.keep')}</Button>
          </Flex>
        </Flex>
      )}
    </Modal>
  );
}
