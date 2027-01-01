import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, App, Button, Card, Col, ConfigProvider, Flex, Grid, Row, Segmented, Statistic, Switch, Tag, TimePicker, Tooltip,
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
import { COMPACT_THEME } from '../../theme/compactTheme';
import '../../components/doctor/availability.css';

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

const DAY_MINUTES = 24 * 60;
const AXIS_HOURS = [0, 3, 6, 9, 12, 15, 18, 21, 24];
const percentOfDay = (minutes) => `${(minutes / DAY_MINUTES) * 100}%`;
// Sizes and places the day-long gradient behind one range (physical offsets, hence a separate RTL value).
const gradientSlice = (start, end) => {
  const s = start / DAY_MINUTES;
  const w = (end - start) / DAY_MINUTES;
  const rest = 1 - w;
  return {
    '--seg-size': `${100 / w}%`,
    '--seg-pos': rest > 0 ? `${(s / rest) * 100}%` : '0%',
    '--seg-pos-rtl': rest > 0 ? `${((rest - s) / rest) * 100}%` : '0%',
  };
};

// 24-hour bar with the day's open hours; hours with an error are hatched in the error colour.
function DayTimeline({ data, errors }) {
  return (
    <div className="avail__bar" aria-hidden="true">
      {data.isActive &&
        data.slots.map((slot) => {
          const start = timeToMinutes(slot.startTime) ?? 0;
          const end = timeToMinutes(slot.endTime) ?? 0;
          if (end <= start) return null;
          return (
            <Tooltip key={slot.id} title={<span className="text-ltr">{slot.startTime} – {slot.endTime}</span>}>
              <span
                className={`avail__seg${errors[slot.id] ? ' is-error' : ''}`}
                style={{ insetInlineStart: percentOfDay(start), width: percentOfDay(end - start), ...gradientSlice(start, end) }}
              />
            </Tooltip>
          );
        })}
    </div>
  );
}

