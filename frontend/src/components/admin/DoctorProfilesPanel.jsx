import { Alert, Button, Flex, Input, Segmented, Tooltip, Typography } from 'antd';
import { EyeOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import StatusTag from '../common/StatusTag';
import DataView from './DataView';
import PersonCell, { MetaList } from './PersonCell';
import { PROFILE_STATUSES } from '../../services/admin';
import { getErrorMessage } from '../../services/api';
import { doctorName, formatCurrency, formatDateTime } from '../../utils/format';
import './admin.css';

const PROFILE_LABEL_KEYS = {
  PENDING_REVIEW: 'admin.doctors.profileTabs.PENDING_REVIEW',
  APPROVED: 'admin.doctors.profileTabs.APPROVED',
  REJECTED: 'admin.doctors.profileTabs.REJECTED',
};
const PROFILE_EMPTY_KEYS = {
  PENDING_REVIEW: 'admin.doctors.emptyProfiles.PENDING_REVIEW',
  APPROVED: 'admin.doctors.emptyProfiles.APPROVED',
  REJECTED: 'admin.doctors.emptyProfiles.REJECTED',
};

export default function DoctorProfilesPanel({
  profileStatus,
  onProfileStatusChange,
  profiles,
  loading,
  fetching,
  error,
  onRetry,
  onView,
  pendingCount,
  search,
  onSearchChange,
}) {
  const { t } = useTranslation();
  const isPendingTab = profileStatus === 'PENDING_REVIEW';

  const reviewButton = (doctor, block) =>
    isPendingTab ? (
      <Button color="primary" variant="filled" size="small" icon={<EyeOutlined />} block={block} onClick={() => onView(doctor)}>
        {t('admin.doctors.viewProfile')}
      </Button>
    ) : (
      <Flex gap={4} align="center" justify={block ? 'space-between' : 'flex-end'}>
        <StatusTag status={doctor.profileStatus} />
        <Tooltip title={t('admin.common.viewDetails')}>
          <Button
            type="text"
            size="small"
            icon={<EyeOutlined />}
            aria-label={t('admin.common.viewDetails')}
            onClick={() => onView(doctor)}
          />
        </Tooltip>
      </Flex>
    );

  const columns = [
    {
      title: t('admin.doctors.columns.doctor'),
      key: 'doctor',
      width: 280,
      render: (_, d) => <PersonCell person={d} title={doctorName(d)} subtitle={d.email} />,
    },
    {
      title: t('admin.doctors.columns.specialisation'),
      dataIndex: 'specialisation',
      render: (value) => (value ? <Typography.Text strong style={{ color: 'var(--app-primary)' }}>{value}</Typography.Text> : '—'),
    },
    { title: t('admin.doctors.columns.experience'), dataIndex: 'experience', render: (value) => value || '—' },
    {
      title: t('admin.doctors.columns.fee'),
      dataIndex: 'consultationFee',
      render: (value) => (value ? <span className="text-ltr">{formatCurrency(value)}</span> : '—'),
    },
    { title: t('admin.doctors.columns.submitted'), dataIndex: 'updatedAt', render: (value) => formatDateTime(value) },
    {
      title: t('admin.common.actions'),
      key: 'actions',
      align: 'end',
      fixed: 'end',
      width: 170,
      render: (_, d) => reviewButton(d, false),
    },
  ];

  const renderCard = (d) => (
    <>
      <PersonCell person={d} title={doctorName(d)} subtitle={d.email} />
      <MetaList
        items={[
          { key: 'spec', label: t('admin.doctors.columns.specialisation'), value: d.specialisation || '—' },
          { key: 'exp', label: t('admin.doctors.columns.experience'), value: d.experience || '—' },
          { key: 'fee', label: t('admin.doctors.columns.fee'), value: d.consultationFee ? formatCurrency(d.consultationFee) : '—' },
          { key: 'sub', label: t('admin.doctors.columns.submitted'), value: formatDateTime(d.updatedAt) },
        ]}
      />
      <div style={{ marginTop: 12 }}>{reviewButton(d, true)}</div>
    </>
  );

  const options = PROFILE_STATUSES.map((status) => ({
    value: status,
    label: (
      <span>
        {t(PROFILE_LABEL_KEYS[status])}
        {status === 'PENDING_REVIEW' && pendingCount > 0 && <span className="admin-count admin-count--alert">{pendingCount}</span>}
      </span>
    ),
  }));

  return (
    <div>
      <Typography.Paragraph type="secondary" style={{ marginTop: -4 }}>
        {t('admin.doctors.profilesHint')}
      </Typography.Paragraph>
      <Flex className="admin-toolbar" gap={12} wrap justify="space-between" align="center">
        <div className="admin-scroll-x">
          <Segmented options={options} value={profileStatus} onChange={onProfileStatusChange} aria-label={t('admin.doctors.profilesTitle')} />
        </div>
        <Flex gap={8} wrap style={{ flex: '1 1 260px', justifyContent: 'flex-end' }}>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t('admin.doctors.searchPlaceholder')}
            aria-label={t('admin.doctors.searchProfiles')}
            style={{ flex: '1 1 220px', maxWidth: 340 }}
          />
          <Button icon={<ReloadOutlined spin={fetching} />} onClick={onRetry}>
            {t('common.actions.refresh')}
          </Button>
        </Flex>
      </Flex>

      {error && !profiles.length ? (
        <Alert
          type="error"
          showIcon
          title={t('admin.doctors.errors.loadProfiles')}
          description={getErrorMessage(error)}
          action={<Button size="small" onClick={onRetry}>{t('common.actions.retry')}</Button>}
        />
      ) : (
        <DataView
          columns={columns}
          data={profiles}
          loading={loading}
          renderCard={renderCard}
          resetKey={`${profileStatus}|${search}`}
          scrollX={1000}
          ariaLabel={t('admin.doctors.profilesTitle')}
          emptyText={search ? t('admin.doctors.emptyFiltered') : t(PROFILE_EMPTY_KEYS[profileStatus])}
        />
      )}
    </div>
  );
}
