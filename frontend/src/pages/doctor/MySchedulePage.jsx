import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, App, Button, Card, Descriptions, Empty, Flex, Form, Grid, Input, Modal, Select, Skeleton, Space, Spin, Tag,
  Tooltip, Typography,
} from 'antd';
import {
  CalendarOutlined, ClockCircleOutlined, EditOutlined, FileTextOutlined, LeftOutlined, PlusOutlined, RightOutlined,
  ScheduleOutlined, StopOutlined, UnlockOutlined, WarningFilled,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import PageHeader from '../../components/common/PageHeader';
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

const BASE_START_HOUR = 8; // the original grid showed 8 AM - 6 PM; it grows when the week needs more
const BASE_END_HOUR = 18;
const BLOCK_HOURS = Array.from({ length: 23 }, (_, h) => h); // 00:00 - 22:00 start options
const BLOCK_DURATIONS = [1, 2, 3, 4];
const BLOCK_COLOR = '#dc2626';
const STATUS_COLOR = {
  PENDING: '#d97706',
  CONFIRMED: 'var(--app-primary)',
  PAID: '#0891b2',
  COMPLETED: '#16a34a',
  MISSED: '#dc2626',
};

const mondayOf = (d) => dayjs(d).startOf('day').subtract((dayjs(d).day() + 6) % 7, 'day');
const hourOf = (time) => Math.floor((timeToMinutes(time) ?? 0) / 60);
const blockStartHour = (b) => Math.floor((timeToMinutes(b.startTime) ?? 0) / 60);
const blockEndHour = (b) => Math.max(blockStartHour(b) + 1, Math.ceil((timeToMinutes(b.endTime) ?? 0) / 60));

function AppointmentChip({ appt, onOpen }) {
  const { t } = useTranslation();
  const color = STATUS_COLOR[appt.status] || 'var(--app-primary)';
  return (
    <button
      type="button"
      onClick={() => onOpen(appt)}
      aria-label={t('doctor.schedule.openAppointment', { name: appt.patientName })}
      style={{
        all: 'unset',
        boxSizing: 'border-box',
        display: 'block',
        width: '100%',
        cursor: 'pointer',
        padding: '5px 8px',
        borderRadius: 8,
        borderInlineStart: `3px solid ${color}`,
        background: `color-mix(in srgb, ${color} 12%, transparent)`,
        marginBottom: 4,
        textAlign: 'start',
      }}
    >
      <Typography.Text strong ellipsis style={{ display: 'block', fontSize: 12 }}>
        {appt.noShowCount > 0 && (
          <WarningFilled
            style={{ color: '#dc2626', marginInlineEnd: 4 }}
            aria-label={t('doctor.noShow.flag', { count: appt.noShowCount })}
          />
        )}
        {appt.patientName}
      </Typography.Text>
      <Typography.Text type="secondary" style={{ fontSize: 11 }}>
        <span className="text-ltr">{displayTime(appt.time)}</span> · {t(`common.status.${appt.status}`, { defaultValue: appt.status })}
      </Typography.Text>
    </button>
  );
}

function BlockChip({ block, onUnblock, unblocking, style }) {
  const { t } = useTranslation();
  return (
    <div
      title={t('doctor.schedule.blockedTitle', { reason: block.reason })}
      style={{
        boxSizing: 'border-box',
        padding: '6px 8px',
        borderRadius: 8,
        borderInlineStart: `3px solid ${BLOCK_COLOR}`,
        background: `repeating-linear-gradient(135deg, color-mix(in srgb, ${BLOCK_COLOR} 14%, transparent) 0 8px, color-mix(in srgb, ${BLOCK_COLOR} 8%, transparent) 8px 16px)`,
        overflow: 'hidden',
        ...style,
      }}
    >
      <Typography.Text strong style={{ fontSize: 12, color: BLOCK_COLOR, display: 'block' }}>
        <StopOutlined /> {t('doctor.schedule.blocked')}
      </Typography.Text>
      <Typography.Text type="secondary" ellipsis style={{ fontSize: 11, display: 'block' }}>{block.reason}</Typography.Text>
      <Typography.Text type="secondary" className="text-ltr" style={{ fontSize: 11, display: 'block' }}>
        {displayTime(block.startTime)} – {displayTime(block.endTime)}
      </Typography.Text>
      <Button
        type="link"
        size="small"
        danger
        icon={<UnlockOutlined />}
        loading={unblocking}
        onClick={() => onUnblock(block)}
        style={{ paddingInline: 0, height: 'auto', fontSize: 12 }}
      >
        {t('doctor.schedule.unblock')}
      </Button>
    </div>
  );
}

function BlockModal({ open, weekDates, defaultDay, appointmentsByDay, blocksByDay, onClose }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const { locale } = useDayFormat();
  const [form] = Form.useForm();
  const values = Form.useWatch([], form) || {};
  const dayIndex = values.day ?? defaultDay;
  const start = values.time ?? BASE_START_HOUR;
  const duration = values.duration ?? 1;
  const reason = values.reason?.trim();
  const date = weekDates[dayIndex];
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
      date: toLocalDateStr(weekDates[v.day]),
      startTime: hourToHHmm(v.time),
      endTime: hourToHHmm(v.time + v.duration),
      reason: v.reason.trim(),
    });

  return (
    <Modal
      open={open}
      title={<Space><StopOutlined style={{ color: BLOCK_COLOR }} />{t('doctor.schedule.blockTitle')}</Space>}
      onCancel={onClose}
      destroyOnHidden
      footer={[
        <Button key="cancel" onClick={onClose}>{t('common.actions.cancel')}</Button>,
        <Button key="submit" type="primary" danger loading={block.isPending} onClick={() => form.submit()}>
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
          <Select
            options={weekDates.map((d, i) => ({ value: i, label: d.locale(locale).format('dddd, D MMM') }))}
          />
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

export default function MySchedulePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { modal, message } = App.useApp();
  const queryClient = useQueryClient();
  const { isRTL } = useLanguage();
  const { locale, formatDay } = useDayFormat();
  const screens = Grid.useBreakpoint();
  const [weekStart, setWeekStart] = useState(() => mondayOf(dayjs()));
  const [selected, setSelected] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [notesTarget, setNotesTarget] = useState(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [mobileDay, setMobileDay] = useState(() => (dayjs().day() + 6) % 7);

  const weekDates = useMemo(() => Array.from({ length: 7 }, (_, i) => weekStart.add(i, 'day')), [weekStart]);
  const startDate = toLocalDateStr(weekDates[0]);
  const endDate = toLocalDateStr(weekDates[6]);
  const today = todayStr();
  const todayIndex = weekDates.findIndex((d) => toLocalDateStr(d) === today);

  const query = useQuery({
    queryKey: doctorPortalKeys.schedule(startDate, endDate),
    queryFn: () => doctorPortalApi.schedule(startDate, endDate),
    placeholderData: keepPreviousData,
  });

  const { appointmentsByDay, blocksByDay, hours, counts } = useMemo(() => {
    const appts = query.data?.appointments || [];
    const blocks = query.data?.blockedSlots || [];
    const byDay = {};
    const blockDays = {};
    let minHour = BASE_START_HOUR;
    let maxHour = BASE_END_HOUR;
    appts.forEach((a) => {
      const key = appointmentDay(a.date);
      (byDay[key] ||= []).push(a);
      const h = hourOf(a.time);
      minHour = Math.min(minHour, h);
      maxHour = Math.max(maxHour, h);
    });
    blocks.forEach((b) => {
      const key = appointmentDay(b.date);
      (blockDays[key] ||= []).push(b);
      minHour = Math.min(minHour, blockStartHour(b));
      maxHour = Math.max(maxHour, blockEndHour(b) - 1);
    });
    Object.values(byDay).forEach((list) => list.sort((a, b) => (timeToMinutes(a.time) ?? 0) - (timeToMinutes(b.time) ?? 0)));
    return {
      appointmentsByDay: byDay,
      blocksByDay: blockDays,
      hours: Array.from({ length: maxHour - minHour + 1 }, (_, i) => minHour + i),
      counts: { appointments: appts.length, blocks: blocks.length },
    };
  }, [query.data]);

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

  const changeWeek = (direction) => {
    setWeekStart((w) => w.add(direction * 7, 'day'));
    setMobileDay(0);
  };
  const goToday = () => {
    setWeekStart(mondayOf(dayjs()));
    setMobileDay((dayjs().day() + 6) % 7);
  };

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
      name: selected.patientName,
      time: selected.time,
      reason: selected.reason,
      notes: selected.notes,
    });
    setDetailOpen(false);
    setNotesOpen(true);
  };

  const rangeLabel = `${weekDates[0].locale(locale).format('D MMM')} – ${weekDates[6].locale(locale).format('D MMM YYYY')}`;
  const PrevIcon = isRTL ? RightOutlined : LeftOutlined;
  const NextIcon = isRTL ? LeftOutlined : RightOutlined;

  const legend = [
    { key: 'PENDING', color: STATUS_COLOR.PENDING },
    { key: 'CONFIRMED', color: STATUS_COLOR.CONFIRMED },
    { key: 'PAID', color: STATUS_COLOR.PAID },
    { key: 'COMPLETED', color: STATUS_COLOR.COMPLETED },
    { key: 'MISSED', color: STATUS_COLOR.MISSED },
  ];

  const renderGrid = () => {
    const firstHour = hours[0];
    return (
      <div style={{ overflowX: 'auto' }}>
        <div
          role="region"
          aria-label={t('doctor.schedule.gridLabel', { range: rangeLabel })}
          style={{
            display: 'grid',
            gridTemplateColumns: '72px repeat(7, minmax(84px, 1fr))',
            gridAutoRows: 'minmax(72px, auto)',
            minWidth: 680,
            border: '1px solid var(--app-border)',
            borderRadius: 12,
            overflow: 'hidden',
          }}
        >
          <div style={{ gridRow: 1, gridColumn: 1, borderBottom: '1px solid var(--app-border)', minHeight: 0 }} />
          {weekDates.map((d, i) => {
            const isToday = i === todayIndex;
            return (
              <div
                key={`head-${i}`}
                style={{
                  gridRow: 1,
                  gridColumn: i + 2,
                  textAlign: 'center',
                  padding: '10px 4px',
                  borderBottom: '1px solid var(--app-border)',
                  borderInlineStart: '1px solid var(--app-border)',
                  background: isToday ? 'var(--app-primary-bg)' : 'transparent',
                }}
              >
                <Typography.Text strong style={{ display: 'block', color: isToday ? 'var(--app-primary)' : undefined }}>
                  {d.locale(locale).format('ddd')}
                </Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>{d.locale(locale).format('D MMM')}</Typography.Text>
              </div>
            );
          })}

          {hours.map((hour, row) => (
            <div
              key={`hour-${hour}`}
              style={{
                gridRow: row + 2,
                gridColumn: 1,
                padding: '6px 8px',
                borderBottom: '1px solid var(--app-border)',
              }}
            >
              <Typography.Text type="secondary" className="text-ltr" style={{ fontSize: 11 }}>{hourLabel(hour)}</Typography.Text>
            </div>
          ))}

          {hours.map((hour, row) =>
            weekDates.map((d, col) => {
              const items = (appointmentsByDay[toLocalDateStr(d)] || []).filter((a) => hourOf(a.time) === hour);
              return (
                <div
                  key={`cell-${hour}-${col}`}
                  style={{
                    gridRow: row + 2,
                    gridColumn: col + 2,
                    padding: 4,
                    borderBottom: '1px solid var(--app-border)',
                    borderInlineStart: '1px solid var(--app-border)',
                    background: col === todayIndex ? 'color-mix(in srgb, var(--app-primary) 3%, transparent)' : 'transparent',
                    minWidth: 0,
                  }}
                >
                  {items.map((a) => <AppointmentChip key={a.id} appt={a} onOpen={openAppointment} />)}
                </div>
              );
            })
          )}

          {weekDates.flatMap((d, col) =>
            (blocksByDay[toLocalDateStr(d)] || []).map((b) => {
              const startRow = blockStartHour(b) - firstHour + 2;
              const span = blockEndHour(b) - blockStartHour(b);
              return (
                <BlockChip
                  key={`block-${b.id}`}
                  block={b}
                  onUnblock={confirmUnblock}
                  unblocking={unblock.isPending && unblock.variables?.id === b.id}
                  style={{ gridRow: `${startRow} / span ${span}`, gridColumn: col + 2, margin: 4, zIndex: 1 }}
                />
              );
            })
          )}
        </div>
      </div>
    );
  };

  const renderAgenda = () => {
    const d = weekDates[mobileDay];
    const key = toLocalDateStr(d);
    const entries = [
      ...(appointmentsByDay[key] || []).map((a) => ({ type: 'appt', at: timeToMinutes(a.time) ?? 0, item: a })),
      ...(blocksByDay[key] || []).map((b) => ({ type: 'block', at: timeToMinutes(b.startTime) ?? 0, item: b })),
    ].sort((a, b) => a.at - b.at);
    return (
      <>
        <div className="slot-picker__days" style={{ marginBottom: 16 }}>
          {weekDates.map((day, i) => {
            const dayKey = toLocalDateStr(day);
            const busy = (appointmentsByDay[dayKey] || []).length + (blocksByDay[dayKey] || []).length;
            return (
              <button
                key={dayKey}
                type="button"
                className={`slot-day${i === todayIndex ? ' is-today' : ''}${i === mobileDay ? ' is-selected' : ''}`}
                onClick={() => setMobileDay(i)}
                aria-pressed={i === mobileDay}
              >
                <span className="slot-day__name">{day.locale(locale).format('dd')}</span>
                <span className="slot-day__num">{day.format('D')}</span>
                <span style={{ fontSize: 10, minHeight: 12 }}>{busy ? '•'.repeat(Math.min(busy, 3)) : ''}</span>
              </button>
            );
          })}
        </div>
        <Typography.Title level={5} style={{ marginTop: 0 }}>{d.locale(locale).format('dddd, D MMMM')}</Typography.Title>
        {entries.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('doctor.schedule.freeDay')} />
        ) : (
          <Flex vertical gap={8}>
            {entries.map((entry) =>
              entry.type === 'appt' ? (
                <AppointmentChip key={`a-${entry.item.id}`} appt={entry.item} onOpen={openAppointment} />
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
      </>
    );
  };

  return (
    <div>
      <PageHeader
        icon={<ScheduleOutlined />}
        title={t('doctor.schedule.title')}
        subtitle={t('doctor.schedule.subtitle')}
        extra={
          <>
            <Button type="primary" danger icon={<PlusOutlined />} onClick={() => setBlockOpen(true)}>
              {t('doctor.schedule.blockSlot')}
            </Button>
            <Button icon={<EditOutlined />} onClick={() => navigate('/doctor/availability')}>
              {t('doctor.schedule.editAvailability')}
            </Button>
          </>
        }
      />

      <Card className="surface-card">
        <Flex justify="space-between" align="center" gap={12} wrap style={{ marginBottom: 16 }}>
          <Flex align="center" gap={8} wrap>
            <Tooltip title={t('common.booking.previousWeek')}>
              <Button icon={<PrevIcon />} aria-label={t('common.booking.previousWeek')} onClick={() => changeWeek(-1)} />
            </Tooltip>
            <Typography.Text strong style={{ minWidth: 120, textAlign: 'center' }} data-testid="week-range">{rangeLabel}</Typography.Text>
            <Tooltip title={t('common.booking.nextWeek')}>
              <Button icon={<NextIcon />} aria-label={t('common.booking.nextWeek')} onClick={() => changeWeek(1)} />
            </Tooltip>
            <Button onClick={goToday} disabled={todayIndex >= 0} icon={<CalendarOutlined />}>{t('doctor.schedule.thisWeek')}</Button>
          </Flex>
          <Flex gap={6} wrap align="center">
            <Typography.Text type="secondary" style={{ fontSize: 12, marginInlineEnd: 6 }}>
              {t('doctor.schedule.weekSummary', { appointments: counts.appointments, blocks: counts.blocks })}
            </Typography.Text>
            {legend.map((l) => (
              <Tag key={l.key} variant="outlined" style={{ marginInlineEnd: 0 }}>
                <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: l.color, marginInlineEnd: 6 }} />
                {t(`common.status.${l.key}`)}
              </Tag>
            ))}
            <Tag variant="outlined" style={{ marginInlineEnd: 0 }}>
              <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: BLOCK_COLOR, marginInlineEnd: 6 }} />
              {t('doctor.schedule.blocked')}
            </Tag>
          </Flex>
        </Flex>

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
            {screens.md ? renderGrid() : renderAgenda()}
          </Spin>
        )}
      </Card>

      <BlockModal
        open={blockOpen}
        weekDates={weekDates}
        defaultDay={todayIndex >= 0 ? todayIndex : 0}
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
          <Button key="notes" icon={<FileTextOutlined />} onClick={openNotes} disabled={!selected?.patientId}>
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
  );
}
