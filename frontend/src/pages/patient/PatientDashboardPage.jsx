import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Col, ConfigProvider, Empty, Flex, Grid, Modal, Row, Skeleton, Table, Typography, theme } from 'antd';
import {
  CalendarOutlined, CheckCircleOutlined, ClockCircleOutlined, CloseCircleOutlined, CreditCardOutlined, FieldTimeOutlined,
  HistoryOutlined, PlusOutlined, ReloadOutlined, RightOutlined, ShopOutlined, SmileOutlined, UnorderedListOutlined,
  UserOutlined, WarningFilled, WarningOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAuth } from '../../contexts/authContext';
import DoctorAvatar from '../../components/common/DoctorAvatar';
import StatCard from '../../components/common/StatCard';
import StatusTag from '../../components/common/StatusTag';
import DateTile from '../../components/patient/DateTile';
import OutstandingList from '../../components/patient/OutstandingList';
import { AppointmentStatusTag } from '../../components/patient/NoShowFlag';
import { appointmentDay, personFromName, statusKey } from '../../components/patient/appointmentRules';
import { buildPatientStats, OUTCOMES, outcomeOf } from '../../components/patient/patientDashboardStats';
import { usePatientFormat } from '../../components/patient/usePatientFormat';
import DashboardCard from '../../components/doctor/dashboard/DashboardCard';
import ColumnChart from '../../components/doctor/dashboard/ColumnChart';
import { SegmentedBar } from '../../components/doctor/dashboard/Bars';
import { getErrorMessage } from '../../services/api';
import { patientApi, patientKeys } from '../../services/patient';
import { formatCurrency, formatTime, fullName } from '../../utils/format';
import { COMPACT_THEME } from '../../theme/compactTheme';
import '../../components/doctor/doctorDashboard.css';
import '../../components/patient/patient.css';
import '../../components/patient/patientDashboard.css';

const PREVIEW_COUNT = 3;
const LATER_COUNT = 2;
// Same threshold as the backend (lib/noShows.js): two or more no-shows is a repeat no-show.
const REPEAT_NO_SHOW = 2;
const percent = (ratio) => (ratio == null || Number.isNaN(ratio) ? '—' : `${Math.round(ratio * 100)}%`);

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

// "Today", "Tomorrow" or "In 5 days" for a visit ahead.
function VisitCountdown({ date, today }) {
  const { t } = useTranslation();
  const days = dayjs(appointmentDay(date)).diff(dayjs(today), 'day');
  if (!Number.isFinite(days) || days < 0) return null;
  const label =
    days === 0 ? t('patient.common.today') : days === 1 ? t('patient.common.tomorrow') : t('patient.outstanding.visitIn', { count: days });
  return (
    <span className="pdash__chip">
      <FieldTimeOutlined />
      {label}
    </span>
  );
}

