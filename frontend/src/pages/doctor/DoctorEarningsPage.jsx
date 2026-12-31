import { useMemo, useState } from 'react';
import {
  Button, Card, Col, DatePicker, Empty, Flex, Grid, Input, Row, Segmented, Skeleton, Space, Table, Tag, Typography,
} from 'antd';
import {
  CalendarOutlined, DollarOutlined, FileDoneOutlined, RiseOutlined, SearchOutlined, WalletOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusTag from '../../components/common/StatusTag';
import ErrorState from '../../components/common/ErrorState';
import EarningsChart from '../../components/doctor/EarningsChart';
import { parseDisplayDate } from '../../components/doctor/doctorUtils';
import { useDayFormat } from '../../components/doctor/useDayFormat';
import { doctorPortalApi, doctorPortalKeys } from '../../services/doctorPortal';
import { formatCurrency } from '../../utils/format';

const METHOD_COLOR = { CASH: 'green', CARD: 'blue', ONLINE_CARD: 'purple' };

// How the visit was paid: cash or card at the clinic, or the old online checkout.
function MethodTag({ method }) {
  const { t } = useTranslation();
  if (!method) return null;
  return (
    <Tag color={METHOD_COLOR[method] || 'default'} variant="filled" style={{ marginInlineEnd: 0 }}>
      {t(`doctor.payment.${method}`, { defaultValue: method })}
    </Tag>
  );
}

const sum = (rows) => rows.reduce((total, e) => total + (Number(e.amount) || 0), 0);

export default function DoctorEarningsPage() {
  const { t } = useTranslation();
  const { locale, format } = useDayFormat();
  const screens = Grid.useBreakpoint();
  const [range, setRange] = useState(null);
  const [search, setSearch] = useState('');
  const [period, setPeriod] = useState('6');

  const query = useQuery({ queryKey: doctorPortalKeys.earnings(), queryFn: doctorPortalApi.earnings });

  // Parse the "Dec 31, 2026" dates once.
  const earnings = useMemo(
    () =>
      (query.data?.data || []).map((e, index) => {
        const parsed = parseDisplayDate(e.date);
        return { ...e, rowKey: `${e.appointmentId}-${index}`, parsed, day: parsed ? parsed.format('YYYY-MM-DD') : '' };
      }),
    [query.data]
  );

  const total = query.data?.total ?? sum(earnings);
  const monthStart = dayjs().startOf('month');
  const monthEnd = dayjs().endOf('month');
  const thisMonth = earnings.filter((e) => e.parsed && !e.parsed.isBefore(monthStart) && !e.parsed.isAfter(monthEnd));
  const monthTotal = sum(thisMonth);
  const average = earnings.length ? total / earnings.length : 0;
  const periodLabel = `${format(monthStart, 'D MMM')} – ${format(monthEnd, 'D MMM YYYY')}`;

  const months = useMemo(() => {
    const current = dayjs().startOf('month');
    let first = current.subtract(Number(period === 'all' ? 5 : period) - 1, 'month');
    if (period === 'all') {
      const earliest = earnings.reduce((min, e) => (e.parsed && (!min || e.parsed.isBefore(min)) ? e.parsed : min), null);
      if (earliest && earliest.startOf('month').isBefore(first)) first = earliest.startOf('month');
    }
    const list = [];
    const long = current.diff(first, 'month') + 1 > 12;
    for (let m = first; !m.isAfter(current); m = m.add(1, 'month')) {
      const key = m.format('YYYY-MM');
      const rows = earnings.filter((e) => e.day.startsWith(key));
      list.push({
        key,
        label: m.locale(locale).format(long ? 'MMM YY' : 'MMM'),
        title: m.locale(locale).format('MMMM YYYY'),
        amount: sum(rows),
        count: rows.length,
        current: m.isSame(current, 'month'),
      });
    }
    return list;
  }, [earnings, period, locale]);

  const filtered = useMemo(() => {
    const from = range?.[0] ? range[0].format('YYYY-MM-DD') : null;
    const to = range?.[1] ? range[1].format('YYYY-MM-DD') : null;
    const term = search.trim().toLowerCase();
    return earnings.filter((e) => {
      if (term && !String(e.patientName || '').toLowerCase().includes(term) && !String(e.appointmentId).includes(term)) return false;
      if (from && (!e.day || e.day < from)) return false;
      if (to && (!e.day || e.day > to)) return false;
      return true;
    });
  }, [earnings, range, search]);

  const hasFilters = !!range || !!search.trim();
  const filteredTotal = sum(filtered);

  const columns = [
    {
      title: t('doctor.earnings.appointmentNo'),
      dataIndex: 'appointmentId',
      width: 150,
      render: (id) => <Typography.Text strong className="text-ltr" style={{ color: 'var(--app-primary)' }}>#{id}</Typography.Text>,
    },
    { title: t('doctor.earnings.patientName'), dataIndex: 'patientName' },
    {
      title: t('doctor.earnings.datePaid'),
      dataIndex: 'day',
      width: 170,
      sorter: (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0),
      render: (_, e) => (e.parsed ? format(e.parsed, 'DD MMM YYYY') : e.date || '—'),
    },
    {
      title: t('doctor.earnings.amount'),
      dataIndex: 'amount',
      width: 170,
      align: 'end',
      sorter: (a, b) => (Number(a.amount) || 0) - (Number(b.amount) || 0),
      render: (amount) => <Typography.Text strong>{formatCurrency(amount)}</Typography.Text>,
    },
    {
      title: t('doctor.common.status'),
      dataIndex: 'status',
      width: 200,
      render: (_, e) => (
        <Space size={4} wrap>
          <StatusTag status="PAID" />
          <MethodTag method={e.method} />
        </Space>
      ),
    },
  ];

  const emptyText = earnings.length === 0 ? t('doctor.earnings.emptyAll') : t('doctor.earnings.emptyFiltered');

  if (query.isError) {
    return (
      <div>
        <PageHeader icon={<DollarOutlined />} title={t('doctor.earnings.title')} subtitle={t('doctor.earnings.subtitle')} />
        <ErrorState error={query.error} title={t('doctor.earnings.loadError')} onRetry={query.refetch} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader icon={<DollarOutlined />} title={t('doctor.earnings.title')} subtitle={t('doctor.earnings.subtitle')} />

      <Row gutter={[20, 20]} style={{ marginBottom: 20 }}>
        <Col xs={24} lg={9}>
          <div className="gradient-banner" style={{ height: '100%', minHeight: 220, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div style={{ position: 'relative', zIndex: 1 }}>
              <Flex align="center" gap={10}>
                <WalletOutlined style={{ fontSize: 22 }} />
                <Typography.Text type="secondary" style={{ fontSize: 15 }}>{t('doctor.earnings.totalPaid')}</Typography.Text>
              </Flex>
              {query.isLoading ? (
                <Skeleton.Input active style={{ marginTop: 18, width: 180 }} />
              ) : (
                <Typography.Title level={2} style={{ margin: '14px 0 0' }} data-testid="earnings-total">
                  {formatCurrency(total)}
                </Typography.Title>
              )}
            </div>
            <Typography.Text type="secondary" style={{ position: 'relative', zIndex: 1 }}>
              {t('doctor.earnings.paidCount', { count: earnings.length })}
            </Typography.Text>
          </div>
        </Col>
        <Col xs={24} lg={15}>
          <Card
            className="surface-card"
            style={{ height: '100%' }}
            title={t('doctor.earnings.byMonth')}
            extra={
              <Segmented
                size="small"
                value={period}
                onChange={setPeriod}
                options={[
                  { value: '6', label: t('doctor.earnings.last6') },
                  { value: '12', label: t('doctor.earnings.last12') },
                  { value: 'all', label: t('doctor.earnings.allTime') },
                ]}
              />
            }
          >
            {query.isLoading ? <Skeleton active paragraph={{ rows: 5 }} /> : <EarningsChart months={months} />}
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12, marginTop: 10 }}>
              {t('doctor.earnings.chartNote')}
            </Typography.Text>
          </Card>
        </Col>
      </Row>

      <Row gutter={[20, 20]} style={{ marginBottom: 20 }}>
        <Col xs={24} md={8}>
          <StatCard
            icon={<CalendarOutlined />}
            label={t('doctor.earnings.thisMonth')}
            value={formatCurrency(monthTotal)}
            hint={periodLabel}
            loading={query.isLoading}
          />
        </Col>
        <Col xs={24} md={8}>
          <StatCard
            icon={<FileDoneOutlined />}
            label={t('doctor.earnings.paidAppointments')}
            value={earnings.length}
            hint={t('doctor.earnings.thisMonthCount', { count: thisMonth.length })}
            color="var(--app-secondary)"
            loading={query.isLoading}
          />
        </Col>
        <Col xs={24} md={8}>
          <StatCard
            icon={<RiseOutlined />}
            label={t('doctor.earnings.average')}
            value={formatCurrency(average)}
            hint={t('doctor.earnings.averageHint')}
            color="#7c3aed"
            loading={query.isLoading}
          />
        </Col>
      </Row>

      <Card
        className="surface-card"
        title={t('doctor.earnings.byAppointment')}
        extra={<Typography.Text type="secondary">{t('doctor.earnings.records', { count: filtered.length })}</Typography.Text>}
      >
        <Flex gap={12} wrap align="center" style={{ marginBottom: 16 }}>
          <DatePicker.RangePicker
            value={range}
            onChange={(v) => setRange(v)}
            allowEmpty={[true, true]}
            placeholder={[t('doctor.common.from'), t('doctor.common.to')]}
            style={{ width: screens.md ? 280 : '100%' }}
            aria-label={t('doctor.earnings.dateRange')}
          />
          <Input
            allowClear
            prefix={<SearchOutlined />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('doctor.earnings.searchPlaceholder')}
            aria-label={t('doctor.earnings.searchPlaceholder')}
            style={{ width: screens.md ? 260 : '100%' }}
          />
          {hasFilters && (
            <Button onClick={() => { setRange(null); setSearch(''); }}>{t('common.actions.clear')}</Button>
          )}
          {hasFilters && (
            <Typography.Text type="secondary" style={{ marginInlineStart: 'auto' }}>
              {t('doctor.earnings.filteredTotal', { amount: formatCurrency(filteredTotal) })}
            </Typography.Text>
          )}
        </Flex>

        {query.isLoading ? (
          <Skeleton active paragraph={{ rows: 5 }} />
        ) : filtered.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} style={{ padding: '24px 0' }} />
        ) : screens.md ? (
          <Table
            rowKey="rowKey"
            columns={columns}
            dataSource={filtered}
            scroll={{ x: 720 }}
            pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
            summary={() => (
              <Table.Summary.Row>
                <Table.Summary.Cell index={0} colSpan={3}>
                  <Typography.Text strong>{t('doctor.earnings.tableTotal')}</Typography.Text>
                </Table.Summary.Cell>
                <Table.Summary.Cell index={3} align="end">
                  <Typography.Text strong>{formatCurrency(filteredTotal)}</Typography.Text>
                </Table.Summary.Cell>
                <Table.Summary.Cell index={4} />
              </Table.Summary.Row>
            )}
          />
        ) : (
          <Flex vertical gap={10}>
            {filtered.map((e) => (
              <div key={e.rowKey} style={{ border: '1px solid var(--app-border)', borderRadius: 12, padding: 14 }}>
                <Flex justify="space-between" align="start" gap={8}>
                  <div style={{ minWidth: 0 }}>
                    <Typography.Text strong style={{ display: 'block' }}>{e.patientName}</Typography.Text>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      <span className="text-ltr">#{e.appointmentId}</span> · {e.parsed ? format(e.parsed, 'DD MMM YYYY') : e.date}
                    </Typography.Text>
                  </div>
                  <Space size={4} wrap style={{ justifyContent: 'flex-end' }}>
                    <StatusTag status="PAID" />
                    <MethodTag method={e.method} />
                  </Space>
                </Flex>
                <Typography.Text strong style={{ display: 'block', marginTop: 8, fontSize: 16 }}>{formatCurrency(e.amount)}</Typography.Text>
              </div>
            ))}
            <Flex justify="space-between" style={{ padding: '4px 2px' }}>
              <Typography.Text strong>{t('doctor.earnings.tableTotal')}</Typography.Text>
              <Typography.Text strong>{formatCurrency(filteredTotal)}</Typography.Text>
            </Flex>
          </Flex>
        )}
      </Card>
    </div>
  );
}
