import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Col, Empty, Flex, Input, Row, Segmented, Skeleton, Space, Tabs, Timeline, Tooltip, Typography, theme } from 'antd';
import {
  CheckCircleOutlined,
  HistoryOutlined,
  ReloadOutlined,
  StopOutlined,
  TeamOutlined,
  UserOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import ActionButtons from '../../components/admin/ActionButtons';
import DataView from '../../components/admin/DataView';
import NoShowReportPanel from '../../components/admin/NoShowReportPanel';
import { NoShowSummary, RepeatNoShowFlag } from '../../components/admin/NoShowTags';
import PatientDrawer, { PatientStatus } from '../../components/admin/PatientDrawer';
import PersonCell, { MetaList } from '../../components/admin/PersonCell';
import {
  NO_SHOW_FILTERS,
  byNoShowsDesc,
  isRepeatNoShow,
  matchesSearch,
  patientActions,
  splitName,
  useAdminAccess,
} from '../../components/admin/adminUtils';
import { usePatientActions } from '../../components/admin/useAdminActions';
import { adminApi, adminKeys, REPEAT_NO_SHOW_THRESHOLD } from '../../services/admin';
import { getErrorMessage } from '../../services/api';
import { formatDate, formatDateTime } from '../../utils/format';
import '../../components/admin/admin.css';

const STATUS_FILTERS = ['all', 'ACTIVE', 'SUSPENDED', 'DELETED'];
const STATUS_FILTER_KEYS = {
  all: 'admin.patients.filters.all',
  ACTIVE: 'admin.patients.filters.ACTIVE',
  SUSPENDED: 'admin.patients.filters.SUSPENDED',
  DELETED: 'admin.patients.filters.DELETED',
};
const NO_SHOW_FILTER_KEYS = {
  all: 'admin.patients.noShowFilters.all',
  has: 'admin.patients.noShowFilters.has',
  repeat: 'admin.patients.noShowFilters.repeat',
};
// ?view=no-shows opens the no-show report (linked from the dashboard).
const NO_SHOWS_VIEW = 'no-shows';

function ActivityLog() {
  const { t } = useTranslation();
  const logsQuery = useQuery({ queryKey: adminKeys.activityLogs(), queryFn: () => adminApi.activityLogs() });
  const logs = logsQuery.data?.logs ?? [];

  let body;
  if (logsQuery.isLoading) body = <Skeleton active paragraph={{ rows: 6 }} />;
  else if (logsQuery.error)
    body = (
      <Alert
        type="warning"
        showIcon
        title={t('admin.patients.errors.logs')}
        description={getErrorMessage(logsQuery.error)}
        action={<Button size="small" onClick={() => logsQuery.refetch()}>{t('common.actions.retry')}</Button>}
      />
    );
  else if (!logs.length) body = <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('admin.patients.noActivity')} />;
  else
    body = (
      <div className="admin-feed" aria-label={t('admin.patients.activityTitle')}>
        <Timeline
          items={logs.map((log) => ({
            key: log.id,
            color: 'blue',
            content: (
              <div>
                <Typography.Text>{log.action}</Typography.Text>
                {(log.adminName || log.target) && (
                  <div>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      <span className="text-ltr">{log.adminName}</span>
                      {log.adminName && log.target ? ' · ' : ''}
                      {log.target}
                    </Typography.Text>
                  </div>
                )}
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>{formatDateTime(log.createdAt)}</Typography.Text>
              </div>
            ),
          }))}
        />
      </div>
    );

  return (
    <Card
      className="surface-card"
      title={<Space><HistoryOutlined />{t('admin.patients.activityTitle')}</Space>}
      extra={
        <Space size={4}>
          <Tooltip title={t('common.actions.refresh')}>
            <Button
              type="text"
              size="small"
              aria-label={t('admin.patients.refreshActivity')}
              icon={<ReloadOutlined spin={logsQuery.isFetching} />}
              onClick={() => logsQuery.refetch()}
            />
          </Tooltip>
          <Link to="/admin/audit-logs">{t('common.actions.viewAll')}</Link>
        </Space>
      }
    >
      {body}
    </Card>
  );
}

