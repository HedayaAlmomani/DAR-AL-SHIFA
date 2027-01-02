import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Avatar, Button, Card, Col, ConfigProvider, Empty, Flex, Grid, Row, Skeleton, Table, Typography, theme } from 'antd';
import {
  CalendarOutlined, CheckCircleOutlined, ClockCircleOutlined,
  DollarOutlined, FileTextOutlined, PlusOutlined, RightOutlined, ScheduleOutlined, TeamOutlined, WarningOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import StatCard from '../../components/common/StatCard';
import StatusTag from '../../components/common/StatusTag';
import DoctorAvatar from '../../components/common/DoctorAvatar';
import DoctorRatingPanel from '../../components/doctor/DoctorRatingPanel';
import PatientNotesModal from '../../components/doctor/PatientNotesModal';
import NoShowFlag from '../../components/doctor/NoShowFlag';
import WalkInTag from '../../components/walkIn/WalkInTag';
import { useVisitOutcome } from '../../components/doctor/useVisitOutcome';
import { displayTime, nameInitials, timeToMinutes, WEEK_ORDER } from '../../components/doctor/doctorUtils';
import { useDayFormat } from '../../components/doctor/useDayFormat';
import DashboardCard from '../../components/doctor/dashboard/DashboardCard';
import ColumnChart from '../../components/doctor/dashboard/ColumnChart';
import { Meter, SegmentedBar } from '../../components/doctor/dashboard/Bars';
import { buildDashboardStats, OUTCOMES } from '../../components/doctor/dashboard/dashboardStats';
import { doctorPortalApi, doctorPortalKeys } from '../../services/doctorPortal';
import { getErrorMessage } from '../../services/api';
import { useAuth } from '../../contexts/authContext';
import { formatCurrency, fullName } from '../../utils/format';
import { COMPACT_THEME } from '../../theme/compactTheme';
import '../../components/doctor/doctorDashboard.css';

const DONE = ['COMPLETED', 'CANCELLED', 'MISSED'];
const compactNumber = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const percent = (ratio) => (ratio == null || Number.isNaN(ratio) ? '—' : `${Math.round(ratio * 100)}%`);

function NotesButton({ item, onOpen, block }) {
  const { t } = useTranslation();
  return item.notes ? (
    <Button type="link" size="small" icon={<FileTextOutlined />} onClick={() => onOpen(item)} block={block}>
      {t('doctor.dashboard.viewNotes')}
    </Button>
  ) : (
    <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => onOpen(item)} block={block}>
      {t('doctor.dashboard.addNotes')}
    </Button>
  );
}

// Legend for charts with two or more series: a swatch shaped like the mark, the name, and the period total.
function Legend({ items }) {
  return (
    <ul className="dash__legend">
      {items.map((item) => (
        <li key={item.key}>
          <span className="dash__swatch" style={{ background: item.color }} />
          {item.label}
          {item.value != null && <strong>{item.value}</strong>}
        </li>
      ))}
    </ul>
  );
}

const smallTable = (columns, dataSource) => (
  <Table size="small" className="dash__table" rowKey="key" columns={columns} dataSource={dataSource} pagination={false} />
);

