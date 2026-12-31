import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Col, Row, Tabs, theme } from 'antd';
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  MedicineBoxOutlined,
  ReloadOutlined,
  StopOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import DoctorAccountsPanel from '../../components/admin/DoctorAccountsPanel';
import DoctorProfilesPanel from '../../components/admin/DoctorProfilesPanel';
import DoctorDrawer from '../../components/admin/DoctorDrawer';
import { ACCOUNT_FILTERS, doctorAccountActions, matchesSearch, useAdminAccess } from '../../components/admin/adminUtils';
import { useDoctorActions } from '../../components/admin/useAdminActions';
import { adminApi, adminKeys, PROFILE_STATUSES } from '../../services/admin';
import { fullName } from '../../utils/format';
import '../../components/admin/admin.css';

export default function DoctorManagementPage() {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const access = useAdminAccess();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [profileSearch, setProfileSearch] = useState('');
  // Keeps the last doctor while the drawer animates closed.
  const [drawer, setDrawer] = useState({ open: false, doctor: null, mode: 'account' });
  const closeDrawer = () => setDrawer((d) => ({ ...d, open: false }));

  // View, status filter and profile tab live in the URL so dashboard links can open them.
  const view = params.get('view') === 'profiles' ? 'profiles' : 'accounts';
  const filter = ACCOUNT_FILTERS.some((f) => f.key === params.get('status')) ? params.get('status') : 'all';
  const profileStatus = PROFILE_STATUSES.includes(params.get('profile')) ? params.get('profile') : 'PENDING_REVIEW';
  const setParam = (changes) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(changes).forEach(([key, value]) => {
          if (value) next.set(key, value);
          else next.delete(key);
        });
        return next;
      },
      { replace: true }
    );

  const doctorsQuery = useQuery({ queryKey: adminKeys.doctors(), queryFn: () => adminApi.allDoctors() });
  const profilesQuery = useQuery({
    queryKey: adminKeys.profiles(profileStatus),
    queryFn: () => adminApi.profiles(profileStatus),
  });
  const countsQuery = useQuery({ queryKey: adminKeys.counts(), queryFn: () => adminApi.doctorCounts() });

  const doctors = useMemo(() => doctorsQuery.data ?? [], [doctorsQuery.data]);
  const counts = useMemo(() => {
    const count = (status) => doctors.filter((d) => d.status === status).length;
    return {
      total: doctors.length,
      pending: count('PENDING'),
      active: count('APPROVED'),
      suspended: count('SUSPENDED'),
      rejected: count('REJECTED'),
    };
  }, [doctors]);

  const filtered = useMemo(() => {
    const status = ACCOUNT_FILTERS.find((f) => f.key === filter)?.status;
    return doctors.filter(
      (d) => (!status || d.status === status) && matchesSearch(search, fullName(d), d.email, d.specialisation)
    );
  }, [doctors, filter, search]);

  const profiles = useMemo(
    () =>
      (profilesQuery.data?.doctors ?? []).filter((d) =>
        matchesSearch(profileSearch, fullName(d), d.email, d.specialisation)
      ),
    [profilesQuery.data, profileSearch]
  );

  const pendingProfiles =
    countsQuery.data?.counts?.pendingProfiles ??
    (profileStatus === 'PENDING_REVIEW' ? profilesQuery.data?.doctors?.length ?? 0 : 0);

  const actions = useDoctorActions({ onDone: closeDrawer });
  const showClinic = access.isSuperAdmin || new Set(doctors.map((d) => d.clinicId)).size > 1;

  const refreshAll = () => {
    doctorsQuery.refetch();
    profilesQuery.refetch();
    countsQuery.refetch();
  };

  const openAccounts = (status) => setParam({ view: null, status: status === 'all' ? null : status });
  const openProfiles = () => setParam({ view: 'profiles', profile: null });

  // Footer buttons of the drawer for the doctor it shows.
  const drawerActions = (() => {
    const { doctor, mode } = drawer;
    if (!doctor) return [];
    const pending = actions.pendingFor(doctor.id);
    const types =
      mode === 'profile'
        ? doctor.profileStatus === 'PENDING_REVIEW'
          ? ['rejectProfile', 'approveProfile']
          : []
        : doctorAccountActions(doctor);
    return types.map((type) => ({
      key: type,
      label: t(`admin.doctors.actions.${type}`),
      loading: pending === type,
      disabled: !!pending && pending !== type,
      solid: type === 'approve' || type === 'approveProfile',
      onClick: () => actions.run(type, doctor),
    }));
  })();

  const stats = [
    { key: 'all', icon: <TeamOutlined />, label: t('admin.doctors.stats.total'), value: counts.total, color: 'var(--app-primary)' },
    {
      key: 'pending',
      icon: <ClockCircleOutlined />,
      label: t('admin.doctors.stats.pending'),
      value: counts.pending,
      color: token.colorWarning,
      hint: counts.pending > 0 ? t('admin.doctors.stats.pendingHint') : null,
      attention: counts.pending > 0,
    },
    { key: 'active', icon: <CheckCircleOutlined />, label: t('admin.doctors.stats.active'), value: counts.active, color: token.colorSuccess },
    { key: 'suspended', icon: <StopOutlined />, label: t('admin.doctors.stats.suspended'), value: counts.suspended, color: token.colorError },
  ];

  return (
    <div>
      <PageHeader
        icon={<MedicineBoxOutlined />}
        title={t('admin.doctors.title')}
        subtitle={t('admin.doctors.subtitle')}
        extra={
          <Button icon={<ReloadOutlined spin={doctorsQuery.isFetching || profilesQuery.isFetching} />} onClick={refreshAll}>
            {t('common.actions.refresh')}
          </Button>
        }
      />

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        {stats.map((s) => (
          <Col key={s.key} xs={12} lg={6}>
            <div className={s.attention ? 'admin-attention' : undefined} style={{ height: '100%' }}>
              <StatCard
                icon={s.icon}
                label={s.label}
                value={s.value}
                hint={s.hint}
                color={s.color}
                loading={doctorsQuery.isLoading}
                onClick={() => openAccounts(s.key)}
              />
            </div>
          </Col>
        ))}
      </Row>

      {pendingProfiles > 0 && view !== 'profiles' && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 20 }}
          title={t('admin.doctors.profilesWaiting', { count: pendingProfiles })}
          action={
            <Button size="small" type="primary" onClick={openProfiles}>
              {t('admin.doctors.reviewProfiles')}
            </Button>
          }
        />
      )}

      <Card className="surface-card">
        <Tabs
          activeKey={view}
          onChange={(key) => setParam({ view: key === 'profiles' ? 'profiles' : null })}
          items={[
            {
              key: 'accounts',
              label: (
                <span>
                  {t('admin.doctors.accountsTitle')}
                  <span className="admin-count">{counts.total}</span>
                </span>
              ),
              children: (
                <DoctorAccountsPanel
                  doctors={doctors}
                  filtered={filtered}
                  counts={counts}
                  loading={doctorsQuery.isLoading}
                  fetching={doctorsQuery.isFetching}
                  error={doctorsQuery.error}
                  onRetry={() => doctorsQuery.refetch()}
                  filter={filter}
                  onFilterChange={(key) => setParam({ status: key === 'all' ? null : key })}
                  search={search}
                  onSearchChange={setSearch}
                  onView={(doctor) => setDrawer({ open: true, doctor, mode: 'account' })}
                  actions={actions}
                  showClinic={showClinic}
                />
              ),
            },
            {
              key: 'profiles',
              label: (
                <span>
                  {t('admin.doctors.profilesTitle')}
                  {pendingProfiles > 0 && <span className="admin-count admin-count--alert">{pendingProfiles}</span>}
                </span>
              ),
              children: (
                <DoctorProfilesPanel
                  profileStatus={profileStatus}
                  onProfileStatusChange={(status) => setParam({ profile: status === 'PENDING_REVIEW' ? null : status })}
                  profiles={profiles}
                  loading={profilesQuery.isLoading}
                  fetching={profilesQuery.isFetching}
                  error={profilesQuery.error}
                  onRetry={() => profilesQuery.refetch()}
                  onView={(doctor) => setDrawer({ open: true, doctor, mode: 'profile' })}
                  pendingCount={pendingProfiles}
                  search={profileSearch}
                  onSearchChange={setProfileSearch}
                />
              ),
            },
          ]}
        />
      </Card>

      <DoctorDrawer
        open={drawer.open}
        doctor={drawer.doctor}
        mode={drawer.mode}
        onClose={closeDrawer}
        actions={drawerActions}
        showClinic={showClinic}
      />
    </div>
  );
}
