import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, App, Button, Card, Col, Divider, Flex, Grid, Row, Segmented, Statistic, Switch, Tag, TimePicker, Tooltip,
  Typography, theme,
} from 'antd';
import {
  ClockCircleOutlined, DeleteOutlined, PlusOutlined, SaveOutlined, ScheduleOutlined, UndoOutlined, UserOutlined,
} from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import PageHeader from '../../components/common/PageHeader';
import PageLoader from '../../components/common/PageLoader';
import ErrorState from '../../components/common/ErrorState';
import { APPOINTMENT_DURATIONS, WEEK_ORDER, timeToMinutes } from '../../components/doctor/doctorUtils';
import { doctorPortalApi, doctorPortalKeys } from '../../services/doctorPortal';
import { getErrorMessage } from '../../services/api';
import { generateTimeSlots } from '../../utils/booking';

const DEFAULT_SLOT = { startTime: '09:00', endTime: '17:00' };
let slotSeq = 0;
const newSlot = (slot) => ({ id: `slot-${++slotSeq}`, startTime: slot.startTime, endTime: slot.endTime });

function buildDays(availability = []) {
  const days = {};
  WEEK_ORDER.forEach((day) => {
    const rows = availability.filter((a) => a.day === day).sort((a, b) => (a.startTime < b.startTime ? -1 : 1));
    days[day] = rows.length
      ? { isActive: rows.some((a) => a.isActive), slots: rows.map(newSlot) }
      : { isActive: false, slots: [newSlot(DEFAULT_SLOT)] };
  });
  return days;
}

const cloneDays = (days) =>
  Object.fromEntries(Object.entries(days).map(([day, d]) => [day, { isActive: d.isActive, slots: d.slots.map(newSlot) }]));

const serialise = (days, duration) =>
  JSON.stringify([duration, WEEK_ORDER.map((day) => [days[day].isActive, days[day].slots.map((s) => [s.startTime, s.endTime])])]);

const toHHmm = (total) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
const pickerValue = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return dayjs().hour(h).minute(m).second(0).millisecond(0);
};

// Each slot must end after it starts, and ranges on the same day must not overlap
// (overlaps would show patients duplicate time slots).
function validateDays(days, t) {
  const errors = {};
  WEEK_ORDER.forEach((day) => {
    const slots = days[day].slots;
    slots.forEach((slot) => {
      if (slot.startTime >= slot.endTime) errors[slot.id] = t('doctor.availability.errors.endAfterStart');
    });
    const ordered = slots.filter((s) => !errors[s.id]).sort((a, b) => (a.startTime < b.startTime ? -1 : 1));
    for (let i = 1; i < ordered.length; i += 1) {
      if (ordered[i].startTime < ordered[i - 1].endTime) errors[ordered[i].id] = t('doctor.availability.errors.overlap');
    }
  });
  return errors;
}

const dayMinutes = (day) =>
  day.slots.reduce((sum, s) => sum + Math.max(0, (timeToMinutes(s.endTime) ?? 0) - (timeToMinutes(s.startTime) ?? 0)), 0);

