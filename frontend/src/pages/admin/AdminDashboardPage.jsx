import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Col, Empty, Flex, Row, Skeleton, Tag, Typography, theme } from 'antd';
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  AuditOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  DashboardOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  MedicineBoxOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SmileOutlined,
  TeamOutlined,
  UserAddOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import { ActorTag, AuditActionTag, AuditTarget } from '../../components/admin/AuditTags';
import { fromNow, useAdminAccess } from '../../components/admin/adminUtils';
import { useAuth } from '../../contexts/authContext';
import { useLanguage } from '../../hooks/useLanguage';
import { adminApi, adminKeys, REPEAT_NO_SHOW_THRESHOLD } from '../../services/admin';
import { getErrorMessage } from '../../services/api';
import '../../components/admin/admin.css';

const RECENT = { actorType: '', action: '', take: 6 };

function RecentActivity() {
  const { t } = useTranslation();
  const query = useQuery({ queryKey: adminKeys.auditLogs(RECENT), queryFn: () => adminApi.auditLogs(RECENT) });
  const logs = query.data?.logs ?? [];

  let body;
  if (query.isLoading) body = <Skeleton active paragraph={{ rows: 5 }} />;
  else if (query.error)
    body = (
      <Alert
        type="warning"
        showIcon
        title={t('admin.dashboard.activityError')}
        description={getErrorMessage(query.error)}
        action={<Button size="small" onClick={() => query.refetch()}>{t('common.actions.retry')}</Button>}
      />
    );
  else if (!logs.length) body = <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('admin.dashboard.noActivity')} />;
  else
    body = (
      <Flex vertical gap={14}>
        {logs.map((log) => (
          <Flex key={log.id} vertical gap={4} style={{ borderBottom: '1px solid var(--app-border)', paddingBottom: 12 }}>
            <Flex justify="space-between" align="center" gap={8} wrap>
              <AuditActionTag action={log.action} />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>{fromNow(log.createdAt)}</Typography.Text>
            </Flex>
            {log.details && <Typography.Text style={{ fontSize: 13 }}>{log.details}</Typography.Text>}
            <Flex gap={6} align="center" wrap>
              <ActorTag actorType={log.actorType} />
              {log.actorName && <Typography.Text type="secondary" className="text-ltr" style={{ fontSize: 12 }}>{log.actorName}</Typography.Text>}
              {log.targetType && (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  · <AuditTarget log={log} />
                </Typography.Text>
              )}
            </Flex>
          </Flex>
        ))}
      </Flex>
    );

  return (
    <Card
      className="surface-card"
      style={{ height: '100%' }}
      title={t('admin.dashboard.activityTitle')}
      extra={<Link to="/admin/audit-logs">{t('common.actions.viewAll')}</Link>}
    >
      {body}
    </Card>
  );
}

