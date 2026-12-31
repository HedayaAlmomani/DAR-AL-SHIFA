import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AutoComplete, Button, Card, Col, DatePicker, Flex, Input, Row, Select, Space, Typography } from 'antd';
import { AuditOutlined, FilterOutlined, ReloadOutlined, UndoOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import PageHeader from '../../components/common/PageHeader';
import ErrorState from '../../components/common/ErrorState';
import DataView from '../../components/admin/DataView';
import { MetaList } from '../../components/admin/PersonCell';
import { ActorTag, AuditActionTag, AuditTarget } from '../../components/admin/AuditTags';
import { fromNow, humanizeCode, KNOWN_AUDIT_ACTIONS } from '../../components/admin/adminUtils';
import { ACTOR_TYPES, adminApi, adminKeys, AUDIT_TAKE_OPTIONS } from '../../services/admin';
import { formatDateTime } from '../../utils/format';
import '../../components/admin/admin.css';

const DEFAULT_FILTERS = { actorType: '', action: '', take: 100 };

function FieldLabel({ htmlFor, children }) {
  return (
    <label htmlFor={htmlFor} style={{ display: 'block', fontSize: 12, fontWeight: 500, marginBottom: 4, color: 'var(--app-text-secondary)' }}>
      {children}
    </label>
  );
}

export default function AuditLogsPage() {
  const { t } = useTranslation();
  // actorType and take apply at once; the action text applies on "Filter" / Enter (like the original page).
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [actionInput, setActionInput] = useState('');
  const [range, setRange] = useState(null);

  const logsQuery = useQuery({
    queryKey: adminKeys.auditLogs(filters),
    queryFn: () => adminApi.auditLogs(filters),
    placeholderData: keepPreviousData,
  });
  const logs = useMemo(() => logsQuery.data?.logs ?? [], [logsQuery.data]);

  // The backend has no date filter: dates narrow the entries already loaded.
  const rows = useMemo(() => {
    if (!range?.[0] || !range?.[1]) return logs;
    const from = range[0].startOf('day');
    const to = range[1].endOf('day');
    return logs.filter((log) => {
      const at = dayjs(log.createdAt);
      return !at.isBefore(from) && !at.isAfter(to);
    });
  }, [logs, range]);

  const apply = (changes) => setFilters((prev) => ({ ...prev, ...changes }));
  const filterByAction = (code) => {
    setActionInput(code);
    apply({ action: code });
  };
  const filterByActor = (type) => apply({ actorType: type });
  const reset = () => {
    setFilters(DEFAULT_FILTERS);
    setActionInput('');
    setRange(null);
  };
  const onSubmit = (e) => {
    e.preventDefault();
    apply({ action: actionInput.trim() });
  };

  const actionOptions = useMemo(() => {
    const codes = [...new Set([...KNOWN_AUDIT_ACTIONS, ...logs.map((l) => l.action).filter(Boolean)])];
    const q = actionInput.trim().toLowerCase();
    return codes
      .map((code) => ({ code, label: t(`admin.audit.actions.${code}`, { defaultValue: humanizeCode(code) }) }))
      .filter(({ code, label }) => !q || code.toLowerCase().includes(q) || label.toLowerCase().includes(q))
      .map(({ code, label }) => ({
        value: code,
        label: (
          <Flex justify="space-between" gap={12}>
            <span>{label}</span>
            <span className="admin-code">{code}</span>
          </Flex>
        ),
      }));
  }, [logs, actionInput, t]);

  const actorOptions = [
    { value: '', label: t('admin.audit.allActors') },
    ...ACTOR_TYPES.map((type) => ({ value: type, label: t(`admin.audit.actors.${type}`) })),
  ];

  const hasFilters = filters.actorType || filters.action || range || filters.take !== DEFAULT_FILTERS.take;

  const whenCell = (log) => (
    <div>
      <div style={{ whiteSpace: 'nowrap' }}>{formatDateTime(log.createdAt)}</div>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>{fromNow(log.createdAt)}</Typography.Text>
    </div>
  );

  const actorCell = (log) => (
    <Flex vertical gap={2} align="flex-start">
      <ActorTag actorType={log.actorType} onClick={filterByActor} />
      {log.actorName && (
        <Typography.Text type="secondary" className="text-ltr" style={{ fontSize: 12, overflowWrap: 'anywhere' }}>
          {log.actorName}
        </Typography.Text>
      )}
    </Flex>
  );

  const actionCell = (log) => (
    <Flex vertical gap={2} align="flex-start">
      <AuditActionTag action={log.action} onClick={filterByAction} />
      <span className="admin-code">{log.action}</span>
    </Flex>
  );

  const columns = [
    {
      title: t('admin.audit.columns.when'),
      dataIndex: 'createdAt',
      width: 190,
      sorter: (a, b) => String(a.createdAt).localeCompare(String(b.createdAt)),
      render: (_, log) => whenCell(log),
    },
    { title: t('admin.audit.columns.actor'), key: 'actor', width: 200, render: (_, log) => actorCell(log) },
    { title: t('admin.audit.columns.action'), key: 'action', width: 230, render: (_, log) => actionCell(log) },
    { title: t('admin.audit.columns.target'), key: 'target', width: 140, render: (_, log) => <AuditTarget log={log} /> },
    {
      title: t('admin.audit.columns.details'),
      dataIndex: 'details',
      render: (value) => value || '—',
    },
  ];

  const renderCard = (log) => (
    <>
      <Flex justify="space-between" align="flex-start" gap={8} wrap>
        {actionCell(log)}
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>{fromNow(log.createdAt)}</Typography.Text>
      </Flex>
      <MetaList
        items={[
          { key: 'when', label: t('admin.audit.columns.when'), value: formatDateTime(log.createdAt) },
          { key: 'actor', label: t('admin.audit.columns.actor'), value: actorCell(log) },
          { key: 'target', label: t('admin.audit.columns.target'), value: <AuditTarget log={log} /> },
          { key: 'details', label: t('admin.audit.columns.details'), value: log.details || '—' },
        ]}
      />
    </>
  );

  return (
    <div>
      <PageHeader
        icon={<AuditOutlined />}
        title={t('admin.audit.title')}
        subtitle={t('admin.audit.subtitle')}
        extra={
          <Button icon={<ReloadOutlined spin={logsQuery.isFetching} />} onClick={() => logsQuery.refetch()}>
            {t('common.actions.refresh')}
          </Button>
        }
      />

      <Card className="surface-card" style={{ marginBottom: 20 }}>
        <form onSubmit={onSubmit} aria-label={t('admin.audit.filtersLabel')}>
          <Row gutter={[12, 12]} align="bottom">
            <Col xs={24} sm={12} lg={5}>
              <FieldLabel htmlFor="audit-actor">{t('admin.audit.actor')}</FieldLabel>
              <Select
                id="audit-actor"
                aria-label={t('admin.audit.filterActorAria')}
                value={filters.actorType}
                options={actorOptions}
                onChange={(value) => apply({ actorType: value })}
                style={{ width: '100%' }}
              />
            </Col>
            <Col xs={24} sm={12} lg={7}>
              <FieldLabel htmlFor="audit-action">{t('admin.audit.action')}</FieldLabel>
              <AutoComplete
                value={actionInput}
                options={actionOptions}
                onChange={(value) => setActionInput(value ?? '')}
                onSelect={filterByAction}
                onClear={() => apply({ action: '' })}
                allowClear
                popupMatchSelectWidth={false}
                style={{ width: '100%' }}
              >
                <Input id="audit-action" aria-label={t('admin.audit.filterActionAria')} placeholder={t('admin.audit.actionPlaceholder')} />
              </AutoComplete>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <FieldLabel>{t('admin.audit.date')}</FieldLabel>
              <DatePicker.RangePicker
                value={range}
                onChange={(value) => setRange(value)}
                allowEmpty={[true, true]}
                style={{ width: '100%' }}
                aria-label={t('admin.audit.date')}
              />
            </Col>
            <Col xs={24} sm={12} lg={3}>
              <FieldLabel htmlFor="audit-take">{t('admin.audit.show')}</FieldLabel>
              <Select
                id="audit-take"
                value={filters.take}
                onChange={(value) => apply({ take: value })}
                options={AUDIT_TAKE_OPTIONS.map((n) => ({ value: n, label: t('admin.audit.latest', { count: n }) }))}
                style={{ width: '100%' }}
              />
            </Col>
            <Col xs={24} lg={3}>
              <Space.Compact block>
                <Button type="primary" htmlType="submit" icon={<FilterOutlined />} style={{ flex: 1 }}>
                  {t('common.actions.filter')}
                </Button>
                <Button icon={<UndoOutlined />} onClick={reset} disabled={!hasFilters && !actionInput} aria-label={t('common.actions.reset')} />
              </Space.Compact>
            </Col>
          </Row>
          {range && (
            <Typography.Paragraph type="secondary" style={{ margin: '12px 0 0', fontSize: 12 }}>
              {t('admin.audit.dateHint', { count: filters.take })}
            </Typography.Paragraph>
          )}
        </form>
      </Card>

      <Card className="surface-card">
        {logsQuery.error && !logs.length ? (
          <ErrorState error={logsQuery.error} onRetry={() => logsQuery.refetch()} title={t('admin.audit.loadError')} />
        ) : (
          <DataView
            columns={columns}
            data={rows}
            loading={logsQuery.isLoading || (logsQuery.isFetching && logsQuery.isPlaceholderData)}
            renderCard={renderCard}
            resetKey={JSON.stringify([filters, range && range.map((d) => d?.valueOf())])}
            scrollX={1000}
            pageSize={20}
            ariaLabel={t('admin.audit.title')}
            emptyText={hasFilters ? t('admin.audit.emptyFiltered') : t('admin.audit.empty')}
            emptyExtra={hasFilters && <Button onClick={reset}>{t('admin.common.clearFilters')}</Button>}
          />
        )}
      </Card>
    </div>
  );
}