export default function DoctorDashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const { locale } = useDayFormat();
  const [now, setNow] = useState(() => dayjs());
  const [notesTarget, setNotesTarget] = useState(null);
  const [notesOpen, setNotesOpen] = useState(false);

  // Keep the date and greeting current, like the original page's one-minute timer.
  useEffect(() => {
    const timer = setInterval(() => setNow(dayjs()), 60000);
    return () => clearInterval(timer);
  }, []);

  const query = useQuery({ queryKey: doctorPortalKeys.dashboard(), queryFn: doctorPortalApi.dashboard });
  // The full appointment list feeds the practice statistics (shared with the Appointments page's cache).
  const listQuery = useQuery({ queryKey: doctorPortalKeys.appointments(), queryFn: () => doctorPortalApi.appointments() });
  // Quick actions after a visit: Completed (paid at the clinic) or No-Show.
  const outcome = useVisitOutcome();
  const stats = query.data?.data?.stats || {};
  const schedule = useMemo(
    () =>
      [...(query.data?.data?.schedule || [])].sort(
        (a, b) => (timeToMinutes(a.time) ?? 0) - (timeToMinutes(b.time) ?? 0)
      ),
    [query.data]
  );

  const dayKey = now.format('YYYY-MM-DD');
  const appointments = listQuery.data?.appointments;
  const insights = useMemo(() => buildDashboardStats(appointments || [], dayjs(dayKey)), [appointments, dayKey]);
  const listLoading = listQuery.isLoading;
  const listFetching = listQuery.isFetching && !listQuery.isLoading;

  const name = fullName(user);
  const doctorLabel = name ? t('doctor.common.drName', { name }) : t('doctor.common.doctor');
  const hour = now.hour();
  const greeting =
    hour < 12
      ? t('doctor.dashboard.goodMorning', { name: doctorLabel })
      : hour < 17
        ? t('doctor.dashboard.goodAfternoon', { name: doctorLabel })
        : t('doctor.dashboard.goodEvening', { name: doctorLabel });

  const nowMinutes = hour * 60 + now.minute();
  const nextUp = schedule.find(
    (a) => !DONE.includes(String(a.status).toUpperCase()) && (timeToMinutes(a.time) ?? 0) >= nowMinutes
  );

  const openNotes = (item) => {
    setNotesTarget(item);
    setNotesOpen(true);
  };

  // Chart colours: the brand's primary and secondary from Settings; red only for no-shows, grey for cancelled.
  const outcomeColor = {
    completed: 'var(--app-primary)',
    booked: 'var(--app-secondary)',
    noShow: token.colorError,
    cancelled: token.colorTextQuaternary,
  };
  const outcomeLabel = (key) => t(`doctor.dashboard.series.${key}`);
  const thisMonthKey = now.format('YYYY-MM');
  const monthName = (key, pattern) => dayjs(`${key}-01`).locale(locale).format(pattern);

  // Appointments per month (cancelled visits are listed in the tooltip and the table, not stacked).
  const trendSeries = ['completed', 'booked', 'noShow'].map((key) => ({ key, label: outcomeLabel(key), color: outcomeColor[key] }));
  const monthData = insights.months.map((m) => ({
    key: m.key,
    label: monthName(m.key, 'MMMM YYYY'),
    short: monthName(m.key, 'MMM'),
    current: m.key === thisMonthKey,
    values: { completed: m.completed, booked: m.booked, noShow: m.noShow },
    note: t('doctor.dashboard.cancelledCount', { count: m.cancelled }),
  }));
  const monthTotals = Object.fromEntries(
    OUTCOMES.map((key) => [key, insights.months.reduce((sum, m) => sum + m[key], 0)])
  );
  const monthsEmpty = monthTotals.completed + monthTotals.booked + monthTotals.noShow === 0;
  const monthTable = smallTable(
    [
      { title: t('doctor.dashboard.month'), dataIndex: 'label' },
      ...OUTCOMES.map((key) => ({ title: outcomeLabel(key), dataIndex: key, align: 'end' })),
      { title: t('doctor.dashboard.appointmentsCol'), dataIndex: 'total', align: 'end' },
    ],
    insights.months.map((m) => ({ ...m, label: monthName(m.key, 'MMMM YYYY'), total: m.completed + m.booked + m.noShow }))
  );

  // Next 7 days: open bookings per day, starting today.
  const weekData = insights.week.map((d, i) => ({
    key: d.key,
    label: dayjs(d.key).locale(locale).format('dddd, D MMMM'),
    short: i === 0 ? t('doctor.common.today') : dayjs(d.key).locale(locale).format('ddd'),
    current: i === 0,
    values: { booked: d.confirmed + d.pending },
    note: t('doctor.dashboard.weekBreakdown', { confirmed: d.confirmed, pending: d.pending }),
  }));
  const weekEmpty = insights.week.every((d) => d.confirmed + d.pending === 0);

  // Busiest weekdays: the busiest one in the primary colour, the rest in grey.
  const busiest = Math.max(0, ...insights.weekdays.map((d) => d.count));
  const weekdayData = insights.weekdays.map((d) => {
    const date = dayjs().day((WEEK_ORDER.indexOf(d.key) + 1) % 7).locale(locale);
    return { key: d.key, label: date.format('dddd'), short: date.format('ddd'), values: { count: d.count }, busiest: busiest > 0 && d.count === busiest };
  });
  const weekdaySeries = [{
    key: 'count',
    label: t('doctor.dashboard.appointmentsCol'),
    color: (item) => (item.busiest ? 'var(--app-primary)' : token.colorTextQuaternary),
  }];

  // Earnings per month, by the date each payment was made.
  const earningsData = insights.months.map((m) => ({
    key: m.key,
    label: monthName(m.key, 'MMMM YYYY'),
    short: monthName(m.key, 'MMM'),
    current: m.key === thisMonthKey,
    values: { earnings: m.earnings },
  }));
  // Only the current month and the best month carry a value label; the rest are in the tooltip and table.
  const topEarnings = Math.max(0, ...insights.months.map((m) => m.earnings));

  const attention = [
    { key: 'pending', count: Number(stats.pending) || 0, label: t('doctor.dashboard.attentionPending'), icon: <ClockCircleOutlined />, color: token.colorWarning, to: '/doctor/appointments' },
    { key: 'outcome', count: insights.awaitingOutcome, label: t('doctor.dashboard.attentionOutcome'), icon: <CheckCircleOutlined />, color: 'var(--app-primary)', to: '/doctor/appointments' },
    { key: 'repeat', count: insights.repeatNoShowSoon, label: t('doctor.dashboard.attentionRepeat'), icon: <WarningOutlined />, color: token.colorError, to: '/doctor/schedule' },
  ].filter((item) => item.count > 0);

  const columns = [
    {
      title: t('doctor.common.time'),
      dataIndex: 'time',
      width: 100,
      render: (time) => <Typography.Text strong className="text-ltr">{displayTime(time)}</Typography.Text>,
    },
    {
      title: t('doctor.common.patient'),
      dataIndex: 'name',
      render: (value, item) => (
        <Flex align="center" gap={8}>
          <Avatar size={28} gap={5} className="dash__avatar">{nameInitials(value)}</Avatar>
          <Flex vertical gap={2} align="start" style={{ minWidth: 0 }}>
            <Typography.Text strong>{value}</Typography.Text>
            {item.walkIn && <WalkInTag />}
            <NoShowFlag count={item.noShowCount} repeat={item.repeatNoShow} lastAt={item.lastNoShowAt} />
          </Flex>
        </Flex>
      ),
    },
    {
      title: t('doctor.common.reason'),
      dataIndex: 'reason',
      ellipsis: true,
      render: (value) => value || <Typography.Text type="secondary">—</Typography.Text>,
    },
    {
      title: t('doctor.common.status'),
      dataIndex: 'status',
      width: 110,
      render: (status) => <StatusTag status={status} />,
    },
    {
      title: t('doctor.common.actions'),
      key: 'actions',
      align: 'end',
      width: 300,
      render: (_, item) => (
        <Flex gap={6} justify="end" wrap>
          {outcome.renderActions(item, { size: 'small' })}
          <NotesButton item={item} onOpen={openNotes} />
        </Flex>
      ),
    },
  ];

  return (
    <ConfigProvider theme={COMPACT_THEME}>
      <div className="dash">
        <h1 className="dash__sr-only">{t('doctor.dashboard.title')}</h1>

        <div className="gradient-banner dash__banner">
          <Flex justify="space-between" align="center" gap={16} wrap className="dash__banner-body">
            <Flex align="center" gap={14} style={{ minWidth: 0 }}>
              <button
                type="button"
                onClick={() => navigate('/doctor/profile')}
                aria-label={t('common.nav.profile')}
                className="dash__banner-avatar"
              >
                <DoctorAvatar
                  person={user}
                  size={screens.sm ? 52 : 44}
                  style={{ border: '2px solid rgba(255,255,255,0.35)', background: 'rgba(255,255,255,0.2)' }}
                />
              </button>
              <div style={{ minWidth: 0 }}>
                <Typography.Title level={4} style={{ margin: 0 }}>{greeting}</Typography.Title>
                <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12.5 }}>
                  {now.locale(locale).format('dddd, D MMMM YYYY')}
                </Typography.Text>
                <Typography.Text type="secondary" style={{ display: 'block', marginTop: 4, fontSize: 12.5 }}>
                  {query.isLoading
                    ? t('common.states.loading')
                    : t('doctor.dashboard.pendingSummary', { count: Number(stats.pending) || 0 })}
                  {nextUp && (
                    <>
                      {' · '}
                      {t('doctor.dashboard.nextUp', { name: nextUp.name })}{' '}
                      <span className="text-ltr">{displayTime(nextUp.time)}</span>
                    </>
                  )}
                </Typography.Text>
              </div>
            </Flex>
            <Flex gap={8} wrap>
              <Button
                icon={<CalendarOutlined />}
                onClick={() => navigate('/doctor/appointments')}
                style={{ background: 'var(--app-bg-container)', color: token.colorPrimary, borderColor: 'transparent' }}
              >
                {t('doctor.dashboard.reviewRequests')}
              </Button>
              <Button ghost icon={<ScheduleOutlined />} onClick={() => navigate('/doctor/schedule')}>
                {t('doctor.dashboard.openSchedule')}
              </Button>
            </Flex>
          </Flex>
        </div>

        {query.isError && (
          <Alert
            type="error"
            showIcon
            className="dash__alert"
            title={t('doctor.dashboard.loadError')}
            description={getErrorMessage(query.error, '')}
            action={<Button size="small" onClick={() => query.refetch()}>{t('common.actions.retry')}</Button>}
          />
        )}
        {listQuery.isError && (
          <Alert
            type="warning"
            showIcon
            className="dash__alert"
            title={t('doctor.dashboard.insightsError')}
            description={getErrorMessage(listQuery.error, '')}
            action={<Button size="small" onClick={() => listQuery.refetch()}>{t('common.actions.retry')}</Button>}
          />
        )}

        <Row gutter={[12, 12]} className="dash__kpis">
          <Col xs={24} sm={12} xl={6}>
            <StatCard
              icon={<CalendarOutlined />}
              label={t('doctor.dashboard.todayAppointments')}
              value={stats.today ?? 0}
              hint={t('doctor.dashboard.todayHint')}
              loading={query.isLoading}
              onClick={() => navigate('/doctor/appointments')}
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <StatCard
              icon={<TeamOutlined />}
              label={t('doctor.dashboard.patientsServed')}
              value={stats.patients ?? 0}
              hint={t('doctor.dashboard.patientsHint')}
              color="var(--app-secondary)"
              loading={query.isLoading}
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <StatCard
              icon={<ClockCircleOutlined />}
              label={t('doctor.dashboard.pendingRequests')}
              value={stats.pending ?? 0}
              hint={t('doctor.dashboard.pendingHint')}
              color={token.colorWarning}
              loading={query.isLoading}
              onClick={() => navigate('/doctor/appointments')}
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <StatCard
              icon={<DollarOutlined />}
              label={t('doctor.dashboard.earningsMonth')}
              value={listQuery.isError ? '—' : formatCurrency(insights.earnings.thisMonth)}
              // Last month's total for context: a month-to-date percentage would read as a drop early in each month.
              hint={
                listQuery.isError
                  ? null
                  : insights.earnings.lastMonth > 0
                    ? t('doctor.dashboard.lastMonthAmount', { amount: formatCurrency(insights.earnings.lastMonth) })
                    : t('doctor.dashboard.lastMonthNone')
              }
              loading={listLoading}
              onClick={() => navigate('/doctor/earnings')}
            />
          </Col>
        </Row>

        <Row gutter={[12, 12]}>
          <Col xs={24} xl={16}>
            <DashboardCard
              title={t('doctor.dashboard.trendTitle')}
              subtitle={t('doctor.dashboard.trendSubtitle')}
              loading={listLoading}
              empty={!listLoading && monthsEmpty}
              emptyText={t('doctor.dashboard.noMonths')}
              fetching={listFetching}
              tableToggle
            >
              {(asTable) =>
                asTable ? monthTable : (
                  <>
                    <Legend items={trendSeries.map((s) => ({ ...s, value: monthTotals[s.key] }))} />
                    <ColumnChart data={monthData} series={trendSeries} label={t('doctor.dashboard.trendTitle')} height={170} />
                  </>
                )
              }
            </DashboardCard>
          </Col>

          <Col xs={24} xl={8}>
            <DashboardCard
              title={t('doctor.dashboard.outcomesTitle')}
              subtitle={t('doctor.dashboard.outcomesSubtitle')}
              loading={listLoading}
              empty={!listLoading && insights.total === 0}
              emptyText={t('doctor.dashboard.noAppointments')}
              fetching={listFetching}
            >
              <div className="dash__figure">
                <span className="dash__figure-value" data-testid="attendance-rate">{percent(insights.attendanceRate)}</span>
                <span className="dash__figure-label">{t('doctor.dashboard.attendanceRate')}</span>
              </div>
              <span className="dash__hint">{t('doctor.dashboard.attendanceHint')}</span>
              <SegmentedBar
                label={OUTCOMES.map((key) => `${outcomeLabel(key)} ${insights.outcomes[key]}`).join(', ')}
                parts={OUTCOMES.map((key) => ({ key, value: insights.outcomes[key], color: outcomeColor[key] }))}
              />
              <ul className="dash__breakdown">
                {OUTCOMES.map((key) => (
                  <li key={key} data-testid={`outcome-${key}`}>
                    <span className="dash__swatch" style={{ background: outcomeColor[key] }} />
                    <span>{outcomeLabel(key)}</span>
                    <span className="dash__breakdown-count">{insights.outcomes[key]}</span>
                    <span className="dash__breakdown-share">{percent(insights.outcomes[key] / insights.total)}</span>
                  </li>
                ))}
              </ul>
            </DashboardCard>
          </Col>

          <Col xs={24} xl={16}>
            <Card
              size="small"
              className="surface-card dash__card"
              title={
                <Flex align="center" gap={8} className="dash__card-title">
                  {t('doctor.dashboard.todaySchedule')}
                  {!query.isLoading && <span className="dash__count">{schedule.length}</span>}
                </Flex>
              }
              extra={
                <Button type="link" size="small" onClick={() => navigate('/doctor/appointments')} style={{ paddingInline: 0 }}>
                  {t('common.actions.viewAll')}
                </Button>
              }
            >
              {query.isLoading ? (
                <Skeleton active paragraph={{ rows: 4 }} title={false} />
              ) : schedule.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('doctor.dashboard.noToday')} className="dash__empty">
                  <Button size="small" onClick={() => navigate('/doctor/schedule')} icon={<ScheduleOutlined />}>
                    {t('doctor.dashboard.openSchedule')}
                  </Button>
                </Empty>
              ) : screens.md ? (
                <Table rowKey="id" columns={columns} dataSource={schedule} pagination={false} scroll={{ x: 760 }} size="small" className="dash__table" />
              ) : (
                <Flex vertical gap={8}>
                  {schedule.map((item) => (
                    <div key={item.id} className="dash__visit">
                      <Flex justify="space-between" align="start" gap={8}>
                        <div style={{ minWidth: 0 }}>
                          <Flex align="center" gap={6} wrap>
                            <Typography.Text strong>{item.name}</Typography.Text>
                            {item.walkIn && <WalkInTag />}
                            <NoShowFlag count={item.noShowCount} repeat={item.repeatNoShow} lastAt={item.lastNoShowAt} />
                          </Flex>
                          <Typography.Text type="secondary" className="text-ltr" style={{ fontSize: 12 }}>
                            {displayTime(item.time)}
                          </Typography.Text>
                        </div>
                        <StatusTag status={item.status} />
                      </Flex>
                      {item.reason && <Typography.Paragraph className="dash__visit-reason">{item.reason}</Typography.Paragraph>}
                      <Flex vertical gap={6}>
                        {outcome.renderActions(item, { block: true, size: 'small' })}
                        <NotesButton item={item} onOpen={openNotes} block />
                      </Flex>
                    </div>
                  ))}
                </Flex>
              )}
            </Card>
          </Col>

          <Col xs={24} xl={8}>
            <Flex vertical gap={12} className="dash__stack-col">
              <DashboardCard title={t('doctor.dashboard.attentionTitle')} loading={query.isLoading || listLoading}>
                {attention.length === 0 ? (
                  <Flex align="center" gap={8} className="dash__caught-up">
                    <CheckCircleOutlined style={{ color: token.colorSuccess }} />
                    {t('doctor.dashboard.allCaughtUp')}
                  </Flex>
                ) : (
                  <ul className="dash__attn">
                    {attention.map((item) => (
                      <li key={item.key}>
                        <button
                          type="button"
                          className="dash__attn-row"
                          style={{ '--tone': item.color }}
                          onClick={() => navigate(item.to)}
                        >
                          <span className="dash__attn-icon">{item.icon}</span>
                          <span>{item.label}</span>
                          <span className="dash__attn-count">{item.count}</span>
                          <RightOutlined className="dash__attn-chevron" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </DashboardCard>

              <DashboardCard
                title={t('doctor.dashboard.weekTitle')}
                subtitle={t('doctor.dashboard.weekSubtitle')}
                loading={listLoading}
                empty={!listLoading && weekEmpty}
                emptyText={t('doctor.dashboard.weekEmpty')}
                fetching={listFetching}
                tableToggle
              >
                {(asTable) =>
                  asTable
                    ? smallTable(
                        [
                          { title: t('doctor.dashboard.day'), dataIndex: 'label' },
                          { title: t('doctor.common.status'), dataIndex: 'note' },
                          { title: t('doctor.dashboard.appointmentsCol'), dataIndex: 'count', align: 'end' },
                        ],
                        weekData.map((d) => ({ key: d.key, label: d.label, note: d.note, count: d.values.booked }))
                      )
                    : (
                      <ColumnChart
                        data={weekData}
                        series={[{ key: 'booked', label: outcomeLabel('booked'), color: outcomeColor.booked }]}
                        label={t('doctor.dashboard.weekTitle')}
                        height={120}
                      />
                    )
                }
              </DashboardCard>
            </Flex>
          </Col>

          <Col xs={24} md={12} xl={8}>
            <DashboardCard
              title={t('doctor.dashboard.earningsTitle')}
              subtitle={t('doctor.dashboard.earningsSubtitle')}
              extra={
                <Button type="link" size="small" onClick={() => navigate('/doctor/earnings')} style={{ paddingInline: 4 }}>
                  {t('doctor.dashboard.viewEarnings')}
                </Button>
              }
              loading={listLoading}
              empty={!listLoading && insights.earnings.sixMonths === 0}
              emptyText={t('doctor.dashboard.noEarnings')}
              fetching={listFetching}
              tableToggle
            >
              {(asTable) => (
                <>
                  <Flex justify="space-between" align="end" gap={8} wrap className="dash__earnings-head">
                    <div>
                      <span className="dash__figure-label">{t('doctor.earnings.thisMonth')}</span>
                      <div className="dash__figure-value dash__figure-value--sm">{formatCurrency(insights.earnings.thisMonth)}</div>
                    </div>
                    <div className="dash__earnings-total">
                      <span className="dash__figure-label">{t('doctor.dashboard.earningsSixMonths')}</span>
                      <strong>{formatCurrency(insights.earnings.sixMonths)}</strong>
                    </div>
                  </Flex>
                  {asTable
                    ? smallTable(
                        [
                          { title: t('doctor.dashboard.month'), dataIndex: 'label' },
                          { title: t('doctor.earnings.amount'), dataIndex: 'amount', align: 'end', render: formatCurrency },
                        ],
                        earningsData.map((d) => ({ key: d.key, label: d.label, amount: d.values.earnings }))
                      )
                    : (
                      <ColumnChart
                        data={earningsData}
                        series={[{ key: 'earnings', label: t('doctor.earnings.amount'), color: 'var(--app-primary)' }]}
                        label={t('doctor.dashboard.earningsTitle')}
                        height={140}
                        integer={false}
                        formatValue={formatCurrency}
                        formatTick={(v) => compactNumber.format(v)}
                        formatCap={(v) => compactNumber.format(v)}
                        showCap={(item, total) => item.current || total === topEarnings}
                      />
                    )}
                </>
              )}
            </DashboardCard>
          </Col>

          <Col xs={24} md={12} xl={8}>
            <DashboardCard
              title={t('doctor.dashboard.patientsTitle')}
              loading={listLoading}
              empty={!listLoading && insights.total === 0}
              emptyText={t('doctor.dashboard.noAppointments')}
              fetching={listFetching}
              tableToggle
            >
              {(asTable) => (
                <>
                  <div className="dash__figures">
                    <div>
                      <span className="dash__figure-value dash__figure-value--sm" data-testid="patients-seen">{insights.patients.seen}</span>
                      <span className="dash__figure-label">{t('doctor.dashboard.patientsSeen')}</span>
                      <span className="dash__hint">{t('doctor.dashboard.patientsSeenHint')}</span>
                    </div>
                    <div>
                      <span className="dash__figure-value dash__figure-value--sm" data-testid="patients-new">{insights.patients.newThisMonth}</span>
                      <span className="dash__figure-label">{t('doctor.dashboard.newThisMonth')}</span>
                      <span className="dash__hint">{t('doctor.dashboard.newThisMonthHint')}</span>
                    </div>
                  </div>
                  <div className="dash__meter-row">
                    <Flex justify="space-between" align="baseline" gap={8}>
                      <span className="dash__figure-label">{t('doctor.dashboard.returning')}</span>
                      <strong>{percent(insights.patients.returningRate)}</strong>
                    </Flex>
                    <Meter value={insights.patients.returningRate} label={t('doctor.dashboard.returning')} />
                    <span className="dash__hint">
                      {t('doctor.dashboard.returningHint', { returning: insights.patients.returning, seen: insights.patients.seen })}
                    </span>
                  </div>
                  <div className="dash__subhead">
                    {t('doctor.dashboard.busiestDays')}
                    <span className="dash__hint">{t('doctor.dashboard.busiestHint')}</span>
                  </div>
                  {asTable
                    ? smallTable(
                        [
                          { title: t('doctor.dashboard.day'), dataIndex: 'label' },
                          { title: t('doctor.dashboard.appointmentsCol'), dataIndex: 'count', align: 'end' },
                        ],
                        weekdayData.map((d) => ({ key: d.key, label: d.label, count: d.values.count }))
                      )
                    : (
                      <ColumnChart
                        data={weekdayData}
                        series={weekdaySeries}
                        label={t('doctor.dashboard.busiestDays')}
                        height={96}
                        showCap={(item) => item.busiest}
                      />
                    )}
                </>
              )}
            </DashboardCard>
          </Col>

          <Col xs={24} xl={8}>
            <DoctorRatingPanel doctorId={user?.id} size="small" />
          </Col>
        </Row>

        <PatientNotesModal
          appointment={notesTarget}
          open={notesOpen}
          onClose={() => setNotesOpen(false)}
          afterClose={() => setNotesTarget(null)}
        />
        {outcome.modal}
      </div>
    </ConfigProvider>
  );
}