// The next visit in full, then the one or two after it.
function NextAppointment({ next, later, today, onManage, onBook }) {
  const { t } = useTranslation();
  const f = usePatientFormat();

  if (!next) {
    return (
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('patient.dashboard.next.empty')} className="dash__empty">
        <Button type="primary" icon={<PlusOutlined />} onClick={onBook}>
          {t('patient.dashboard.next.bookNow')}
        </Button>
      </Empty>
    );
  }

  return (
    <div className="pdash-next">
      <div className="pdash-next__main">
        <DateTile date={next.date} tone="solid" />
        <div className="pdash-next__body">
          <div className="pdash__who">
            <DoctorAvatar person={personFromName(next.doctorName)} src={next.profilePhoto} size={36} />
            <div className="pdash__who-text">
              <span className="pdash__name truncate"><bdi>{next.doctorName}</bdi></span>
              <span className="pdash__sub truncate"><bdi>{next.specialisation}</bdi></span>
            </div>
          </div>
          <div className="pdash-next__meta">
            <span className="icon-text"><CalendarOutlined />{f.day(next.date, 'dddd, D MMMM YYYY')}</span>
            <span className="icon-text"><ClockCircleOutlined /><span dir="ltr">{formatTime(next.time)}</span></span>
          </div>
          <Flex wrap align="center" gap={6}>
            <StatusTag status={next.status} />
            <VisitCountdown date={next.date} today={today} />
          </Flex>
        </div>
      </div>

      {['PENDING', 'CONFIRMED'].includes(statusKey(next.status)) && (
        <div className="pdash-next__pay">
          <ShopOutlined />
          {t('patient.dashboard.next.payAtClinic')}
        </div>
      )}
      <Button type="primary" ghost block onClick={onManage}>
        {t('patient.dashboard.next.manage')}
      </Button>

      {later.length > 0 && (
        <div className="pdash-later">
          <div className="dash__subhead">{t('patient.dashboard.next.comingUp')}</div>
          <ul className="pdash-later__list">
            {later.map((appt) => (
              <li key={appt.id} className="pdash-later__row" data-testid={`later-${appt.id}`}>
                <DateTile date={appt.date} />
                <div className="pdash__who-text">
                  <span className="pdash__name truncate"><bdi>{appt.doctorName}</bdi></span>
                  <span className="pdash__sub">
                    {f.day(appt.date, 'ddd, D MMM')} · <span dir="ltr">{formatTime(appt.time)}</span>
                  </span>
                </div>
                <StatusTag status={appt.status} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// Doctors seen in completed visits, most visits first; each row opens the doctor's profile (to book again).
function CareTeam({ doctors, onOpen }) {
  const { t } = useTranslation();
  const f = usePatientFormat();
  const most = Math.max(1, ...doctors.map((d) => d.visits));

  return (
    <ul className="pdash-team">
      {doctors.map((d) => {
        const content = (
          <>
            <DoctorAvatar person={personFromName(d.doctorName)} src={d.profilePhoto} size={32} />
            <div className="pdash-team__main">
              <div className="pdash-team__top">
                <span className="pdash__name truncate"><bdi>{d.doctorName}</bdi></span>
                <span className="pdash-team__visits">{t('patient.dashboard.team.visits', { count: d.visits })}</span>
              </div>
              <span className="pdash-team__bar" aria-hidden="true">
                <span style={{ width: `${Math.round((d.visits / most) * 100)}%` }} />
              </span>
              <span className="pdash__sub truncate">
                {d.specialisation && <><bdi>{d.specialisation}</bdi> · </>}
                {t('patient.dashboard.team.last', { date: f.day(d.last.date, 'D MMM YYYY') })}
              </span>
            </div>
            {d.doctorId != null && <RightOutlined className="pdash-team__chevron" />}
          </>
        );
        return (
          <li key={d.key} data-testid={`team-${d.key}`}>
            {d.doctorId != null ? (
              <button
                type="button"
                className="pdash-team__row"
                title={t('patient.dashboard.team.open', { name: d.doctorName })}
                onClick={() => onOpen(d.doctorId)}
              >
                {content}
              </button>
            ) : (
              <div className="pdash-team__row">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// Latest past or closed appointments, newest first.
function ActivityList({ items, tones }) {
  const { t } = useTranslation();
  const f = usePatientFormat();
  const icons = {
    completed: <CheckCircleOutlined />,
    booked: <ClockCircleOutlined />,
    noShow: <WarningOutlined />,
    cancelled: <CloseCircleOutlined />,
  };

  return (
    <ul className="pdash-activity">
      {items.map((appt) => {
        const outcome = outcomeOf(appt);
        const paid = statusKey(appt.payment?.status) === 'SUCCESS';
        return (
          <li key={appt.id} className="pdash-activity__row" data-testid={`activity-${appt.id}`}>
            <span className="pdash-activity__icon" style={{ '--tone': tones[outcome] }} aria-hidden="true">
              {icons[outcome]}
            </span>
            <div className="pdash-activity__main">
              <div className="pdash-activity__title">
                <span className="pdash__name truncate"><bdi>{appt.doctorName}</bdi></span>
                <AppointmentStatusTag appointment={appt} />
              </div>
              <span className="pdash__sub">
                {appt.specialisation && <><bdi>{appt.specialisation}</bdi> · </>}
                {f.day(appt.date, 'D MMM YYYY')} · <span dir="ltr">{formatTime(appt.time)}</span>
              </span>
              {appt.reason && (
                <span className="pdash-activity__reason truncate">
                  {t('patient.common.reason')}: <bdi>{appt.reason}</bdi>
                </span>
              )}
            </div>
            {paid && (
              <span className="pdash-activity__amount">
                {t('patient.dashboard.recent.paid', { amount: formatCurrency(appt.payment.amount) })}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function PatientDashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const f = usePatientFormat();
  const [dueOpen, setDueOpen] = useState(false);

  const dashboardQuery = useQuery({
    queryKey: patientKeys.dashboard(),
    queryFn: patientApi.dashboard,
    refetchOnMount: 'always',
  });
  const outstandingQuery = useQuery({
    queryKey: patientKeys.outstanding(),
    queryFn: patientApi.outstanding,
    refetchOnMount: 'always',
  });
  // The full appointment list feeds the charts, the care summary and the activity (shared with My appointments).
  const listQuery = useQuery({
    queryKey: patientKeys.appointments(),
    queryFn: patientApi.myAppointments,
  });

  const loading = dashboardQuery.isPending;
  const data = dashboardQuery.data?.data;
  const stats = data?.stats ?? { upcoming: 0, completed: 0, cancelled: 0 };
  const next = data?.nextAppointment ?? null;

  const dayKey = dayjs().format('YYYY-MM-DD');
  const appointments = listQuery.data?.appointments;
  const insights = useMemo(
    () => buildPatientStats(Array.isArray(appointments) ? appointments : [], dayjs(dayKey)),
    [appointments, dayKey]
  );
  const listLoading = listQuery.isLoading;
  const listFetching = listQuery.isFetching && !listQuery.isLoading;
  const listEmptyText = (text) => (listQuery.isError ? t('patient.dashboard.insightsError') : text);
  const noShowCount = insights.outcomes.noShow;
  const later = insights.upcoming.filter((appt) => appt.id !== next?.id).slice(0, LATER_COUNT);

  // Confirmed visits and the consultation fees to pay at the clinic at each visit (nothing is paid online).
  const outstanding = Number(outstandingQuery.data?.totalOutstanding) || 0;
  const unpaid = outstandingQuery.data?.unpaidAppointments ?? [];
  const hasOutstanding = outstanding > 0;

  const patientName = fullName(user) || t('patient.dashboard.defaultName');

  // Chart colours: the brand's primary and secondary from Settings; red only for no-shows, grey for cancelled.
  const outcomeColor = {
    completed: 'var(--app-primary)',
    booked: 'var(--app-secondary)',
    noShow: token.colorError,
    cancelled: token.colorTextQuaternary,
  };
  // Icons need more contrast than a bar, so cancelled uses a darker grey there.
  const iconTone = { ...outcomeColor, cancelled: token.colorTextTertiary };
  const outcomeLabel = (key) => t(`patient.dashboard.series.${key}`);

  // Appointments per month (cancelled visits are listed in the tooltip and the table, not stacked).
  const trendSeries = ['completed', 'booked', 'noShow'].map((key) => ({ key, label: outcomeLabel(key), color: outcomeColor[key] }));
  const monthLabel = (key, pattern) => f.day(`${key}-01`, pattern);
  const monthData = insights.months.map((m) => ({
    key: m.key,
    label: monthLabel(m.key, 'MMMM YYYY'),
    short: monthLabel(m.key, 'MMM'),
    current: m.key === dayKey.slice(0, 7),
    values: { completed: m.completed, booked: m.booked, noShow: m.noShow },
    note: t('patient.dashboard.trend.cancelledCount', { count: m.cancelled }),
  }));
  const monthTotals = Object.fromEntries(OUTCOMES.map((key) => [key, insights.months.reduce((sum, m) => sum + m[key], 0)]));
  const monthsEmpty = monthTotals.completed + monthTotals.booked + monthTotals.noShow === 0;
  const monthTable = (
    <Table
      size="small"
      className="dash__table"
      rowKey="key"
      pagination={false}
      columns={[
        { title: t('patient.dashboard.trend.month'), dataIndex: 'label' },
        ...OUTCOMES.map((key) => ({ title: outcomeLabel(key), dataIndex: key, align: 'end' })),
        { title: t('patient.dashboard.trend.total'), dataIndex: 'total', align: 'end' },
      ]}
      dataSource={insights.months.map((m) => ({
        ...m,
        label: monthLabel(m.key, 'MMMM YYYY'),
        total: OUTCOMES.reduce((sum, key) => sum + m[key], 0),
      }))}
    />
  );

  return (
    <ConfigProvider theme={COMPACT_THEME}>
      <div className="dash pdash">
        <h1 className="dash__sr-only">{t('patient.dashboard.title')}</h1>

        <div className="gradient-banner dash__banner">
          <Flex justify="space-between" align="center" gap={16} wrap className="dash__banner-body">
            <Flex align="center" gap={14} style={{ minWidth: 0 }}>
              <button
                type="button"
                onClick={() => navigate('/patient/profile')}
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
                <Typography.Title level={4} style={{ margin: 0 }}>
                  {t('patient.dashboard.welcome', { name: patientName })}
                </Typography.Title>
                <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12.5 }}>
                  {f.moment(new Date(), 'dddd, D MMMM YYYY')}
                </Typography.Text>
                <Typography.Text type="secondary" className="pdash__lead">
                  {next
                    ? t('patient.dashboard.nextVisitLead', {
                        doctor: next.doctorName,
                        date: f.day(next.date, 'dddd, D MMMM'),
                        time: formatTime(next.time),
                      })
                    : t('patient.dashboard.noVisitLead')}
                </Typography.Text>
              </div>
            </Flex>
            <Flex gap={8} wrap>
              <Button
                icon={<PlusOutlined />}
                onClick={() => navigate('/doctors')}
                style={{ background: 'var(--app-bg-container)', color: token.colorPrimary, borderColor: 'transparent' }}
              >
                {t('patient.dashboard.bookAppointment')}
              </Button>
              <Button ghost icon={<CalendarOutlined />} onClick={() => navigate('/my-appointments')}>
                {t('patient.dashboard.myAppointments')}
              </Button>
            </Flex>
          </Flex>
        </div>

        {noShowCount > 0 && (
          <Alert
            type="error"
            showIcon
            icon={<WarningFilled />}
            className="dash__alert"
            data-testid="no-show-summary"
            title={t('patient.noShow.summary', { count: noShowCount })}
            description={noShowCount >= REPEAT_NO_SHOW ? t('patient.noShow.repeatWarning') : t('patient.noShow.summaryHint')}
            action={
              <Button size="small" danger onClick={() => navigate('/patient/appointment-history')}>
                {t('patient.noShow.viewHistory')}
              </Button>
            }
          />
        )}

        {dashboardQuery.isError && (
          <Alert
            type="error"
            showIcon
            className="dash__alert"
            title={t('patient.dashboard.loadError')}
            description={getErrorMessage(dashboardQuery.error)}
            action={
              <Button size="small" icon={<ReloadOutlined />} onClick={() => dashboardQuery.refetch()}>
                {t('common.actions.retry')}
              </Button>
            }
          />
        )}
        {listQuery.isError && (
          <Alert
            type="warning"
            showIcon
            className="dash__alert"
            title={t('patient.dashboard.insightsError')}
            description={getErrorMessage(listQuery.error, '')}
            action={
              <Button size="small" icon={<ReloadOutlined />} onClick={() => listQuery.refetch()}>
                {t('common.actions.retry')}
              </Button>
            }
          />
        )}

        <Row gutter={[12, 12]} className="dash__kpis">
          <Col xs={12} xl={6}>
            <StatCard
              icon={<CalendarOutlined />}
              label={t('patient.dashboard.stats.upcoming')}
              value={stats.upcoming}
              hint={
                loading
                  ? undefined
                  : next
                    ? t('patient.dashboard.stats.nextOn', { date: f.day(next.date, 'ddd, D MMM') })
                    : t('patient.dashboard.stats.nothingBooked')
              }
              color="var(--app-secondary)"
              loading={loading}
              onClick={() => navigate('/my-appointments')}
            />
          </Col>
          <Col xs={12} xl={6}>
            <StatCard
              icon={<CheckCircleOutlined />}
              label={t('patient.dashboard.stats.completed')}
              value={stats.completed}
              hint={
                insights.lastVisit
                  ? t('patient.dashboard.stats.lastVisit', { date: f.day(insights.lastVisit.date, 'D MMM YYYY') })
                  : listQuery.isSuccess
                    ? t('patient.dashboard.stats.noVisitsYet')
                    : undefined
              }
              loading={loading}
              onClick={() => navigate('/my-appointments')}
            />
          </Col>
          <Col xs={12} xl={6}>
            <StatCard
              icon={<CloseCircleOutlined />}
              label={t('patient.dashboard.stats.cancelled')}
              value={stats.cancelled}
              hint={t('patient.dashboard.stats.cancelledHint')}
              color={token.colorTextTertiary}
              loading={loading}
              onClick={() => navigate('/my-appointments')}
            />
          </Col>
          <Col xs={12} xl={6}>
            <StatCard
              icon={<ShopOutlined />}
              label={t('patient.dashboard.stats.dueAtClinic')}
              value={formatCurrency(outstanding)}
              hint={
                outstandingQuery.isSuccess
                  ? unpaid.length
                    ? t('patient.dashboard.stats.dueVisits', { count: unpaid.length })
                    : t('patient.dashboard.stats.nothingDue')
                  : undefined
              }
              color={hasOutstanding ? token.colorInfo : token.colorTextSecondary}
              loading={outstandingQuery.isPending}
              onClick={() => setDueOpen(true)}
            />
          </Col>
        </Row>

        <Row gutter={[12, 12]} className="pdash__row">
          <Col xs={24} lg={10} xl={9}>
            <DashboardCard
              title={t('patient.dashboard.next.title')}
              loading={loading}
              extra={
                <Button type="link" size="small" onClick={() => navigate('/my-appointments')}>
                  {t('common.actions.viewAll')}
                </Button>
              }
            >
              <NextAppointment
                next={next}
                later={later}
                today={dayKey}
                onManage={() => navigate('/my-appointments')}
                onBook={() => navigate('/doctors')}
              />
            </DashboardCard>
          </Col>

          <Col xs={24} lg={14} xl={15}>
            <DashboardCard
              className="pdash__trend"
              title={t('patient.dashboard.trend.title')}
              subtitle={t('patient.dashboard.trend.subtitle')}
              loading={listLoading}
              empty={!listLoading && (listQuery.isError || monthsEmpty)}
              emptyText={listEmptyText(t('patient.dashboard.trend.empty'))}
              fetching={listFetching}
              tableToggle
            >
              {(asTable) =>
                asTable ? monthTable : (
                  <>
                    <Legend items={trendSeries.map((s) => ({ ...s, value: monthTotals[s.key] }))} />
                    <ColumnChart data={monthData} series={trendSeries} label={t('patient.dashboard.trend.title')} height={150} />
                  </>
                )
              }
            </DashboardCard>
          </Col>
        </Row>

        <Row gutter={[12, 12]} className="pdash__row">
          <Col xs={24} md={12} xl={8}>
            <DashboardCard
              title={t('patient.dashboard.summary.title')}
              subtitle={t('patient.dashboard.summary.subtitle')}
              loading={listLoading}
              empty={!listLoading && (listQuery.isError || insights.total === 0)}
              emptyText={listEmptyText(t('patient.dashboard.summary.empty'))}
              fetching={listFetching}
            >
              <div className="dash__figure">
                <span className="dash__figure-value" data-testid="attendance-rate">{percent(insights.attendanceRate)}</span>
                <span className="dash__figure-label">{t('patient.dashboard.summary.attendance')}</span>
              </div>
              <span className="dash__hint">{t('patient.dashboard.summary.attendanceHint')}</span>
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

          <Col xs={24} md={12} xl={8}>
            <DashboardCard
              title={t('patient.dashboard.team.title')}
              subtitle={t('patient.dashboard.team.subtitle')}
              extra={insights.doctorsSeen > 0 && <span className="dash__count">{insights.doctorsSeen}</span>}
              loading={listLoading}
              empty={!listLoading && (listQuery.isError || insights.careTeam.length === 0)}
              emptyText={listEmptyText(t('patient.dashboard.team.empty'))}
              fetching={listFetching}
            >
              <CareTeam doctors={insights.careTeam} onOpen={(id) => navigate(`/doctors/${id}`)} />
            </DashboardCard>
          </Col>

          <Col xs={24} xl={8}>
            <DashboardCard title={t('patient.dashboard.quick.title')}>
              <div className="quick-actions">
                <Button type="primary" className="quick-action" icon={<PlusOutlined />} onClick={() => navigate('/doctors')}>
                  {t('patient.dashboard.quick.book')}
                </Button>
                <Button className="quick-action" icon={<UnorderedListOutlined />} onClick={() => navigate('/my-appointments')}>
                  {t('patient.dashboard.quick.allAppointments')}
                </Button>
                <Button className="quick-action" icon={<HistoryOutlined />} onClick={() => navigate('/patient/appointment-history')}>
                  {t('patient.dashboard.quick.history')}
                </Button>
                <Button className="quick-action" icon={<CreditCardOutlined />} onClick={() => navigate('/patient/billing')}>
                  {t('patient.dashboard.quick.billing')}
                </Button>
                <Button className="quick-action" icon={<UserOutlined />} onClick={() => navigate('/patient/profile')}>
                  {t('patient.dashboard.quick.profile')}
                </Button>
              </div>
            </DashboardCard>
          </Col>
        </Row>

        <Row gutter={[12, 12]}>
          <Col xs={24} lg={14} xl={15}>
            <DashboardCard
              title={t('patient.dashboard.recent.title')}
              subtitle={t('patient.dashboard.recent.subtitle')}
              extra={
                <Button type="link" size="small" onClick={() => navigate('/patient/appointment-history')}>
                  {t('common.actions.viewAll')}
                </Button>
              }
              loading={listLoading}
              empty={!listLoading && insights.recent.length === 0}
              emptyText={listEmptyText(t('patient.dashboard.recent.empty'))}
              fetching={listFetching}
            >
              <ActivityList items={insights.recent} tones={iconTone} />
            </DashboardCard>
          </Col>

          <Col xs={24} lg={10} xl={9}>
            <DashboardCard
              title={t('patient.outstanding.title')}
              subtitle={hasOutstanding ? t('patient.outstanding.hint') : undefined}
              extra={hasOutstanding && <span className="pdash__due-total">{formatCurrency(outstanding)}</span>}
            >
              {outstandingQuery.isPending ? (
                <Skeleton active paragraph={{ rows: 3 }} title={false} />
              ) : outstandingQuery.isError ? (
                <Alert
                  type="error"
                  showIcon
                  title={t('patient.outstanding.loadError')}
                  action={
                    <Button size="small" icon={<ReloadOutlined />} onClick={() => outstandingQuery.refetch()}>
                      {t('common.actions.retry')}
                    </Button>
                  }
                />
              ) : unpaid.length === 0 ? (
                <Empty
                  image={<SmileOutlined className="pdash__smile" />}
                  styles={{ image: { height: 36, marginBottom: 6 } }}
                  className="dash__empty"
                  description={
                    <Flex vertical>
                      <Typography.Text strong>{t('patient.outstanding.empty')}</Typography.Text>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('patient.outstanding.emptyHint')}</Typography.Text>
                    </Flex>
                  }
                />
              ) : (
                <Flex vertical gap={8}>
                  <OutstandingList items={unpaid.slice(0, PREVIEW_COUNT)} />
                  {unpaid.length > PREVIEW_COUNT && (
                    <Button block onClick={() => setDueOpen(true)}>
                      {t('patient.outstanding.viewAll', { count: unpaid.length })}
                    </Button>
                  )}
                </Flex>
              )}
            </DashboardCard>
          </Col>
        </Row>

        <Modal
          open={dueOpen}
          onCancel={() => setDueOpen(false)}
          width={520}
          centered
          className="pdash-due-modal"
          title={
            <div>
              <Typography.Title level={5} style={{ margin: 0 }}>{t('patient.outstanding.title')}</Typography.Title>
              <Typography.Text type="secondary" style={{ fontWeight: 400, fontSize: 12.5 }}>
                {t('patient.outstanding.total', { amount: formatCurrency(outstanding) })}
              </Typography.Text>
            </div>
          }
          footer={<Button block onClick={() => setDueOpen(false)}>{t('common.actions.close')}</Button>}
        >
          {unpaid.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('patient.outstanding.empty')} />
          ) : (
            <Flex vertical gap={10}>
              <Typography.Text type="secondary" style={{ fontSize: 12.5 }}>
                <ShopOutlined /> {t('patient.outstanding.hint')}
              </Typography.Text>
              <div style={{ maxHeight: '60vh', overflowY: 'auto', paddingBlock: 4 }}>
                <OutstandingList items={unpaid} />
              </div>
            </Flex>
          )}
        </Modal>
      </div>
    </ConfigProvider>
  );
}