export default function AdminDashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const access = useAdminAccess();
  const { isRTL } = useLanguage();
  const { token } = theme.useToken();
  const Arrow = isRTL ? ArrowLeftOutlined : ArrowRightOutlined;

  const countsQuery = useQuery({ queryKey: adminKeys.counts(), queryFn: () => adminApi.doctorCounts() });
  const counts = countsQuery.data?.counts;
  const value = (key) => (counts ? counts[key] ?? 0 : '—');
  const pending = counts?.pending ?? 0;
  const pendingProfiles = counts?.pendingProfiles ?? 0;
  const name = user?.firstName || t('admin.dashboard.defaultName');

  // Patients who repeatedly miss appointments (a secondary signal: a failure only hides it).
  const noShowsQuery = useQuery({ queryKey: adminKeys.noShows(), queryFn: () => adminApi.noShows() });
  const repeatNoShows = noShowsQuery.data?.summary?.repeatNoShows ?? 0;
  const noShowThreshold = noShowsQuery.data?.threshold ?? REPEAT_NO_SHOW_THRESHOLD;

  const stats = [
    {
      key: 'pending',
      icon: <UserAddOutlined />,
      label: t('admin.dashboard.stats.pending'),
      value: value('pending'),
      color: token.colorWarning,
      hint: pending > 0 ? t('admin.dashboard.stats.pendingHint') : null,
      attention: pending > 0 ? 'admin-attention' : null,
      to: '/admin/doctors?status=pending',
    },
    {
      key: 'pendingProfiles',
      icon: <FileSearchOutlined />,
      label: t('admin.dashboard.stats.pendingProfiles'),
      value: (
        <Flex align="center" gap={8}>
          {value('pendingProfiles')}
          {pendingProfiles > 0 && <Tag color="blue" variant="solid" style={{ fontSize: 11 }}>{t('admin.dashboard.new')}</Tag>}
        </Flex>
      ),
      color: 'var(--app-primary)',
      hint: pendingProfiles > 0 ? t('admin.dashboard.stats.pendingProfilesHint') : null,
      attention: pendingProfiles > 0 ? 'admin-attention admin-attention--info' : null,
      to: '/admin/doctors?view=profiles',
    },
    {
      key: 'approved',
      icon: <CheckCircleOutlined />,
      label: t('admin.dashboard.stats.approved'),
      value: value('approved'),
      color: token.colorSuccess,
      to: '/admin/doctors?status=active',
    },
    {
      key: 'rejected',
      icon: <CloseCircleOutlined />,
      label: t('admin.dashboard.stats.rejected'),
      value: value('rejected'),
      color: token.colorError,
      to: '/admin/doctors?status=rejected',
    },
  ];

  const tasks = [
    pending > 0 && {
      key: 'accounts',
      icon: <UserAddOutlined />,
      color: token.colorWarning,
      title: t('admin.dashboard.tasks.accounts', { count: pending }),
      description: t('admin.dashboard.tasks.accountsHint'),
      action: t('admin.dashboard.tasks.accountsAction'),
      to: '/admin/doctors?status=pending',
    },
    pendingProfiles > 0 && {
      key: 'profiles',
      icon: <FileSearchOutlined />,
      color: token.colorPrimary,
      title: t('admin.dashboard.tasks.profiles', { count: pendingProfiles }),
      description: t('admin.dashboard.tasks.profilesHint'),
      action: t('admin.dashboard.tasks.profilesAction'),
      to: '/admin/doctors?view=profiles',
    },
    repeatNoShows > 0 && {
      key: 'noShows',
      icon: <WarningOutlined />,
      color: token.colorError,
      title: t('admin.dashboard.tasks.noShows', { count: repeatNoShows }),
      description: t('admin.dashboard.tasks.noShowsHint', { threshold: noShowThreshold }),
      action: t('admin.dashboard.tasks.noShowsAction'),
      danger: true,
      to: '/admin/patients?view=no-shows',
    },
  ].filter(Boolean);

  const links = [
    { key: 'doctors', icon: <MedicineBoxOutlined />, color: token.colorPrimary, to: '/admin/doctors' },
    { key: 'patients', icon: <TeamOutlined />, color: token.colorSuccess, to: '/admin/patients' },
    { key: 'audit', icon: <AuditOutlined />, color: token.colorWarning, to: '/admin/audit-logs' },
  ];
  const linkCopy = {
    doctors: { title: t('admin.dashboard.links.doctors'), text: t('admin.dashboard.links.doctorsHint') },
    patients: { title: t('admin.dashboard.links.patients'), text: t('admin.dashboard.links.patientsHint') },
    audit: { title: t('admin.dashboard.links.audit'), text: t('admin.dashboard.links.auditHint') },
  };

  return (
    <div>
      <PageHeader
        icon={<DashboardOutlined />}
        title={t('admin.dashboard.title')}
        subtitle={t('admin.dashboard.subtitle', { name })}
        extra={
          <>
            {access.known && (
              <Tag icon={<SafetyCertificateOutlined />} color={access.isSuperAdmin ? 'purple' : 'blue'} variant="filled">
                {access.isSuperAdmin ? t('admin.common.platformAdmin') : t('admin.common.clinicAdmin')}
              </Tag>
            )}
            <Button icon={<FileTextOutlined />} onClick={() => navigate('/admin/audit-logs')}>
              {t('admin.dashboard.auditLogs')}
            </Button>
            <Button
              icon={<ReloadOutlined spin={countsQuery.isFetching} />}
              onClick={() => countsQuery.refetch()}
              aria-label={t('common.actions.refresh')}
            />
          </>
        }
      />

      {countsQuery.error && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 20 }}
          title={t('admin.dashboard.countsError')}
          description={getErrorMessage(countsQuery.error)}
          action={<Button size="small" onClick={() => countsQuery.refetch()}>{t('common.actions.retry')}</Button>}
        />
      )}

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        {stats.map((s) => (
          <Col key={s.key} xs={24} sm={12} xl={6}>
            <div className={s.attention || undefined} style={{ height: '100%' }}>
              <StatCard
                icon={s.icon}
                label={s.label}
                value={s.value}
                hint={s.hint}
                color={s.color}
                loading={countsQuery.isLoading}
                onClick={() => navigate(s.to)}
              />
            </div>
          </Col>
        ))}
      </Row>

      <Row gutter={[20, 20]}>
        <Col xs={24} xl={15}>
          <Flex vertical gap={20}>
            <Card className="surface-card" title={t('admin.dashboard.attentionTitle')}>
              {countsQuery.isLoading ? (
                <Skeleton active paragraph={{ rows: 3 }} />
              ) : tasks.length ? (
                <Flex vertical gap={12}>
                  {tasks.map((task) => (
                    <Flex key={task.key} className="admin-task" align="center" gap={14} wrap>
                      <span
                        className="admin-task__icon"
                        style={{ color: task.color, background: `color-mix(in srgb, ${task.color} 14%, transparent)` }}
                      >
                        {task.icon}
                      </span>
                      <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                        <Typography.Text strong style={{ display: 'block' }}>{task.title}</Typography.Text>
                        <Typography.Text type="secondary" style={{ fontSize: 13 }}>{task.description}</Typography.Text>
                      </div>
                      <Button type="primary" danger={task.danger} onClick={() => navigate(task.to)}>
                        {task.action} <Arrow />
                      </Button>
                    </Flex>
                  ))}
                </Flex>
              ) : (
                <Flex align="center" gap={14} className="admin-task">
                  <span
                    className="admin-task__icon"
                    style={{ color: token.colorSuccess, background: `color-mix(in srgb, ${token.colorSuccess} 14%, transparent)` }}
                  >
                    <SmileOutlined />
                  </span>
                  <div>
                    <Typography.Text strong style={{ display: 'block' }}>{t('admin.dashboard.allClear')}</Typography.Text>
                    <Typography.Text type="secondary" style={{ fontSize: 13 }}>{t('admin.dashboard.allClearHint')}</Typography.Text>
                  </div>
                </Flex>
              )}
            </Card>

            <div>
              <Typography.Title level={5} style={{ marginTop: 0 }}>{t('admin.dashboard.quickLinks')}</Typography.Title>
              <Row gutter={[16, 16]}>
                {links.map((l) => (
                  <Col key={l.key} xs={24} md={8}>
                    <Link to={l.to} style={{ display: 'block', height: '100%' }} aria-label={linkCopy[l.key].title}>
                      <Card className="admin-link-card" hoverable>
                        <Flex vertical gap={12}>
                          <Flex justify="space-between" align="center">
                            <span
                              className="admin-link-card__icon"
                              style={{ color: l.color, background: `color-mix(in srgb, ${l.color} 14%, transparent)` }}
                            >
                              {l.icon}
                            </span>
                            <Arrow style={{ color: 'var(--app-text-secondary)' }} />
                          </Flex>
                          <div>
                            <Typography.Text strong style={{ display: 'block' }}>{linkCopy[l.key].title}</Typography.Text>
                            <Typography.Text type="secondary" style={{ fontSize: 13 }}>{linkCopy[l.key].text}</Typography.Text>
                          </div>
                        </Flex>
                      </Card>
                    </Link>
                  </Col>
                ))}
              </Row>
            </div>
          </Flex>
        </Col>
        <Col xs={24} xl={9}>
          <RecentActivity />
        </Col>
      </Row>
    </div>
  );
}