function DayRow({ day, data, errors, onToggle, onChange, onAdd, onRemove, compact }) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const label = t(`common.days.${day}`);
  const minutes = dayMinutes(data);
  const hasError = data.slots.some((s) => errors[s.id]);

  return (
    <div
      style={{
        padding: '14px 16px',
        borderRadius: 12,
        border: `1px solid ${hasError ? token.colorError : 'var(--app-border)'}`,
        background: data.isActive ? 'color-mix(in srgb, var(--app-primary) 4%, transparent)' : 'transparent',
      }}
    >
      <Flex gap={compact ? 10 : 20} vertical={compact} align={compact ? 'stretch' : 'start'}>
        <Flex align="center" justify="space-between" gap={12} style={{ width: compact ? '100%' : 170, flexShrink: 0, minHeight: 38 }}>
          <Flex align="center" gap={12}>
            <Switch checked={data.isActive} onChange={() => onToggle(day)} aria-label={t('doctor.availability.toggleDay', { day: label })} />
            <Typography.Text strong={data.isActive} type={data.isActive ? undefined : 'secondary'}>{label}</Typography.Text>
          </Flex>
          {compact && data.isActive && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t('doctor.availability.hoursShort', { hours: +(minutes / 60).toFixed(1) })}
            </Typography.Text>
          )}
        </Flex>

        {data.isActive ? (
          <Flex vertical gap={10} style={{ flex: 1, minWidth: 0 }}>
            {data.slots.map((slot, index) => {
              const suffix = index > 0 ? ` ${t('doctor.availability.slotNumber', { number: index + 1 })}` : '';
              return (
                <div key={slot.id}>
                  <Flex align="center" gap={8} wrap>
                    <TimePicker
                      value={pickerValue(slot.startTime)}
                      format="HH:mm"
                      minuteStep={5}
                      allowClear={false}
                      needConfirm={false}
                      inputReadOnly={compact}
                      status={errors[slot.id] ? 'error' : undefined}
                      aria-label={`${t('doctor.availability.startTimeOf', { day: label })}${suffix}`}
                      onChange={(v) => v && onChange(day, slot.id, 'startTime', v.format('HH:mm'))}
                      style={{ width: 112 }}
                      className="text-ltr"
                    />
                    <Typography.Text type="secondary">{t('doctor.availability.to')}</Typography.Text>
                    <TimePicker
                      value={pickerValue(slot.endTime)}
                      format="HH:mm"
                      minuteStep={5}
                      allowClear={false}
                      needConfirm={false}
                      inputReadOnly={compact}
                      status={errors[slot.id] ? 'error' : undefined}
                      aria-label={`${t('doctor.availability.endTimeOf', { day: label })}${suffix}`}
                      onChange={(v) => v && onChange(day, slot.id, 'endTime', v.format('HH:mm'))}
                      style={{ width: 112 }}
                      className="text-ltr"
                    />
                    {data.slots.length > 1 && (
                      <Tooltip title={t('doctor.availability.removeSlot')}>
                        <Button
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() => onRemove(day, slot.id)}
                          aria-label={t('doctor.availability.removeSlotOf', { day: label, number: index + 1 })}
                        />
                      </Tooltip>
                    )}
                  </Flex>
                  {errors[slot.id] && (
                    <Typography.Text type="danger" style={{ fontSize: 12 }} role="alert">{errors[slot.id]}</Typography.Text>
                  )}
                </div>
              );
            })}
            <div>
              <Button
                type="dashed"
                size="small"
                icon={<PlusOutlined />}
                onClick={() => onAdd(day)}
                aria-label={t('doctor.availability.addSlotFor', { day: label })}
              >
                {t('doctor.availability.addSlot')}
              </Button>
            </div>
          </Flex>
        ) : (
          <Flex align="center" style={{ minHeight: compact ? 0 : 38, flex: 1 }} gap={8} wrap>
            <Typography.Text type="secondary" italic>{t('doctor.availability.unavailable')}</Typography.Text>
            {hasError && <Typography.Text type="danger" style={{ fontSize: 12 }}>{t('doctor.availability.errors.hiddenDay')}</Typography.Text>}
          </Flex>
        )}

        {!compact && data.isActive && (
          <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap', paddingTop: 8 }}>
            {t('doctor.availability.hoursShort', { hours: +(minutes / 60).toFixed(1) })}
          </Typography.Text>
        )}
      </Flex>
    </div>
  );
}

