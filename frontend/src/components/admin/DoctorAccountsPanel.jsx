import { Alert, Button, Flex, Input, Segmented, Tag, Typography } from 'antd';
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import StatusTag from '../common/StatusTag';
import ActionButtons from './ActionButtons';
import DataView from './DataView';
import PersonCell, { MetaList } from './PersonCell';
import { ACCOUNT_FILTERS, doctorAccountActions, isDeletedDoctor } from './adminUtils';
import { getErrorMessage } from '../../services/api';
import { doctorName, formatDate, fullName } from '../../utils/format';
import './admin.css';

const byText = (pick) => (a, b) => String(pick(a) || '').localeCompare(String(pick(b) || ''));

export default function DoctorAccountsPanel({
  doctors,
  filtered,
  counts,
  loading,
  fetching,
  error,
  onRetry,
  filter,
  onFilterChange,
  search,
  onSearchChange,
  onView,
  actions,
  showClinic,
}) {
  const { t } = useTranslation();

  const itemsFor = (doctor, compact) => [
    { key: 'view', label: t('admin.common.viewDetails'), onClick: () => onView(doctor) },
    ...doctorAccountActions(doctor).map((type) => ({
      key: type,
      label: t(`admin.doctors.actions.${type}`),
      loading: actions.pendingFor(doctor.id) === type,
      disabled: !!actions.pendingFor(doctor.id) && actions.pendingFor(doctor.id) !== type,
      solid: !compact && type === 'approve',
      onClick: () => actions.run(type, doctor),
    })),
  ];

  const statusCell = (doctor) => (
    <Flex gap={4} wrap>
      <StatusTag status={doctor.status} />
      {isDeletedDoctor(doctor) && <Tag variant="filled">{t('admin.common.deleted')}</Tag>}
    </Flex>
  );

  const columns = [
    {
      title: t('admin.doctors.columns.doctor'),
      key: 'doctor',
      width: 280,
      sorter: byText(fullName),
      render: (_, d) => <PersonCell person={d} title={doctorName(d)} subtitle={d.email} />,
    },
    {
      title: t('admin.doctors.columns.specialisation'),
      dataIndex: 'specialisation',
      sorter: byText((d) => d.specialisation),
      render: (value) => (value ? <Typography.Text strong style={{ color: 'var(--app-primary)' }}>{value}</Typography.Text> : '—'),
    },
    {
      title: t('admin.doctors.columns.experience'),
      dataIndex: 'experience',
      render: (value) => value || '—',
    },
    showClinic && {
      title: t('admin.doctors.columns.clinic'),
      key: 'clinic',
      render: (_, d) => d.clinic?.name || '—',
    },
    {
      title: t('admin.doctors.columns.registered'),
      dataIndex: 'createdAt',
      sorter: byText((d) => d.createdAt),
      render: (value) => formatDate(value),
    },
    {
      title: t('admin.doctors.columns.status'),
      key: 'status',
      render: (_, d) => statusCell(d),
    },
    {
      title: t('admin.common.actions'),
      key: 'actions',
      align: 'end',
      fixed: 'end',
      width: 150,
      render: (_, d) => <ActionButtons compact justify="flex-end" items={itemsFor(d, true)} />,
    },
  ].filter(Boolean);

  const renderCard = (d) => (
    <>
      <Flex justify="space-between" align="flex-start" gap={8}>
        <PersonCell person={d} title={doctorName(d)} subtitle={d.email} />
        {statusCell(d)}
      </Flex>
      <MetaList
        items={[
          { key: 'spec', label: t('admin.doctors.columns.specialisation'), value: d.specialisation || '—' },
          { key: 'exp', label: t('admin.doctors.columns.experience'), value: d.experience || '—' },
          showClinic && { key: 'clinic', label: t('admin.doctors.columns.clinic'), value: d.clinic?.name || '—' },
          { key: 'reg', label: t('admin.doctors.columns.registered'), value: formatDate(d.createdAt) },
        ]}
      />
      <div style={{ marginTop: 12 }}>
        <ActionButtons items={itemsFor(d, false)} />
      </div>
    </>
  );

  const filterOptions = ACCOUNT_FILTERS.map((f) => ({
    value: f.key,
    label: (
      <span>
        {t(`admin.doctors.filters.${f.key}`)}
        <span className={`admin-count${f.key === 'pending' && counts.pending > 0 ? ' admin-count--alert' : ''}`}>
          {f.key === 'all' ? counts.total : counts[f.key]}
        </span>
      </span>
    ),
  }));

  return (
    <div>
      <Flex className="admin-toolbar" gap={12} wrap justify="space-between" align="center">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t('admin.doctors.searchPlaceholder')}
          aria-label={t('admin.doctors.searchPlaceholder')}
          style={{ flex: '1 1 260px', maxWidth: 420 }}
        />
        <Button icon={<ReloadOutlined spin={fetching} />} onClick={onRetry}>
          {t('common.actions.refresh')}
        </Button>
      </Flex>
      <div className="admin-scroll-x admin-toolbar">
        <Segmented options={filterOptions} value={filter} onChange={onFilterChange} aria-label={t('admin.doctors.filters.label')} />
      </div>

      {error && !doctors.length ? (
        <Alert
          type="error"
          showIcon
          title={t('admin.doctors.errors.load')}
          description={getErrorMessage(error)}
          action={<Button size="small" onClick={onRetry}>{t('common.actions.retry')}</Button>}
        />
      ) : (
        <DataView
          columns={columns}
          data={filtered}
          loading={loading}
          renderCard={renderCard}
          resetKey={`${filter}|${search}`}
          scrollX={showClinic ? 1080 : 960}
          ariaLabel={t('admin.doctors.accountsTitle')}
          emptyText={search || filter !== 'all' ? t('admin.doctors.emptyFiltered') : t('admin.doctors.empty')}
          emptyExtra={
            (search || filter !== 'all') && (
              <Button onClick={() => { onSearchChange(''); onFilterChange('all'); }}>{t('admin.common.clearFilters')}</Button>
            )
          }
        />
      )}
    </div>
  );
}
