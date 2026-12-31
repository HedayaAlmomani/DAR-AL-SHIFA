import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Avatar, Button, Card, Col, Empty, Flex, Grid, Row, Skeleton, Table, Tag, Typography, theme } from 'antd';
import {
  CalendarOutlined, ClockCircleOutlined, DashboardOutlined, FileTextOutlined, PlusOutlined, ScheduleOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusTag from '../../components/common/StatusTag';
import DoctorAvatar from '../../components/common/DoctorAvatar';
import DoctorRatingPanel from '../../components/doctor/DoctorRatingPanel';
import PatientNotesModal from '../../components/doctor/PatientNotesModal';
import NoShowFlag from '../../components/doctor/NoShowFlag';
import { useVisitOutcome } from '../../components/doctor/useVisitOutcome';
import { displayTime, nameInitials, timeToMinutes } from '../../components/doctor/doctorUtils';
import { useDayFormat } from '../../components/doctor/useDayFormat';
import { doctorPortalApi, doctorPortalKeys } from '../../services/doctorPortal';
import { getErrorMessage } from '../../services/api';
import { useAuth } from '../../contexts/authContext';
import { fullName } from '../../utils/format';

const DONE = ['COMPLETED', 'CANCELLED', 'MISSED'];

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

  const columns = [
    {
      title: t('doctor.common.time'),
      dataIndex: 'time',
      width: 120,
      render: (time) => <Typography.Text strong className="text-ltr">{displayTime(time)}</Typography.Text>,
    },
    {
      title: t('doctor.common.patient'),
      dataIndex: 'name',
      render: (value, item) => (
        <Flex align="center" gap={10}>
          <Avatar size={34} style={{ background: 'var(--app-primary-bg)', color: 'var(--app-primary)', fontWeight: 600, flexShrink: 0 }}>
            {nameInitials(value)}
          </Avatar>
          <Flex vertical gap={2} align="start" style={{ minWidth: 0 }}>
            <Typography.Text strong>{value}</Typography.Text>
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
      width: 130,
      render: (status) => <StatusTag status={status} />,
    },
    {
      title: t('doctor.common.actions'),
      key: 'actions',
      align: 'end',
      width: 330,
      render: (_, item) => (
        <Flex gap={8} justify="end" wrap>
          {outcome.renderActions(item, { size: 'small' })}
          <NotesButton item={item} onOpen={openNotes} />
        </Flex>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        icon={<DashboardOutlined />}
        title={t('doctor.dashboard.title')}
        subtitle={t('doctor.dashboard.subtitle')}
      />

      <div className="gradient-banner" style={{ marginBottom: 24 }}>
        <Flex justify="space-between" align="center" gap={20} wrap style={{ position: 'relative', zIndex: 1 }}>
          <Flex align="center" gap={16} style={{ minWidth: 0 }}>
            <button
              type="button"
              onClick={() => navigate('/doctor/profile')}
              aria-label={t('common.nav.profile')}
              style={{ background: 'none', border: 0, padding: 0, borderRadius: '50%', cursor: 'pointer', flexShrink: 0 }}
            >
              <DoctorAvatar
                person={user}
                size={screens.sm ? 68 : 52}
                style={{ border: '3px solid rgba(255,255,255,0.35)', background: 'rgba(255,255,255,0.2)' }}
              />
            </button>
            <div style={{ minWidth: 0 }}>
              <Typography.Title level={3} style={{ margin: 0 }}>{greeting}</Typography.Title>
              <Typography.Text type="secondary" style={{ display: 'block' }}>
                {now.locale(locale).format('dddd, D MMMM YYYY')}
              </Typography.Text>
              <Typography.Text type="secondary" style={{ display: 'block', marginTop: 6 }}>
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
            <Button
              ghost
              icon={<ScheduleOutlined />}
              onClick={() => navigate('/doctor/schedule')}
            >
              {t('doctor.dashboard.openSchedule')}
            </Button>
          </Flex>
        </Flex>
      </div>

      {query.isError && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 20 }}
          title={t('doctor.dashboard.loadError')}
          description={getErrorMessage(query.error, '')}
          action={<Button size="small" onClick={() => query.refetch()}>{t('common.actions.retry')}</Button>}
        />
      )}

      <Row gutter={[20, 20]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={12} lg={8}>
          <StatCard
            icon={<CalendarOutlined />}
            label={t('doctor.dashboard.todayAppointments')}
            value={stats.today ?? 0}
            hint={t('doctor.dashboard.todayHint')}
            loading={query.isLoading}
            onClick={() => navigate('/doctor/appointments')}
          />
        </Col>
        <Col xs={24} sm={12} lg={8}>
          <StatCard
            icon={<TeamOutlined />}
            label={t('doctor.dashboard.patientsServed')}
            value={stats.patients ?? 0}
            hint={t('doctor.dashboard.patientsHint')}
            color="var(--app-secondary)"
            loading={query.isLoading}
          />
        </Col>
        <Col xs={24} sm={12} lg={8}>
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
      </Row>

      <Row gutter={[20, 20]}>
        <Col xs={24} xl={15}>
          <Card
            className="surface-card"
            title={
              <Flex align="center" gap={8}>
                {t('doctor.dashboard.todaySchedule')}
                {!query.isLoading && <Tag variant="filled" color="blue">{schedule.length}</Tag>}
              </Flex>
            }
            extra={
              <Button type="link" onClick={() => navigate('/doctor/appointments')} style={{ paddingInline: 0 }}>
                {t('common.actions.viewAll')}
              </Button>
            }
            style={{ height: '100%' }}
          >
            {query.isLoading ? (
              <Skeleton active paragraph={{ rows: 4 }} />
            ) : schedule.length === 0 ? (
              <Empty description={t('doctor.dashboard.noToday')} style={{ padding: '24px 0' }}>
                <Button onClick={() => navigate('/doctor/schedule')} icon={<ScheduleOutlined />}>
                  {t('doctor.dashboard.openSchedule')}
                </Button>
              </Empty>
            ) : screens.md ? (
              <Table rowKey="id" columns={columns} dataSource={schedule} pagination={false} scroll={{ x: 880 }} size="middle" />
            ) : (
              <Flex vertical gap={12}>
                {schedule.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      border: '1px solid var(--app-border)',
                      borderInlineStart: '4px solid var(--app-primary)',
                      borderRadius: 12,
                      padding: 14,
                    }}
                  >
                    <Flex justify="space-between" align="start" gap={8}>
                      <div style={{ minWidth: 0 }}>
                        <Flex align="center" gap={6} wrap>
                          <Typography.Text strong>{item.name}</Typography.Text>
                          <NoShowFlag count={item.noShowCount} repeat={item.repeatNoShow} lastAt={item.lastNoShowAt} />
                        </Flex>
                        <Typography.Text type="secondary" className="text-ltr" style={{ fontSize: 13 }}>
                          {displayTime(item.time)}
                        </Typography.Text>
                      </div>
                      <StatusTag status={item.status} />
                    </Flex>
                    {item.reason && <Typography.Paragraph style={{ margin: '8px 0 10px', fontSize: 13 }}>{item.reason}</Typography.Paragraph>}
                    <Flex vertical gap={8}>
                      {outcome.renderActions(item, { block: true })}
                      <NotesButton item={item} onOpen={openNotes} block />
                    </Flex>
                  </div>
                ))}
              </Flex>
            )}
          </Card>
        </Col>
        <Col xs={24} xl={9}>
          <DoctorRatingPanel doctorId={user?.id} />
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
  );
}