function AvailabilityEditor({ data, profile }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const screens = Grid.useBreakpoint();
  const compact = !screens.md;

  const [days, setDays] = useState(() => buildDays(data.availability));
  const [duration, setDuration] = useState(() => data.appointmentDuration || 30);
  const [original, setOriginal] = useState(() => ({ days: buildDays(data.availability), duration: data.appointmentDuration || 30 }));
  const [status, setStatus] = useState(null);

  const errors = useMemo(() => validateDays(days, t), [days, t]);
  const errorCount = Object.keys(errors).length;
  const dirty = serialise(days, duration) !== serialise(original.days, original.duration);

  const save = useMutation({
    mutationFn: (payload) => doctorPortalApi.updateAvailability(payload),
    onSuccess: (res) => {
      setStatus(null);
      message.success(t('doctor.availability.saved'));
      if (res?.availability) queryClient.setQueryData(doctorPortalKeys.availability(), res);
      queryClient.invalidateQueries({ queryKey: ['doctors'] });
    },
    onError: (error) => setStatus({ type: 'error', text: getErrorMessage(error, t('doctor.availability.saveFailed')) }),
  });

  const update = (day, fn) => setDays((prev) => ({ ...prev, [day]: fn(prev[day]) }));
  const toggleDay = (day) => update(day, (d) => ({ ...d, isActive: !d.isActive }));
  const changeTime = (day, id, field, value) =>
    update(day, (d) => ({ ...d, slots: d.slots.map((s) => (s.id === id ? { ...s, [field]: value } : s)) }));
  const addSlot = (day) =>
    update(day, (d) => {
      const last = d.slots[d.slots.length - 1];
      const start = timeToMinutes(last.endTime) ?? 17 * 60;
      const end = Math.min(Math.max(start + 60, 18 * 60), 23 * 60 + 55);
      return { ...d, slots: [...d.slots, newSlot({ startTime: toHHmm(Math.min(start, 23 * 60)), endTime: toHHmm(end) })] };
    });
  const removeSlot = (day, id) =>
    update(day, (d) => {
      const slots = d.slots.filter((s) => s.id !== id);
      return { ...d, slots: slots.length ? slots : [newSlot(DEFAULT_SLOT)] };
    });

  const handleSave = () => {
    setStatus(null);
    if (errorCount) {
      setStatus({ type: 'error', text: t('doctor.availability.errors.fixBeforeSave') });
      return;
    }
    const availability = WEEK_ORDER.flatMap((day) =>
      days[day].slots.map((s) => ({ day, startTime: s.startTime, endTime: s.endTime, isActive: days[day].isActive }))
    );
    // Snapshot what is being saved, so edits made while the request runs stay "unsaved".
    const snapshot = { days: cloneDays(days), duration };
    save.mutate({ availability, appointmentDuration: duration }, { onSuccess: () => setOriginal(snapshot) });
  };

  const handleCancel = () => {
    setDays(cloneDays(original.days));
    setDuration(original.duration);
    setStatus(null);
  };

  const handleReset = () => {
    const reset = {};
    WEEK_ORDER.forEach((day) => {
      reset[day] = { isActive: false, slots: [newSlot(DEFAULT_SLOT)] };
    });
    setDays(reset);
    setDuration(30);
    setStatus(null);
  };

  // Weekly overview numbers.
  const activeDays = WEEK_ORDER.filter((day) => days[day].isActive);
  const weeklyMinutes = activeDays.reduce((sum, day) => sum + dayMinutes(days[day]), 0);
  const weeklySlots = activeDays.reduce(
    (sum, day) =>
      sum +
      days[day].slots
        .filter((s) => !errors[s.id])
        .reduce((n, s) => n + generateTimeSlots(s.startTime, s.endTime, duration).length, 0),
    0
  );
  const profileLive = profile && profile.status === 'APPROVED' && profile.profileStatus === 'APPROVED';

  return (
    <>
      {profile && !profileLive && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 20 }}
          title={t('doctor.availability.notLiveTitle')}
          description={t('doctor.availability.notLiveText')}
          action={
            <Button size="small" icon={<UserOutlined />} onClick={() => navigate('/doctor/profile')}>
              {t('doctor.availability.goToProfile')}
            </Button>
          }
        />
      )}
      <Row gutter={[20, 20]}>
        <Col xs={24} xl={16}>
          <Card
            className="surface-card"
            title={t('doctor.availability.weeklyTitle')}
            extra={dirty && <Tag color="gold" variant="filled">{t('doctor.availability.unsaved')}</Tag>}
          >
            <Flex vertical gap={10}>
              {WEEK_ORDER.map((day) => (
                <DayRow
                  key={day}
                  day={day}
                  data={days[day]}
                  errors={errors}
                  compact={compact}
                  onToggle={toggleDay}
                  onChange={changeTime}
                  onAdd={addSlot}
                  onRemove={removeSlot}
                />
              ))}
            </Flex>

            <Divider />
            <Typography.Title level={5} style={{ marginTop: 0 }}>{t('doctor.availability.settingsTitle')}</Typography.Title>
            <Typography.Paragraph type="secondary" style={{ marginBottom: 10 }}>{t('doctor.availability.durationLabel')}</Typography.Paragraph>
            <Segmented
              value={duration}
              onChange={setDuration}
              options={APPOINTMENT_DURATIONS.map((d) => ({ value: d, label: t('doctor.availability.minutes', { count: d }) }))}
            />

            <Divider />
            {status && <Alert type={status.type} showIcon title={status.text} style={{ marginBottom: 16 }} />}
            <Flex justify="end" gap={10} wrap>
              <Button icon={<UndoOutlined />} onClick={handleReset} block={compact}>{t('common.actions.reset')}</Button>
              <Button onClick={handleCancel} block={compact}>{t('common.actions.cancel')}</Button>
              <Button type="primary" icon={<SaveOutlined />} loading={save.isPending} onClick={handleSave} block={compact}>
                {t('doctor.availability.save')}
              </Button>
            </Flex>
          </Card>
        </Col>

        <Col xs={24} xl={8}>
          <Card className="surface-card" title={t('doctor.availability.overviewTitle')} style={{ marginBottom: 20 }}>
            <Row gutter={[12, 16]}>
              <Col span={8}><Statistic title={t('doctor.availability.activeDays')} value={activeDays.length} suffix="/ 7" /></Col>
              <Col span={8}><Statistic title={t('doctor.availability.hoursPerWeek')} value={+(weeklyMinutes / 60).toFixed(1)} /></Col>
              <Col span={8}><Statistic title={t('doctor.availability.slotsPerWeek')} value={weeklySlots} /></Col>
            </Row>
            <Divider style={{ margin: '16px 0' }} />
            <Flex vertical gap={8}>
              {WEEK_ORDER.map((day) => (
                <Flex key={day} justify="space-between" gap={8} style={{ fontSize: 13 }}>
                  <Typography.Text type={days[day].isActive ? undefined : 'secondary'}>{t(`common.days.${day}`)}</Typography.Text>
                  {days[day].isActive ? (
                    <Typography.Text className="text-ltr" style={{ textAlign: 'end' }}>
                      {days[day].slots.map((s) => `${s.startTime}–${s.endTime}`).join(', ')}
                    </Typography.Text>
                  ) : (
                    <Typography.Text type="secondary">{t('doctor.availability.off')}</Typography.Text>
                  )}
                </Flex>
              ))}
            </Flex>
          </Card>
          <Card className="surface-card">
            <Flex gap={12} align="start">
              <ClockCircleOutlined style={{ fontSize: 20, color: 'var(--app-primary)', marginTop: 2 }} />
              <div>
                <Typography.Text strong>{t('doctor.availability.tipTitle')}</Typography.Text>
                <Typography.Paragraph type="secondary" style={{ margin: '4px 0 10px', fontSize: 13 }}>
                  {t('doctor.availability.tipText')}
                </Typography.Paragraph>
                <Button icon={<ScheduleOutlined />} onClick={() => navigate('/doctor/schedule')}>
                  {t('doctor.availability.openSchedule')}
                </Button>
              </div>
            </Flex>
          </Card>
        </Col>
      </Row>
    </>
  );
}

export default function DoctorAvailabilityPage() {
  const { t } = useTranslation();
  const availability = useQuery({ queryKey: doctorPortalKeys.availability(), queryFn: doctorPortalApi.availability });
  // The profile is only used for the greeting and the "not live yet" hint; its failure is not fatal.
  const profile = useQuery({ queryKey: doctorPortalKeys.profile(), queryFn: doctorPortalApi.profile });
  const doctor = profile.data?.doctor;

  const header = (
    <PageHeader
      icon={<ClockCircleOutlined />}
      title={t('doctor.availability.title')}
      subtitle={doctor?.firstName ? t('doctor.availability.greeting', { name: doctor.firstName }) : t('doctor.availability.subtitle')}
    />
  );

  if (availability.isLoading) return <div>{header}<PageLoader /></div>;
  if (availability.isError) {
    return (
      <div>
        {header}
        <ErrorState error={availability.error} title={t('doctor.availability.loadError')} onRetry={availability.refetch} />
      </div>
    );
  }

  return (
    <div>
      {header}
      <AvailabilityEditor data={availability.data || {}} profile={doctor} />
    </div>
  );
}