function TimelineAxis({ compact }) {
  return (
    <div className={`avail__axis-row${compact ? ' is-compact' : ''}`} aria-hidden="true">
      <div className="avail__axis">
        {AXIS_HOURS.map((h) => (
          <span key={h} style={{ insetInlineStart: percentOfDay(h * 60) }}>
            <span className="text-ltr">{`${String(h).padStart(2, '0')}:00`}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function DayRow({ day, data, errors, onToggle, onChange, onAdd, onRemove, compact }) {
  const { t } = useTranslation();
  const label = t(`common.days.${day}`);
  const minutes = dayMinutes(data);
  const hasError = data.slots.some((s) => errors[s.id]);
  const pickerProps = {
    format: 'HH:mm',
    minuteStep: 5,
    allowClear: false,
    needConfirm: false,
    inputReadOnly: compact,
    size: compact ? 'middle' : 'small',
    className: 'text-ltr',
    style: { width: compact ? 96 : 80 },
  };
  const className = ['avail__row', data.isActive && 'is-on', hasError && 'has-error', compact && 'is-compact']
    .filter(Boolean)
    .join(' ');

  return (
    <div className={className}>
      <div className="avail__day">
        <Switch
          size={compact ? 'medium' : 'small'}
          checked={data.isActive}
          onChange={() => onToggle(day)}
          aria-label={t('doctor.availability.toggleDay', { day: label })}
        />
        <span className="avail__day-name">{label}</span>
      </div>

      <DayTimeline data={data} errors={errors} />

      <div className="avail__hours">
        {data.isActive ? (
          t('doctor.availability.hoursShort', { hours: +(minutes / 60).toFixed(1) })
        ) : (
          <span className="avail__off">{t('doctor.availability.unavailable')}</span>
        )}
      </div>

      {data.isActive ? (
        <div className="avail__slots">
          {data.slots.map((slot, index) => {
            const suffix = index > 0 ? ` ${t('doctor.availability.slotNumber', { number: index + 1 })}` : '';
            return (
              <div key={slot.id} className="avail__slot">
                <div className="avail__slot-line">
                  <TimePicker
                    {...pickerProps}
                    value={pickerValue(slot.startTime)}
                    status={errors[slot.id] ? 'error' : undefined}
                    aria-label={`${t('doctor.availability.startTimeOf', { day: label })}${suffix}`}
                    onChange={(v) => v && onChange(day, slot.id, 'startTime', v.format('HH:mm'))}
                  />
                  <span className="avail__slot-to">{t('doctor.availability.to')}</span>
                  <TimePicker
                    {...pickerProps}
                    value={pickerValue(slot.endTime)}
                    status={errors[slot.id] ? 'error' : undefined}
                    aria-label={`${t('doctor.availability.endTimeOf', { day: label })}${suffix}`}
                    onChange={(v) => v && onChange(day, slot.id, 'endTime', v.format('HH:mm'))}
                  />
                  {data.slots.length > 1 && (
                    <Tooltip title={t('doctor.availability.removeSlot')}>
                      <Button
                        type="text"
                        danger
                        size="small"
                        icon={<DeleteOutlined />}
                        onClick={() => onRemove(day, slot.id)}
                        aria-label={t('doctor.availability.removeSlotOf', { day: label, number: index + 1 })}
                      />
                    </Tooltip>
                  )}
                </div>
                {errors[slot.id] && (
                  <Typography.Text type="danger" className="avail__slot-error" role="alert">{errors[slot.id]}</Typography.Text>
                )}
              </div>
            );
          })}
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
      ) : (
        hasError && <Typography.Text type="danger" className="avail__note">{t('doctor.availability.errors.hiddenDay')}</Typography.Text>
      )}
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
          style={{ marginBottom: 12 }}
          title={t('doctor.availability.notLiveTitle')}
          description={t('doctor.availability.notLiveText')}
          action={
            <Button size="small" icon={<UserOutlined />} onClick={() => navigate('/doctor/profile')}>
              {t('doctor.availability.goToProfile')}
            </Button>
          }
        />
      )}
      <Row gutter={[12, 12]}>
        <Col xs={24} xl={16}>
          <Card
            className="surface-card avail__main"
            title={t('doctor.availability.weeklyTitle')}
            extra={dirty && <Tag color="gold" variant="filled">{t('doctor.availability.unsaved')}</Tag>}
          >
            <div className="avail__list">
              <TimelineAxis compact={compact} />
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
            </div>

            <div className="avail__settings">
              <div>
                <Typography.Title level={5}>{t('doctor.availability.settingsTitle')}</Typography.Title>
                <Typography.Text type="secondary">{t('doctor.availability.durationLabel')}</Typography.Text>
              </div>
              <Segmented
                value={duration}
                onChange={setDuration}
                options={APPOINTMENT_DURATIONS.map((d) => ({ value: d, label: t('doctor.availability.minutes', { count: d }) }))}
              />
            </div>

            <div className="avail__footer">
              {status && <Alert type={status.type} showIcon title={status.text} style={{ marginBottom: 12 }} />}
              <Flex justify="end" gap={8} wrap>
                <Button icon={<UndoOutlined />} onClick={handleReset} block={compact}>{t('common.actions.reset')}</Button>
                <Button onClick={handleCancel} block={compact}>{t('common.actions.cancel')}</Button>
                <Button type="primary" icon={<SaveOutlined />} loading={save.isPending} onClick={handleSave} block={compact}>
                  {t('doctor.availability.save')}
                </Button>
              </Flex>
            </div>
          </Card>
        </Col>

        <Col xs={24} xl={8}>
          <Flex vertical gap={12}>
            <Card className="surface-card" title={t('doctor.availability.overviewTitle')}>
              <div className="gradient-banner avail__stats">
                <Statistic title={t('doctor.availability.activeDays')} value={activeDays.length} suffix="/ 7" />
                <Statistic title={t('doctor.availability.hoursPerWeek')} value={+(weeklyMinutes / 60).toFixed(1)} />
                <Statistic title={t('doctor.availability.slotsPerWeek')} value={weeklySlots} />
              </div>
              {WEEK_ORDER.map((day) => (
                <div key={day} className="avail__week-row">
                  <Typography.Text type={days[day].isActive ? undefined : 'secondary'}>{t(`common.days.${day}`)}</Typography.Text>
                  {days[day].isActive ? (
                    <Typography.Text strong className="text-ltr" style={{ textAlign: 'end' }}>
                      {days[day].slots.map((s) => `${s.startTime}–${s.endTime}`).join(', ')}
                    </Typography.Text>
                  ) : (
                    <Typography.Text type="secondary">{t('doctor.availability.off')}</Typography.Text>
                  )}
                </div>
              ))}
            </Card>
            <Card className="surface-card">
              <div className="avail__tip">
                <span className="avail__tip-icon"><ClockCircleOutlined /></span>
                <div>
                  <Typography.Text strong>{t('doctor.availability.tipTitle')}</Typography.Text>
                  <Typography.Paragraph type="secondary" style={{ margin: '2px 0 8px' }}>
                    {t('doctor.availability.tipText')}
                  </Typography.Paragraph>
                  <Button size="small" icon={<ScheduleOutlined />} onClick={() => navigate('/doctor/schedule')}>
                    {t('doctor.availability.openSchedule')}
                  </Button>
                </div>
              </div>
            </Card>
          </Flex>
        </Col>
      </Row>
    </>
  );
}

export default function DoctorAvailabilityPage() {
  const { t } = useTranslation();
  const { token } = theme.useToken();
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

  let body = <AvailabilityEditor data={availability.data || {}} profile={doctor} />;
  if (availability.isLoading) body = <PageLoader />;
  else if (availability.isError) {
    body = <ErrorState error={availability.error} title={t('doctor.availability.loadError')} onRetry={availability.refetch} />;
  }

  return (
    <ConfigProvider theme={COMPACT_THEME}>
      <div className="avail" style={{ '--avail-error': token.colorError }}>
        {header}
        {body}
      </div>
    </ConfigProvider>
  );
}