export default function PatientManagementPage() {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const access = useAdminAccess();
  // Clinic admins get 403 from the patient actions; when we know the role, say so up front.
  const canManage = !access.known || access.isSuperAdmin;
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [noShow, setNoShow] = useState('all');
  const [noShowSearch, setNoShowSearch] = useState('');
  const [drawer, setDrawer] = useState({ open: false, patient: null });
  const closeDrawer = () => setDrawer((d) => ({ ...d, open: false }));

  // The open tab lives in the URL so the dashboard can link straight to the no-show report.
  const view = params.get('view') === NO_SHOWS_VIEW ? 'noShows' : 'patients';
  const setView = (key) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (key === 'noShows') next.set('view', NO_SHOWS_VIEW);
        else next.delete('view');
        return next;
      },
      { replace: true }
    );

  // The endpoint returns every patient (no pagination); filtering happens here so
  // full names ("John Doe"), e-mails and phone numbers all match while typing.
  const patientsQuery = useQuery({ queryKey: adminKeys.patients(''), queryFn: () => adminApi.patients() });
  const patients = useMemo(() => patientsQuery.data?.patients ?? [], [patientsQuery.data]);
  // The report is loaded the first time its tab is opened.
  const noShowsQuery = useQuery({
    queryKey: adminKeys.noShows(),
    queryFn: () => adminApi.noShows(),
    enabled: view === 'noShows',
  });
  const actions = usePatientActions({ onDone: closeDrawer });

  const counts = useMemo(
    () => ({
      total: patients.length,
      ACTIVE: patients.filter((p) => p.status === 'ACTIVE').length,
      SUSPENDED: patients.filter((p) => p.status === 'SUSPENDED').length,
      DELETED: patients.filter((p) => p.status === 'DELETED').length,
      has: patients.filter(NO_SHOW_FILTERS.has).length,
      repeat: patients.filter(NO_SHOW_FILTERS.repeat).length,
    }),
    [patients]
  );

  const filtered = useMemo(() => {
    const rows = patients.filter(
      (p) =>
        (status === 'all' || p.status === status) &&
        NO_SHOW_FILTERS[noShow](p) &&
        matchesSearch(query, p.name, p.email, p.phone)
    );
    // Looking at no-shows: most no-shows first (phones have no sortable header).
    return noShow === 'all' ? rows : [...rows].sort(byNoShowsDesc);
  }, [patients, status, noShow, query]);

  const filtering = !!query || status !== 'all' || noShow !== 'all';

  const reset = () => {
    setQuery('');
    setStatus('all');
    setNoShow('all');
    patientsQuery.refetch();
  };

  const refresh = () => {
    patientsQuery.refetch();
    if (view === 'noShows') noShowsQuery.refetch();
  };

  // From the report: show this patient in the patients tab.
  const showPatient = (patient) => {
    setQuery(patient.email || patient.name || '');
    setStatus('all');
    setNoShow('all');
    setView('patients');
  };

  // From the drawer: open the report filtered to this patient.
  const viewNoShows = (patient) => {
    closeDrawer();
    setNoShowSearch(patient.email || patient.name || '');
    setView('noShows');
  };

  const itemsFor = (patient, compact) => {
    const pending = actions.pendingFor(patient.id);
    return [
      { key: 'view', label: t('admin.common.viewDetails'), onClick: () => setDrawer({ open: true, patient }) },
      ...patientActions(patient).map((type) => ({
        key: type,
        label: t(`admin.patients.actions.${type}`),
        loading: pending === type,
        disabled: !canManage || (!!pending && pending !== type),
        tooltip: canManage ? undefined : t('admin.patients.superAdminOnly'),
        solid: !compact && type === 'activate',
        onClick: () => actions.run(type, patient),
      })),
    ];
  };

  const columns = [
    {
      title: t('admin.patients.columns.patient'),
      key: 'patient',
      width: 240,
      sorter: (a, b) => String(a.name).localeCompare(String(b.name)),
      render: (_, p) => <PersonCell person={splitName(p.name)} title={p.name} subtitle={`#${p.id}`} size={36} />,
    },
    {
      title: t('admin.patients.columns.email'),
      dataIndex: 'email',
      render: (v) => <span className="text-ltr" style={{ overflowWrap: 'anywhere' }}>{v}</span>,
    },
    { title: t('admin.patients.columns.phone'), dataIndex: 'phone', render: (v) => (v ? <span className="text-ltr">{v}</span> : '—') },
    { title: t('admin.patients.columns.status'), key: 'status', render: (_, p) => <PatientStatus patient={p} /> },
    {
      title: t('admin.patients.columns.noShows'),
      key: 'noShows',
      width: 190,
      sorter: (a, b) => -byNoShowsDesc(a, b),
      sortDirections: ['descend', 'ascend'],
      render: (_, p) => <NoShowSummary patient={p} />,
    },
    {
      title: t('admin.patients.columns.joined'),
      dataIndex: 'joined',
      sorter: (a, b) => String(a.joined).localeCompare(String(b.joined)),
      render: (v) => formatDate(v),
    },
    {
      title: t('admin.common.actions'),
      key: 'actions',
      align: 'end',
      fixed: 'end',
      width: 130,
      render: (_, p) => <ActionButtons compact justify="flex-end" items={itemsFor(p, true)} />,
    },
  ];

  const renderCard = (p) => (
    <>
      <Flex justify="space-between" align="flex-start" gap={8}>
        <PersonCell
          person={splitName(p.name)}
          title={p.name}
          subtitle={p.email}
          extra={isRepeatNoShow(p) && <RepeatNoShowFlag />}
        />
        <PatientStatus patient={p} />
      </Flex>
      <MetaList
        items={[
          { key: 'phone', label: t('admin.patients.columns.phone'), value: p.phone ? <span className="text-ltr">{p.phone}</span> : '—' },
          { key: 'noShows', label: t('admin.patients.columns.noShows'), value: <NoShowSummary patient={p} showFlag={false} /> },
          { key: 'joined', label: t('admin.patients.columns.joined'), value: formatDate(p.joined) },
        ]}
      />
      <div style={{ marginTop: 12 }}>
        <ActionButtons items={itemsFor(p, false)} />
      </div>
    </>
  );

  const stats = [
    { key: 'all', icon: <TeamOutlined />, label: t('admin.patients.stats.total'), value: counts.total, color: 'var(--app-primary)' },
    { key: 'ACTIVE', icon: <CheckCircleOutlined />, label: t('admin.patients.stats.active'), value: counts.ACTIVE, color: token.colorSuccess },
    { key: 'SUSPENDED', icon: <StopOutlined />, label: t('admin.patients.stats.suspended'), value: counts.SUSPENDED, color: token.colorWarning },
  ];

  const filterOptions = STATUS_FILTERS.map((key) => ({
    value: key,
    label: (
      <span>
        {t(STATUS_FILTER_KEYS[key])}
        <span className="admin-count">{key === 'all' ? counts.total : counts[key]}</span>
      </span>
    ),
  }));

  const noShowOptions = Object.keys(NO_SHOW_FILTERS).map((key) => ({
    value: key,
    label: (
      <span>
        {t(NO_SHOW_FILTER_KEYS[key], { threshold: REPEAT_NO_SHOW_THRESHOLD })}
        <span className={key === 'repeat' && counts.repeat > 0 ? 'admin-count admin-count--danger' : 'admin-count'}>
          {key === 'all' ? counts.total : counts[key]}
        </span>
      </span>
    ),
  }));

  const drawerPatient = drawer.patient;
  const drawerActions = drawerPatient ? itemsFor(drawerPatient, false).filter((i) => i.key !== 'view') : [];
  const permissionNotice = !canManage && (
    <Alert type="info" showIcon title={t('admin.patients.superAdminOnly')} />
  );

  const patientsTab = (
    <>
      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        {stats.map((s) => (
          <Col key={s.key} xs={24} sm={8}>
            <StatCard
              icon={s.icon}
              label={s.label}
              value={s.value}
              color={s.color}
              loading={patientsQuery.isLoading}
              onClick={() => setStatus(s.key)}
            />
          </Col>
        ))}
      </Row>

      {!canManage && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 20 }}
          title={t('admin.patients.clinicNoticeTitle')}
          description={t('admin.patients.clinicNotice')}
        />
      )}

      <Row gutter={[20, 20]}>
        <Col xs={24} xl={16}>
          <Card
            className="surface-card"
            title={<Space><TeamOutlined />{t('admin.patients.listTitle')}</Space>}
          >
            <Flex className="admin-toolbar" gap={8} wrap>
              <Input.Search
                allowClear
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onSearch={(value) => {
                  setQuery(value);
                  patientsQuery.refetch();
                }}
                enterButton={t('common.actions.search')}
                placeholder={t('admin.patients.searchPlaceholder')}
                aria-label={t('admin.patients.searchPlaceholder')}
                style={{ flex: '1 1 260px' }}
              />
              <Button onClick={reset}>{t('common.actions.reset')}</Button>
            </Flex>
            <Flex className="admin-toolbar" gap={12} wrap>
              <div className="admin-scroll-x" style={{ minWidth: 0 }}>
                <Segmented options={filterOptions} value={status} onChange={setStatus} aria-label={t('admin.patients.filters.label')} />
              </div>
              <div className="admin-scroll-x" style={{ minWidth: 0 }}>
                <Segmented
                  options={noShowOptions}
                  value={noShow}
                  onChange={setNoShow}
                  aria-label={t('admin.patients.noShowFilters.label')}
                />
              </div>
            </Flex>

            {patientsQuery.error && !patients.length ? (
              <Alert
                type="error"
                showIcon
                title={t('admin.patients.errors.load')}
                description={getErrorMessage(patientsQuery.error)}
                action={<Button size="small" onClick={() => patientsQuery.refetch()}>{t('common.actions.retry')}</Button>}
              />
            ) : (
              <DataView
                columns={columns}
                data={filtered}
                loading={patientsQuery.isLoading}
                renderCard={renderCard}
                resetKey={`${status}|${noShow}|${query}`}
                scrollX={1080}
                ariaLabel={t('admin.patients.listTitle')}
                emptyText={filtering ? t('admin.patients.emptyFiltered') : t('admin.patients.empty')}
                emptyExtra={filtering && <Button onClick={reset}>{t('admin.common.clearFilters')}</Button>}
              />
            )}
          </Card>
        </Col>
        <Col xs={24} xl={8}>
          <ActivityLog />
        </Col>
      </Row>
    </>
  );

  return (
    <div>
      <PageHeader
        icon={<UserOutlined />}
        title={t('admin.patients.title')}
        subtitle={t('admin.patients.subtitle')}
        extra={
          <Button
            icon={<ReloadOutlined spin={patientsQuery.isFetching || (view === 'noShows' && noShowsQuery.isFetching)} />}
            onClick={refresh}
          >
            {t('common.actions.refresh')}
          </Button>
        }
      />

      <Tabs
        className="admin-page-tabs"
        activeKey={view}
        onChange={setView}
        items={[
          {
            key: 'patients',
            icon: <TeamOutlined />,
            label: (
              <span>
                {t('admin.patients.tabs.accounts')}
                <span className="admin-count">{counts.total}</span>
              </span>
            ),
            children: patientsTab,
          },
          {
            key: 'noShows',
            icon: <WarningOutlined />,
            label: (
              <span>
                {t('admin.patients.tabs.noShows')}
                {counts.repeat > 0 && <span className="admin-count admin-count--danger">{counts.repeat}</span>}
              </span>
            ),
            children: (
              <NoShowReportPanel
                data={noShowsQuery.data}
                loading={noShowsQuery.isLoading}
                error={noShowsQuery.error}
                onRetry={() => noShowsQuery.refetch()}
                search={noShowSearch}
                onSearchChange={setNoShowSearch}
                onShowPatient={showPatient}
              />
            ),
          },
        ]}
      />

      <PatientDrawer
        open={drawer.open}
        patient={drawerPatient}
        onClose={closeDrawer}
        actions={drawerActions}
        notice={drawerActions.length > 0 && permissionNotice}
        onViewNoShows={viewNoShows}
      />
    </div>
  );
}
