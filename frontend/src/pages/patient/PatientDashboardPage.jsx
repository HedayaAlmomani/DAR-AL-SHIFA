import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Col, Empty, Flex, Modal, Row, Skeleton, Typography, theme } from 'antd';
import {
  CalendarOutlined, CheckCircleOutlined, ClockCircleOutlined, CloseCircleOutlined, CreditCardOutlined,
  DashboardOutlined, HistoryOutlined, PlusOutlined, ReloadOutlined, ShopOutlined, SmileOutlined, UnorderedListOutlined,
  UserOutlined, WarningFilled,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/authContext';
import DoctorAvatar from '../../components/common/DoctorAvatar';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusTag from '../../components/common/StatusTag';
import DateTile from '../../components/patient/DateTile';
import OutstandingList from '../../components/patient/OutstandingList';
import { AppointmentStatusTag } from '../../components/patient/NoShowFlag';
import { isNoShow, personFromName, statusKey } from '../../components/patient/appointmentRules';
import { usePatientFormat } from '../../components/patient/usePatientFormat';
import { getErrorMessage } from '../../services/api';
import { patientApi, patientKeys } from '../../services/patient';
import { formatCurrency, formatTime, fullName } from '../../utils/format';
import '../../components/patient/patient.css';

const PREVIEW_COUNT = 3;
// Same threshold as the backend (lib/noShows.js): two or more no-shows is a repeat no-show.
const REPEAT_NO_SHOW = 2;
const countNoShows = (data) => (Array.isArray(data?.appointments) ? data.appointments.filter(isNoShow).length : 0);

export default function PatientDashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { token } = theme.useToken();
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
  // Only used for the No-Show notice; the dashboard works without it.
  const appointmentsQuery = useQuery({
    queryKey: patientKeys.appointments(),
    queryFn: patientApi.myAppointments,
    select: countNoShows,
  });
  const noShowCount = appointmentsQuery.data ?? 0;

  const loading = dashboardQuery.isPending;
  const data = dashboardQuery.data?.data;
  const stats = data?.stats ?? { upcoming: 0, completed: 0, cancelled: 0 };
  const next = data?.nextAppointment ?? null;
  const recent = data?.recentAppointments ?? [];

  // Confirmed visits and the consultation fees to pay at the clinic at each visit (nothing is paid online).
  const outstanding = Number(outstandingQuery.data?.totalOutstanding) || 0;
  const unpaid = outstandingQuery.data?.unpaidAppointments ?? [];
  const hasOutstanding = outstanding > 0;

  const patientName = fullName(user) || t('patient.dashboard.defaultName');

  return (
    <>
      <PageHeader
        icon={<DashboardOutlined />}
        title={t('patient.dashboard.title')}
        subtitle={f.moment(new Date(), 'dddd, D MMMM YYYY')}
      />

      <div className="gradient-banner patient-welcome" style={{ marginBottom: 24 }}>
        <Flex className="patient-welcome__inner" justify="space-between" align="center" wrap gap={20}>
          <div style={{ minWidth: 0 }}>
            <Typography.Title level={2} className="patient-welcome__title">
              {t('patient.dashboard.welcome', { name: patientName })}
            </Typography.Title>
            <Typography.Paragraph type="secondary" className="patient-welcome__lead">
              {next
                ? t('patient.dashboard.nextVisitLead', {
                    doctor: next.doctorName,
                    date: f.day(next.date, 'dddd, D MMMM'),
                    time: formatTime(next.time),
                  })
                : t('patient.dashboard.noVisitLead')}
            </Typography.Paragraph>
          </div>
          <Flex gap={10} wrap>
            <Button size="large" className="btn-on-gradient" icon={<PlusOutlined />} onClick={() => navigate('/doctors')}>
              {t('patient.dashboard.bookAppointment')}
            </Button>
            <Button size="large" className="btn-outline-on-gradient" onClick={() => navigate('/my-appointments')}>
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
          style={{ marginBottom: 24 }}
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
          style={{ marginBottom: 24 }}
          title={t('patient.dashboard.loadError')}
          description={getErrorMessage(dashboardQuery.error)}
          action={
            <Button size="small" icon={<ReloadOutlined />} onClick={() => dashboardQuery.refetch()}>
              {t('common.actions.retry')}
            </Button>
          }
        />
      )}

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<CalendarOutlined />}
            label={t('patient.dashboard.stats.upcoming')}
            value={stats.upcoming}
            loading={loading}
            onClick={() => navigate('/my-appointments')}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<CheckCircleOutlined />}
            label={t('patient.dashboard.stats.completed')}
            value={stats.completed}
            color={token.colorSuccess}
            loading={loading}
            onClick={() => navigate('/my-appointments')}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<CloseCircleOutlined />}
            label={t('patient.dashboard.stats.cancelled')}
            value={stats.cancelled}
            color={token.colorError}
            loading={loading}
            onClick={() => navigate('/my-appointments')}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<ShopOutlined />}
            label={t('patient.dashboard.stats.dueAtClinic')}
            value={<span className="text-ltr">{formatCurrency(outstanding)}</span>}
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

      <Row gutter={[24, 24]}>
        <Col xs={24} xl={15}>
          <Flex vertical gap={24}>
            <Card
              className="surface-card"
              title={t('patient.dashboard.next.title')}
              extra={<Button type="link" onClick={() => navigate('/my-appointments')}>{t('common.actions.viewAll')}</Button>}
            >
              {loading ? (
                <Skeleton active avatar paragraph={{ rows: 2 }} />
              ) : next ? (
                <div className="next-visit">
                  <DateTile date={next.date} large tone="solid" />
                  <div className="next-visit__body">
                    <Flex align="center" gap={12} style={{ minWidth: 0 }}>
                      <DoctorAvatar person={personFromName(next.doctorName)} src={next.profilePhoto} size={48} />
                      <Flex vertical style={{ minWidth: 0 }}>
                        <Typography.Text strong style={{ fontSize: 16 }} className="truncate">{next.doctorName}</Typography.Text>
                        <Typography.Text type="secondary" className="truncate">{next.specialisation}</Typography.Text>
                      </Flex>
                    </Flex>
                    <Flex wrap align="center" gap="6px 16px">
                      <span className="icon-text"><CalendarOutlined />{f.day(next.date, 'dddd, D MMMM YYYY')}</span>
                      <span className="icon-text"><ClockCircleOutlined /><span dir="ltr">{formatTime(next.time)}</span></span>
                      <StatusTag status={next.status} />
                    </Flex>
                    {['PENDING', 'CONFIRMED'].includes(statusKey(next.status)) && (
                      <span className="icon-text" style={{ fontSize: 13 }}>
                        <ShopOutlined />{t('patient.dashboard.next.payAtClinic')}
                      </span>
                    )}
                    <div>
                      <Button type="primary" ghost onClick={() => navigate('/my-appointments')}>
                        {t('patient.dashboard.next.manage')}
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('patient.dashboard.next.empty')}>
                  <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/doctors')}>
                    {t('patient.dashboard.next.bookNow')}
                  </Button>
                </Empty>
              )}
            </Card>

            <Card
              className="surface-card"
              title={t('patient.dashboard.recent.title')}
              extra={<Button type="link" onClick={() => navigate('/my-appointments')}>{t('common.actions.viewAll')}</Button>}
            >
              {loading ? (
                <Skeleton active avatar paragraph={{ rows: 3 }} />
              ) : recent.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('patient.dashboard.recent.empty')} />
              ) : (
                <div>
                  {recent.map((apt) => (
                    <div key={apt.id} className="patient-row">
                      <DoctorAvatar person={personFromName(apt.doctorName)} src={apt.profilePhoto} size={40} />
                      <div className="patient-row__main">
                        <Typography.Text strong className="truncate">{apt.doctorName}</Typography.Text>
                        <Typography.Text type="secondary" className="truncate" style={{ fontSize: 13 }}>{apt.specialisation}</Typography.Text>
                        <Flex gap="2px 12px" wrap style={{ fontSize: 12, marginTop: 2 }}>
                          <span className="icon-text"><CalendarOutlined />{f.day(apt.date)}</span>
                          <span className="icon-text"><ClockCircleOutlined /><span dir="ltr">{formatTime(apt.time)}</span></span>
                        </Flex>
                      </div>
                      <AppointmentStatusTag appointment={apt} />
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </Flex>
        </Col>

        <Col xs={24} xl={9}>
          <Flex vertical gap={24}>
            <Card
              className="surface-card"
              title={t('patient.outstanding.title')}
              extra={
                hasOutstanding && (
                  <Typography.Text strong className="text-ltr">
                    {formatCurrency(outstanding)}
                  </Typography.Text>
                )
              }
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
                  image={<SmileOutlined style={{ fontSize: 40, color: token.colorSuccess }} />}
                  styles={{ image: { height: 48 } }}
                  description={
                    <Flex vertical>
                      <Typography.Text strong>{t('patient.outstanding.empty')}</Typography.Text>
                      <Typography.Text type="secondary">{t('patient.outstanding.emptyHint')}</Typography.Text>
                    </Flex>
                  }
                />
              ) : (
                <Flex vertical gap={12}>
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    <ShopOutlined /> {t('patient.outstanding.hint')}
                  </Typography.Text>
                  <OutstandingList items={unpaid.slice(0, PREVIEW_COUNT)} />
                  {unpaid.length > PREVIEW_COUNT && (
                    <Button block onClick={() => setDueOpen(true)}>
                      {t('patient.outstanding.viewAll', { count: unpaid.length })}
                    </Button>
                  )}
                </Flex>
              )}
            </Card>

            <Card className="surface-card" title={t('patient.dashboard.quick.title')}>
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
            </Card>
          </Flex>
        </Col>
      </Row>

      <Modal
        open={dueOpen}
        onCancel={() => setDueOpen(false)}
        width={560}
        centered
        title={
          <div>
            <Typography.Title level={5} style={{ margin: 0 }}>{t('patient.outstanding.title')}</Typography.Title>
            <Typography.Text type="secondary" style={{ fontWeight: 400, fontSize: 13 }}>
              {t('patient.outstanding.total', { amount: formatCurrency(outstanding) })}
            </Typography.Text>
          </div>
        }
        footer={<Button block onClick={() => setDueOpen(false)}>{t('common.actions.close')}</Button>}
      >
        {unpaid.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('patient.outstanding.empty')} />
        ) : (
          <Flex vertical gap={12}>
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              <ShopOutlined /> {t('patient.outstanding.hint')}
            </Typography.Text>
            <div style={{ maxHeight: '60vh', overflowY: 'auto', paddingBlock: 4 }}>
              <OutstandingList items={unpaid} />
            </div>
          </Flex>
        )}
      </Modal>
    </>
  );
}
