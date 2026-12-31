import { useState } from 'react';
import { Alert, App, Button, Flex, Modal, Steps, Typography } from 'antd';
import { InfoCircleOutlined } from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import SlotPicker from '../booking/SlotPicker';
import { getErrorMessage } from '../../services/api';
import { patientApi } from '../../services/patient';
import { formatTime } from '../../utils/format';
import { appointmentDay, slotMinutes, todayStr } from './appointmentRules';
import { usePatientFormat } from './usePatientFormat';
import { useRefreshPatientData } from './useRefreshPatientData';
import './patient.css';

const EMPTY = { date: null, time: null };

// Pick a new slot with the same doctor and PATCH /appointments/:id/reschedule { date, time }.
export default function RescheduleModal({ open, appointment, onClose }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const f = usePatientFormat();
  const refresh = useRefreshPatientData();
  const [value, setValue] = useState(EMPTY);

  const mutation = useMutation({
    mutationFn: ({ id, date, time }) => patientApi.rescheduleAppointment(id, { date, time }),
    onSuccess: async () => {
      message.success(t('patient.reschedule.success'));
      onClose();
      await refresh(appointment?.doctorId);
    },
  });

  const currentDay = appointment ? appointmentDay(appointment.date) : null;
  const currentTime = appointment ? formatTime(appointment.time) : null;
  // The backend only accepts a new date after today.
  const tooSoon = !!value.date && value.date <= todayStr();
  const sameSlot = !!value.time && value.date === currentDay && slotMinutes(value.time) === slotMinutes(appointment?.time);
  const ready = !!value.date && !!value.time && !tooSoon && !sameSlot;
  const step = !value.date ? 0 : !value.time ? 1 : 2;
  const hints = [t('patient.reschedule.hintDate'), t('patient.reschedule.hintTime'), t('patient.reschedule.hintConfirm')];
  const busy = mutation.isPending;

  const handleChange = (next) => {
    mutation.reset();
    setValue(next);
  };

  const handleConfirm = () => {
    if (!ready || !appointment) return;
    mutation.mutate({ id: appointment.id, date: value.date, time: value.time });
  };

  return (
    <Modal
      open={open}
      onCancel={busy ? undefined : onClose}
      afterClose={() => {
        setValue(EMPTY);
        mutation.reset();
      }}
      width={760}
      centered
      closable={!busy}
      mask={{ closable: !busy }}
      destroyOnHidden
      title={
        appointment && (
          <div>
            <Typography.Title level={5} style={{ margin: 0 }}>{t('patient.reschedule.title')}</Typography.Title>
            <Typography.Text type="secondary" style={{ fontWeight: 400, fontSize: 13 }}>{appointment.doctorName}</Typography.Text>
          </div>
        )
      }
      footer={
        <Flex justify="space-between" align="center" wrap gap={12}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>{hints[step]}</Typography.Text>
          <Flex gap={8}>
            <Button onClick={onClose} disabled={busy}>{t('common.actions.cancel')}</Button>
            <Button type="primary" disabled={!ready} loading={busy} onClick={handleConfirm}>
              {t('patient.reschedule.confirm')}
            </Button>
          </Flex>
        </Flex>
      }
    >
      {appointment && (
        <Flex vertical gap={16} style={{ paddingTop: 4 }}>
          <Steps
            size="small"
            responsive={false}
            titlePlacement="vertical"
            current={step}
            items={[
              { title: t('patient.reschedule.stepDate') },
              { title: t('patient.reschedule.stepTime') },
              { title: t('patient.reschedule.stepConfirm') },
            ]}
          />

          <div className="info-box">
            <span className="info-box__label">{t('patient.reschedule.current')}</span>
            <Typography.Text strong>
              {f.day(appointment.date, 'dddd, D MMMM YYYY')} <span dir="ltr">{currentTime}</span>
            </Typography.Text>
          </div>

          <div className="slot-panel">
            <SlotPicker
              doctorId={appointment.doctorId}
              value={value}
              onChange={handleChange}
              autoSelectFirstDay={false}
              minDate={dayjs().add(1, 'day')}
              excludeSlot={value.date === currentDay ? currentTime : undefined}
            />
          </div>

          {value.date && value.time && !tooSoon && !sameSlot && (
            <div className="info-box info-box--primary">
              <span className="info-box__label">{t('patient.reschedule.newTime')}</span>
              <Typography.Text strong style={{ color: 'var(--app-primary)' }}>
                {f.day(value.date, 'dddd, D MMMM YYYY')} <span dir="ltr">{value.time}</span>
              </Typography.Text>
            </div>
          )}
          {tooSoon && <Alert type="warning" showIcon title={t('patient.reschedule.futureOnly')} />}
          {sameSlot && <Alert type="info" showIcon title={t('patient.reschedule.sameSlot')} />}
          {mutation.isError && (
            <Alert type="error" showIcon title={getErrorMessage(mutation.error, t('patient.reschedule.error'))} />
          )}

          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            <InfoCircleOutlined /> {t('patient.reschedule.reconfirmNote')}
          </Typography.Text>
        </Flex>
      )}
    </Modal>
  );
}
