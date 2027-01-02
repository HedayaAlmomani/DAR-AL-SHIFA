import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, App, Button, Card, Col, ConfigProvider, Descriptions, Empty, Flex, Form, Grid, Input, Modal, Radio, Row, Select,
  Skeleton, Space, Spin, Tag, Tooltip, Typography, theme,
} from 'antd';
import {
  CalendarOutlined, CheckCircleOutlined, CheckOutlined, ClockCircleOutlined, CloseCircleOutlined, DollarOutlined,
  EditOutlined, FileTextOutlined, LeftOutlined, PlusOutlined, RightOutlined, ScheduleOutlined, StopOutlined,
  UnlockOutlined, WarningFilled,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import PageHeader from '../../components/common/PageHeader';
import DoctorWalkInButton from '../../components/walkIn/DoctorWalkInButton';
import WalkInTag from '../../components/walkIn/WalkInTag';
import ErrorState from '../../components/common/ErrorState';
import StatusTag from '../../components/common/StatusTag';
import PatientNotesModal from '../../components/doctor/PatientNotesModal';
import NoShowFlag from '../../components/doctor/NoShowFlag';
import { useVisitOutcome } from '../../components/doctor/useVisitOutcome';
import { canRecordOutcome } from '../../components/doctor/visitOutcome';
import {
  appointmentDay, displayTime, hourLabel, hourToHHmm, timeToMinutes, todayStr,
} from '../../components/doctor/doctorUtils';
import { doctorPortalApi, doctorPortalKeys } from '../../services/doctorPortal';
import { getErrorMessage } from '../../services/api';
import { useDayFormat } from '../../components/doctor/useDayFormat';
import { toLocalDateStr } from '../../utils/booking';
import { useLanguage } from '../../hooks/useLanguage';
import { COMPACT_THEME } from '../../theme/compactTheme';
import '../../components/doctor/mySchedule.css';

const BASE_START_HOUR = 8; // the original grid showed 8 AM - 6 PM; it grows when the week needs more
const BASE_END_HOUR = 18;
const BLOCK_HOURS = Array.from({ length: 23 }, (_, h) => h); // 00:00 - 22:00 start options
const BLOCK_DURATIONS = [1, 2, 3, 4];
const VIEWS = ['day', 'week', 'month'];
const STATUSES = ['PENDING', 'CONFIRMED', 'PAID', 'COMPLETED', 'MISSED'];
const UPCOMING = new Set(['PENDING', 'CONFIRMED', 'PAID']);
const STATUS_ICON = {
  PENDING: ClockCircleOutlined,
  CONFIRMED: CheckCircleOutlined,
  PAID: DollarOutlined,
  COMPLETED: CheckOutlined,
  MISSED: CloseCircleOutlined,
};

const mondayOf = (d) => dayjs(d).startOf('day').subtract((dayjs(d).day() + 6) % 7, 'day');
const minutesOf = (time) => timeToMinutes(time) ?? 0;
const hourOf = (time) => Math.floor(minutesOf(time) / 60);
const blockStartHour = (b) => Math.floor(minutesOf(b.startTime) / 60);
const blockEndHour = (b) => Math.max(blockStartHour(b) + 1, Math.ceil(minutesOf(b.endTime) / 60));
const daysFrom = (start, count) => Array.from({ length: count }, (_, i) => start.add(i, 'day'));
const toneOf = (status) => (STATUS_ICON[status] ? status : 'CONFIRMED');
const byTime = (a, b) => minutesOf(a.time) - minutesOf(b.time);

function StatusIcon({ status }) {
  const Icon = STATUS_ICON[status] || CheckCircleOutlined;
  return <Icon aria-hidden="true" />;
}

// The "now" line and the Next patient card move on without a reload.
function useNow() {
  const [now, setNow] = useState(() => dayjs());
  useEffect(() => {
    const id = setInterval(() => setNow(dayjs()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function AppointmentChip({ appt, onOpen, wide = false }) {
  const { t } = useTranslation();
  const status = t(`common.status.${appt.status}`, { defaultValue: appt.status });
  const time = displayTime(appt.time);
  return (
    <button
      type="button"
      onClick={() => onOpen(appt)}
      aria-label={t('doctor.schedule.openAppointment', { name: appt.patientName })}
      title={`${appt.patientName} · ${time} · ${status}`}
      className={`my-schedule__event sched-soft sched-tone--${toneOf(appt.status)}${wide ? ' my-schedule__event--wide' : ''}`}
    >
      <span className="my-schedule__event-line">
        <span className="my-schedule__event-name" dir="auto">
          {appt.noShowCount > 0 && (
            <WarningFilled className="sched-noshow" aria-label={t('doctor.noShow.flag', { count: appt.noShowCount })} />
          )}
          {appt.patientName}
        </span>
        <span className="my-schedule__event-meta">
          {wide && <><span className="text-ltr">{time}</span> · {status} </>}
          <StatusIcon status={appt.status} />
        </span>
      </span>
      {!wide && <span className="my-schedule__event-meta text-ltr" style={{ display: 'block' }}>{time}</span>}
    </button>
  );
}

function BlockChip({ block, onUnblock, unblocking, style }) {
  const { t } = useTranslation();
  return (
    <div title={t('doctor.schedule.blockedTitle', { reason: block.reason })} className="my-schedule__block sched-blocked" style={style}>
      <span className="my-schedule__block-title">
        <StopOutlined /> {t('doctor.schedule.blocked')}
      </span>
      <span className="my-schedule__block-text">{block.reason}</span>
      <span className="my-schedule__block-text text-ltr">
        {displayTime(block.startTime)} – {displayTime(block.endTime)}
      </span>
      <Button type="link" size="small" danger icon={<UnlockOutlined />} loading={unblocking} onClick={() => onUnblock(block)}>
        {t('doctor.schedule.unblock')}
      </Button>
    </div>
  );
}

function BlockModal({ open, dates, defaultDay, appointmentsByDay, blocksByDay, onClose }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const queryClient = useQueryClient();
  const { locale } = useDayFormat();
  const [form] = Form.useForm();
  const values = Form.useWatch([], form) || {};
  const dayIndex = values.day ?? defaultDay;
  const start = values.time ?? BASE_START_HOUR;
  const duration = values.duration ?? 1;
  const reason = values.reason?.trim();
  const date = dates[dayIndex];
  const dateStr = date ? toLocalDateStr(date) : '';

  const block = useMutation({
    mutationFn: (payload) => doctorPortalApi.blockSlot(payload),
    onSuccess: () => {
      message.success(t('doctor.schedule.blockedMsg'));
      queryClient.invalidateQueries({ queryKey: doctorPortalKeys.all });
      queryClient.invalidateQueries({ queryKey: ['doctors'] });
      onClose();
    },
  });

  const conflicts = (appointmentsByDay[dateStr] || []).filter((a) => {
    const mins = timeToMinutes(a.time);
    return mins !== null && mins >= start * 60 && mins < (start + duration) * 60;
  });
  const alreadyBlocked = (blocksByDay[dateStr] || []).some((b) => blockStartHour(b) === start);

  const onFinish = (v) =>
    block.mutate({
      date: toLocalDateStr(dates[v.day]),
      startTime: hourToHHmm(v.time),
      endTime: hourToHHmm(v.time + v.duration),
      reason: v.reason.trim(),
    });

  return (
    <Modal
      open={open}
      title={<Space><StopOutlined style={{ color: token.colorError }} />{t('doctor.schedule.blockTitle')}</Space>}
      onCancel={onClose}
      destroyOnHidden
      footer={[
        <Button key="cancel" onClick={onClose}>{t('common.actions.cancel')}</Button>,
        <Button key="submit" type="primary" loading={block.isPending} onClick={() => form.submit()}>
          {t('doctor.schedule.blockSubmit')}
        </Button>,
      ]}
    >
      <Form
        form={form}
        layout="vertical"
        name="block-slot"
        preserve={false}
        initialValues={{ day: defaultDay, time: BASE_START_HOUR, duration: 1, reason: '' }}
        onValuesChange={(changed) => {
          if (block.isError) block.reset();
          if ('time' in changed && changed.time + (form.getFieldValue('duration') || 1) > 23) {
            form.setFieldValue('duration', Math.max(1, 23 - changed.time));
          }
        }}
        onFinish={onFinish}
      >
        <Form.Item name="day" label={t('doctor.schedule.day')}>
          <Select options={dates.map((d, i) => ({ value: i, label: d.locale(locale).format('dddd, D MMM') }))} />
        </Form.Item>
        <Flex gap={12}>
          <Form.Item name="time" label={t('doctor.schedule.startTime')} style={{ flex: 1 }}>
            <Select options={BLOCK_HOURS.map((h) => ({ value: h, label: hourLabel(h) }))} />
          </Form.Item>
          <Form.Item name="duration" label={t('doctor.schedule.duration')} style={{ flex: 1 }}>
            <Select
              options={BLOCK_DURATIONS.filter((d) => start + d <= 23).map((d) => ({
                value: d,
                label: t('doctor.schedule.hours', { count: d }),
              }))}
            />
          </Form.Item>
        </Flex>
        <Form.Item
          name="reason"
          label={t('doctor.schedule.reason')}
          rules={[{ required: true, whitespace: true, message: t('doctor.schedule.reasonRequired') }]}
        >
          <Input maxLength={200} placeholder={t('doctor.schedule.reasonPlaceholder')} />
        </Form.Item>
      </Form>

      {date && (
        <Alert
          type="info"
          showIcon
          icon={<ClockCircleOutlined />}
          title={t('doctor.schedule.preview', {
            day: date.locale(locale).format('dddd, D MMM'),
            from: hourLabel(start),
            to: hourLabel(start + duration),
          })}
          description={reason ? `“${reason}”` : undefined}
        />
      )}
      {conflicts.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 12 }}
          title={t('doctor.schedule.conflict', { count: conflicts.length })}
        />
      )}
      {alreadyBlocked && (
        <Alert type="warning" showIcon style={{ marginTop: 12 }} title={t('doctor.schedule.alreadyBlocked')} />
      )}
      {block.isError && (
        <Alert
          type="error"
          showIcon
          style={{ marginTop: 12 }}
          title={getErrorMessage(block.error, t('doctor.schedule.blockFailed'))}
        />
      )}
    </Modal>
  );
}

// Groups a schedule response by calendar day and works out which hours the time grid needs.
function groupSchedule(data) {
  const appointmentsByDay = {};
  const blocksByDay = {};
  let minHour = BASE_START_HOUR;
  let maxHour = BASE_END_HOUR;
  (data?.appointments || []).forEach((a) => {
    (appointmentsByDay[appointmentDay(a.date)] ||= []).push(a);
    const h = hourOf(a.time);
    minHour = Math.min(minHour, h);
    maxHour = Math.max(maxHour, h);
  });
  (data?.blockedSlots || []).forEach((b) => {
    (blocksByDay[appointmentDay(b.date)] ||= []).push(b);
    minHour = Math.min(minHour, blockStartHour(b));
    maxHour = Math.max(maxHour, blockEndHour(b) - 1);
  });
  Object.values(appointmentsByDay).forEach((list) => list.sort(byTime));
  return {
    appointmentsByDay,
    blocksByDay,
    hours: Array.from({ length: maxHour - minHour + 1 }, (_, i) => minHour + i),
  };
}

export default function MySchedulePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { modal, message } = App.useApp();
  const { token } = theme.useToken();
  const queryClient = useQueryClient();
  const { isRTL } = useLanguage();
  const { locale, formatDay } = useDayFormat();
  const screens = Grid.useBreakpoint();
  const now = useNow();
  const [view, setView] = useState('week');
  const [anchor, setAnchor] = useState(() => dayjs().startOf('day'));
  const [selected, setSelected] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [notesTarget, setNotesTarget] = useState(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);

  const today = todayStr();
  const anchorKey = toLocalDateStr(anchor);

  // Week and Day load the Monday-to-Sunday week around the selected day; Month loads whole weeks.
  const { weekDates, monthDays, monthGrid } = useMemo(() => {
    const day = dayjs(anchorKey);
    const monthStart = day.startOf('month');
    const gridStart = mondayOf(monthStart);
    const gridEnd = mondayOf(day.endOf('month')).add(6, 'day');
    return {
      weekDates: daysFrom(mondayOf(day), 7),
      monthDays: daysFrom(monthStart, day.daysInMonth()),
      monthGrid: daysFrom(gridStart, gridEnd.diff(gridStart, 'day') + 1),
    };
  }, [anchorKey]);
  const loadedDays = view === 'month' ? monthGrid : weekDates;
  const startDate = toLocalDateStr(loadedDays[0]);
  const endDate = toLocalDateStr(loadedDays.at(-1));
  const visibleDays = view === 'day' ? [anchor] : view === 'week' ? weekDates : monthDays;

  const query = useQuery({
    queryKey: doctorPortalKeys.schedule(startDate, endDate),
    queryFn: () => doctorPortalApi.schedule(startDate, endDate),
    placeholderData: keepPreviousData,
  });

  // Today's week, for the Next patient card. Same query as the main one while this week is shown.
  const todayWeek = mondayOf(dayjs(today));
  const todayWeekStart = toLocalDateStr(todayWeek);
  const todayWeekEnd = toLocalDateStr(todayWeek.add(6, 'day'));
  const todayQuery = useQuery({
    queryKey: doctorPortalKeys.schedule(todayWeekStart, todayWeekEnd),
    queryFn: () => doctorPortalApi.schedule(todayWeekStart, todayWeekEnd),
  });

  const { appointmentsByDay, blocksByDay, hours } = useMemo(() => groupSchedule(query.data), [query.data]);

  // Summary strip: only the days on screen (the month's own days in Month view).
  const visibleKeys = visibleDays.map(toLocalDateStr);
  const visibleAppts = visibleKeys.flatMap((k) => appointmentsByDay[k] || []);
  const startsAt = (a) => dayjs(appointmentDay(a.date)).add(minutesOf(a.time), 'minute');
  const kpis = [
    { key: 'appointments', value: visibleAppts.length },
    { key: 'completed', value: visibleAppts.filter((a) => a.status === 'COMPLETED').length },
    { key: 'upcoming', value: visibleAppts.filter((a) => UPCOMING.has(a.status) && startsAt(a).isAfter(now)).length },
    { key: 'blocked', value: visibleKeys.reduce((n, k) => n + (blocksByDay[k]?.length || 0), 0) },
  ];

  // Today's visits still to come, for the Next patient and Later today cards.
  const nowMinutes = now.hour() * 60 + now.minute();
  const upcomingToday = (todayQuery.data?.appointments || [])
    .filter((a) => appointmentDay(a.date) === today && UPCOMING.has(a.status) && minutesOf(a.time) > nowMinutes)
    .sort(byTime);
  const nextPatient = upcomingToday[0];

  const unblock = useMutation({
    mutationFn: (block) => doctorPortalApi.unblockSlot(block.id),
    onSuccess: () => {
      message.success(t('doctor.schedule.unblockedMsg'));
      queryClient.invalidateQueries({ queryKey: doctorPortalKeys.all });
      queryClient.invalidateQueries({ queryKey: ['doctors'] });
    },
    onError: (error) => message.error(getErrorMessage(error, t('doctor.schedule.unblockFailed'))),
  });

  const confirmUnblock = (block) =>
    modal.confirm({
      title: t('doctor.schedule.unblockTitle'),
      content: t('doctor.schedule.unblockText', { reason: block.reason }),
      okText: t('doctor.schedule.unblock'),
      okButtonProps: { danger: true },
      cancelText: t('common.actions.cancel'),
      onOk: () => unblock.mutateAsync(block).catch(() => {}),
    });

  // Moving by week or month lands on its first day, or on today when the new range holds it.
  const step = (direction) =>
    setAnchor((a) => {
      if (view === 'day') return a.add(direction, 'day');
      const next = view === 'week' ? mondayOf(a).add(direction * 7, 'day') : a.startOf('month').add(direction, 'month');
      const holdsToday = view === 'week' ? next.isSame(mondayOf(dayjs()), 'day') : next.isSame(dayjs(), 'month');
      return holdsToday ? dayjs().startOf('day') : next;
    });
  const goToday = () => setAnchor(dayjs().startOf('day'));
  const openDay = (day) => {
    setAnchor(day.startOf('day'));
    setView('day');
  };

  const isCurrent =
    view === 'day'
      ? anchorKey === today
      : view === 'week'
        ? weekDates.some((d) => toLocalDateStr(d) === today)
        : anchor.isSame(dayjs(today), 'month');

  // Completed (paid at the clinic) / No-Show from the appointment details.
  const outcome = useVisitOutcome({ onDone: () => setDetailOpen(false) });

  const openAppointment = (appt) => {
    setSelected(appt);
    setDetailOpen(true);
  };

  const openNotes = () => {
    setNotesTarget({
      id: selected.id,
      patientId: selected.patientId,
      clinicPatientId: selected.clinicPatientId,
      patientKey: selected.patientKey,
      name: selected.patientName,
      time: selected.time,
      reason: selected.reason,
      notes: selected.notes,
    });
    setDetailOpen(false);
    setNotesOpen(true);
  };

  const rangeLabel =
    view === 'day'
      ? anchor.locale(locale).format('dddd, D MMM YYYY')
      : view === 'week'
        ? `${weekDates[0].locale(locale).format('D MMM')} – ${weekDates[6].locale(locale).format('D MMM YYYY')}`
        : anchor.locale(locale).format('MMMM YYYY');
  const [prevLabel, nextLabel] = {
    day: [t('doctor.schedule.previousDay'), t('doctor.schedule.nextDay')],
    week: [t('common.booking.previousWeek'), t('common.booking.nextWeek')],
    month: [t('doctor.schedule.previousMonth'), t('doctor.schedule.nextMonth')],
  }[view];
  const todayLabel = {
    day: t('common.booking.today'),
    week: t('doctor.schedule.thisWeek'),
    month: t('doctor.schedule.thisMonth'),
  }[view];
  const PrevIcon = isRTL ? RightOutlined : LeftOutlined;
  const NextIcon = isRTL ? LeftOutlined : RightOutlined;
  const visitsLabel = (count) => (count ? t('doctor.schedule.visits', { count }) : t('doctor.schedule.noVisits'));
  const statusLabel = (status) => t(`common.status.${status}`, { defaultValue: status });
  const showsAgenda = view !== 'month' && !screens.md;

  // Theme status colours for the stylesheet; primary and secondary come from the --app-* variables.
  const toneVars = {
    '--sched-warning': token.colorWarning,
    '--sched-error': token.colorError,
    '--sched-muted': token.colorTextSecondary,
  };

  const renderTimeGrid = (days) => {
    const firstHour = hours[0];
    const single = days.length === 1;
    return (
      <div className="my-schedule__scroll">
        <div
          role="region"
          aria-label={t('doctor.schedule.gridLabel', { range: rangeLabel })}
          className="my-schedule__grid"
          style={{
            gridTemplateColumns: `64px repeat(${days.length}, minmax(${single ? 0 : 92}px, 1fr))`,
            minWidth: single ? undefined : 700,
          }}
        >
          <div className="my-schedule__corner" />
          {days.map((d, i) => {
            const key = toLocalDateStr(d);
            return (
              <div
                key={`head-${key}`}
                className={`my-schedule__day-head${key === today ? ' is-today' : ''}`}
                style={{ gridColumn: i + 2 }}
              >
                {d.locale(locale).format(single ? 'dddd' : 'ddd')}
                <b>{d.format('D')}</b>
                <small>{visitsLabel((appointmentsByDay[key] || []).length)}</small>
              </div>
            );
          })}

          {hours.map((hour, row) => (
            <div key={`hour-${hour}`} className="my-schedule__hour text-ltr" style={{ gridRow: row + 2 }}>
              {hourLabel(hour)}
            </div>
          ))}

          {hours.map((hour, row) =>
            days.map((d, col) => {
              const key = toLocalDateStr(d);
              const isToday = key === today;
              const items = (appointmentsByDay[key] || []).filter((a) => hourOf(a.time) === hour);
              return (
                <div
                  key={`cell-${hour}-${key}`}
                  className={`my-schedule__cell${isToday ? ' is-today' : ''}`}
                  style={{ gridRow: row + 2, gridColumn: col + 2 }}
                >
                  {isToday && hour === now.hour() && (
                    <span className="my-schedule__now" style={{ top: `${(now.minute() / 60) * 100}%` }} aria-hidden="true" />
                  )}
                  {items.map((a) => <AppointmentChip key={a.id} appt={a} onOpen={openAppointment} wide={single} />)}
                </div>
              );
            })
          )}

          {days.flatMap((d, col) =>
            (blocksByDay[toLocalDateStr(d)] || []).map((b) => (
              <BlockChip
                key={`block-${b.id}`}
                block={b}
                onUnblock={confirmUnblock}
                unblocking={unblock.isPending && unblock.variables?.id === b.id}
                style={{
                  gridRow: `${blockStartHour(b) - firstHour + 2} / span ${blockEndHour(b) - blockStartHour(b)}`,
                  gridColumn: col + 2,
                  margin: 3,
                }}
              />
            ))
          )}
        </div>
      </div>
    );
  };

  const renderMonth = () => {
    const month = anchor.month();
    return (
      <div role="region" aria-label={t('doctor.schedule.gridLabel', { range: rangeLabel })} className="my-schedule__month">
        {weekDates.map((d) => (
          <div key={`weekday-${d.day()}`} className="my-schedule__weekday">{d.locale(locale).format('ddd')}</div>
        ))}
        {monthGrid.map((d) => {
          const key = toLocalDateStr(d);
          const appts = appointmentsByDay[key] || [];
          const blocks = blocksByDay[key] || [];
          const entries = [
            ...appts.map((a) => ({ type: 'appt', item: a })),
            ...blocks.map((b) => ({ type: 'block', item: b })),
          ];
          const className = [
            'my-schedule__mcell',
            d.month() !== month && 'is-outside',
            key === today && 'is-today',
          ].filter(Boolean).join(' ');
          return (
            <button
              type="button"
              key={key}
              className={className}
              onClick={() => openDay(d)}
              aria-label={[
                d.locale(locale).format('dddd, D MMMM'),
                visitsLabel(appts.length),
                blocks.length ? t('doctor.schedule.blocked') : null,
              ].filter(Boolean).join(isRTL ? '، ' : ', ')}
            >
              <span className="my-schedule__mnum">{d.format('D')}</span>
              {entries.slice(0, 2).map((e) =>
                e.type === 'appt' ? (
                  <span key={`a-${e.item.id}`} dir="auto" className={`my-schedule__mchip sched-soft sched-tone--${toneOf(e.item.status)}`}>
                    <StatusIcon status={e.item.status} /> {e.item.patientName}
                  </span>
                ) : (
                  <span key={`b-${e.item.id}`} className="my-schedule__mchip sched-blocked">
                    <StopOutlined aria-hidden="true" /> {e.item.reason}
                  </span>
                )
              )}
              {entries.length > 2 && (
                <span className="my-schedule__mmore">{t('doctor.schedule.more', { count: entries.length - 2 })}</span>
              )}
              {appts.length > 0 && <span className="my-schedule__mcount" aria-hidden="true">{appts.length}</span>}
            </button>
          );
        })}
      </div>
    );
  };

  // Phones: one day at a time, with the week's days to pick from in Week view.
  const renderAgenda = (withDayPicker) => {
    const entries = [
      ...(appointmentsByDay[anchorKey] || []).map((a) => ({ type: 'appt', at: minutesOf(a.time), item: a })),
      ...(blocksByDay[anchorKey] || []).map((b) => ({ type: 'block', at: minutesOf(b.startTime), item: b })),
    ].sort((a, b) => a.at - b.at);
    return (
      <div className="my-schedule__agenda">
        {withDayPicker && (
          <div className="slot-picker__days" style={{ marginBottom: 14 }}>
            {weekDates.map((day) => {
              const dayKey = toLocalDateStr(day);
              const busy = (appointmentsByDay[dayKey] || []).length + (blocksByDay[dayKey] || []).length;
              return (
                <button
                  key={dayKey}
                  type="button"
                  className={`slot-day${dayKey === today ? ' is-today' : ''}${dayKey === anchorKey ? ' is-selected' : ''}`}
                  onClick={() => setAnchor(day)}
                  aria-pressed={dayKey === anchorKey}
                >
                  <span className="slot-day__name">{day.locale(locale).format('dd')}</span>
                  <span className="slot-day__num">{day.format('D')}</span>
                  <span style={{ fontSize: 10, minHeight: 12 }}>{busy ? '•'.repeat(Math.min(busy, 3)) : ''}</span>
                </button>
              );
            })}
          </div>
        )}
        <Typography.Title level={5} className="my-schedule__agenda-title">
          {anchor.locale(locale).format('dddd, D MMMM')}
        </Typography.Title>
        {entries.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('doctor.schedule.freeDay')} />
        ) : (
          <Flex vertical gap={6}>
            {entries.map((entry) =>
              entry.type === 'appt' ? (
                <AppointmentChip key={`a-${entry.item.id}`} appt={entry.item} onOpen={openAppointment} wide />
              ) : (
                <BlockChip
                  key={`b-${entry.item.id}`}
                  block={entry.item}
                  onUnblock={confirmUnblock}
                  unblocking={unblock.isPending && unblock.variables?.id === entry.item.id}
                />
              )
            )}
          </Flex>
        )}
      </div>
    );
  };

  const renderCalendar = () => {
    if (view === 'month') return renderMonth();
    if (showsAgenda) return renderAgenda(view === 'week');
    return renderTimeGrid(view === 'day' ? [anchor] : weekDates);
  };

  const renderSide = () => (
    <div className="my-schedule__side">
      {todayQuery.isLoading ? (
        <Card className="surface-card"><Skeleton active paragraph={{ rows: 2 }} /></Card>
      ) : todayQuery.isError && !todayQuery.data ? null : (
        <>
          <div className="gradient-banner my-schedule__next">
            {nextPatient ? (
              <>
                <span className="my-schedule__next-label">
                  {t('doctor.schedule.nextPatient')} · <span className="text-ltr">{displayTime(nextPatient.time)}</span>
                </span>
                <strong className="my-schedule__next-name" dir="auto">{nextPatient.patientName}</strong>
                <span className="my-schedule__next-status">{statusLabel(nextPatient.status)}</span>
                <Button block className="my-schedule__next-btn" onClick={() => openAppointment(nextPatient)}>
                  {t('doctor.schedule.viewAppointment')}
                </Button>
              </>
            ) : (
              <span className="my-schedule__next-empty">{t('doctor.schedule.noMorePatients')}</span>
            )}
          </div>
          <Card size="small" className="surface-card" title={t('doctor.schedule.laterToday')}>
            {upcomingToday.length > 1 ? (
              upcomingToday.slice(1).map((a) => (
                <button key={a.id} type="button" className="my-schedule__later-item" onClick={() => openAppointment(a)}>
                  <span style={{ minWidth: 0 }}>
                    <span className="my-schedule__later-name" dir="auto">{a.patientName}</span>
                    <span className="my-schedule__later-time"><span className="text-ltr">{displayTime(a.time)}</span></span>
                  </span>
                  <Tag variant="filled" className={`sched-pill sched-tone--${toneOf(a.status)}`} icon={<StatusIcon status={a.status} />}>
                    {statusLabel(a.status)}
                  </Tag>
                </button>
              ))
            ) : (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('doctor.schedule.nothingElse')}</Typography.Text>
            )}
          </Card>
        </>
      )}
      <Card size="small" className="surface-card" title={t('doctor.schedule.statusLegend')}>
        <Flex wrap gap={6}>
          {STATUSES.map((s) => (
            <Tag key={s} variant="filled" className={`sched-pill sched-tone--${s}`} icon={<StatusIcon status={s} />}>
              {statusLabel(s)}
            </Tag>
          ))}
          <Tag variant="filled" className="sched-pill sched-blocked" icon={<StopOutlined aria-hidden="true" />}>
            {t('doctor.schedule.blocked')}
          </Tag>
        </Flex>
      </Card>
    </div>
  );

  const blockDates = view === 'month' ? monthDays : weekDates;
  const blockDefault = Math.max(0, blockDates.map(toLocalDateStr).indexOf(view === 'day' ? anchorKey : today));

  return (
    <ConfigProvider theme={COMPACT_THEME}>
      <div className="my-schedule" style={toneVars}>
        <PageHeader
          icon={<ScheduleOutlined />}
          title={t('doctor.schedule.title')}
          subtitle={t('doctor.schedule.subtitle')}
          extra={
            <>
              <Button icon={<EditOutlined />} onClick={() => navigate('/doctor/availability')}>
                {t('doctor.schedule.editAvailability')}
              </Button>
              <Button icon={<PlusOutlined />} onClick={() => setBlockOpen(true)}>
                {t('doctor.schedule.blockSlot')}
              </Button>
              <DoctorWalkInButton />
            </>
          }
        />

        <Card className="surface-card my-schedule__kpis">
          {kpis.map((k) => (
            <div key={k.key} className="my-schedule__kpi">
              <span className="my-schedule__kpi-value">{query.isLoading ? '–' : k.value}</span>
              <span className="my-schedule__kpi-label">{t(`doctor.schedule.kpi.${k.key}`, { count: k.value })}</span>
            </div>
          ))}
        </Card>

        <Row gutter={[12, 12]}>
          <Col xs={24} xl={18}>
            <Card className="surface-card my-schedule__calendar">
              <div className="my-schedule__toolbar">
                <Tooltip title={prevLabel}>
                  <Button icon={<PrevIcon />} aria-label={prevLabel} onClick={() => step(-1)} />
                </Tooltip>
                <span className="my-schedule__range" data-testid="week-range">{rangeLabel}</span>
                <Tooltip title={nextLabel}>
                  <Button icon={<NextIcon />} aria-label={nextLabel} onClick={() => step(1)} />
                </Tooltip>
                <Button onClick={goToday} disabled={isCurrent} icon={<CalendarOutlined />}>{todayLabel}</Button>
                <span className="my-schedule__toolbar-spacer" />
                <Radio.Group
                  optionType="button"
                  buttonStyle="solid"
                  value={view}
                  onChange={(e) => setView(e.target.value)}
                  aria-label={t('doctor.schedule.viewLabel')}
                  options={VIEWS.map((v) => ({ value: v, label: t(`doctor.schedule.views.${v}`) }))}
                />
              </div>

              <div className="my-schedule__body">
                {query.isError && query.data && (
                  <Alert
                    type="error"
                    showIcon
                    style={{ marginBottom: 12 }}
                    title={t('doctor.schedule.loadError')}
                    action={<Button size="small" onClick={() => query.refetch()}>{t('common.actions.retry')}</Button>}
                  />
                )}

                {query.isLoading ? (
                  <Skeleton active paragraph={{ rows: 8 }} />
                ) : query.isError && !query.data ? (
                  <ErrorState error={query.error} title={t('doctor.schedule.loadError')} onRetry={query.refetch} />
                ) : (
                  <Spin spinning={query.isFetching && query.isPlaceholderData}>
                    {!showsAgenda && kpis[0].value === 0 && (
                      <Typography.Text type="secondary" className="my-schedule__empty" role="status">
                        {t('doctor.schedule.emptyRange')}
                      </Typography.Text>
                    )}
                    {renderCalendar()}
                  </Spin>
                )}
              </div>
            </Card>
          </Col>
          <Col xs={24} xl={6}>{renderSide()}</Col>
        </Row>

        <BlockModal
          open={blockOpen}
          dates={blockDates}
          defaultDay={blockDefault}
          appointmentsByDay={appointmentsByDay}
          blocksByDay={blocksByDay}
          onClose={() => setBlockOpen(false)}
        />

        <Modal
          open={detailOpen && !!selected}
          title={t('doctor.schedule.detailsTitle')}
          onCancel={() => setDetailOpen(false)}
          afterClose={() => {
            if (!notesOpen) setSelected(null);
          }}
          footer={[
            <Button key="notes" icon={<FileTextOutlined />} onClick={openNotes} disabled={!selected?.patientId && !selected?.clinicPatientId}>
              {selected?.notes ? t('doctor.schedule.editNotes') : t('doctor.schedule.addNotes')}
            </Button>,
            <Button key="close" type="primary" onClick={() => setDetailOpen(false)}>{t('common.actions.close')}</Button>,
          ]}
        >
          {selected && (
            <Descriptions
              column={1}
              size="small"
              styles={{ label: { width: 110 } }}
              items={[
                {
                  key: 'patient',
                  label: t('doctor.common.patient'),
                  children: (
                    <Flex align="center" gap={8} wrap>
                      <Typography.Text strong style={{ color: 'var(--app-primary)' }}>{selected.patientName}</Typography.Text>
                      {selected.walkIn && <WalkInTag />}
                      <NoShowFlag count={selected.noShowCount} repeat={selected.repeatNoShow} lastAt={selected.lastNoShowAt} />
                    </Flex>
                  ),
                },
                ...(selected.patientPhone
                  ? [{ key: 'phone', label: t('doctor.common.phone'), children: <span className="text-ltr">{selected.patientPhone}</span> }]
                  : []),
                {
                  key: 'date',
                  label: t('doctor.common.date'),
                  children: (
                    <span>
                      {formatDay(selected.date, 'dddd, D MMMM YYYY')} | <span className="text-ltr">{displayTime(selected.time)}</span>
                    </span>
                  ),
                },
                { key: 'reason', label: t('doctor.common.reason'), children: selected.reason || '—' },
                { key: 'status', label: t('doctor.common.status'), children: <StatusTag status={selected.status} /> },
                ...(selected.notes
                  ? [{ key: 'notes', label: t('doctor.common.notes'), children: <span style={{ whiteSpace: 'pre-wrap' }}>{selected.notes}</span> }]
                  : []),
              ]}
            />
          )}
          {selected && canRecordOutcome(selected) && (
            <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--app-border)' }}>
              <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
                {t('doctor.outcome.prompt')}
              </Typography.Text>
              {outcome.renderActions(selected, { block: true })}
            </div>
          )}
        </Modal>

        <PatientNotesModal
          appointment={notesTarget}
          open={notesOpen}
          onClose={() => setNotesOpen(false)}
          afterClose={() => {
            setNotesTarget(null);
            setSelected(null);
          }}
        />
        {outcome.modal}
      </div>
    </ConfigProvider>
  );
}
