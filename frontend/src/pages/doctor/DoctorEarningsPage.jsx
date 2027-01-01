import { useMemo, useState } from 'react';
import {
  Button, Card, Col, ConfigProvider, DatePicker, Empty, Grid, Input, Row, Segmented, Skeleton, Table, Tag,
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
import { COMPACT_THEME } from '../../theme/compactTheme';
import '../../components/doctor/earnings.css';

// Cash and card at the clinic take the theme's secondary and primary colours; the old online checkout stays neutral.
const METHOD_TONE = { CASH: 'var(--app-secondary)', CARD: 'var(--app-primary)' };

// How the visit was paid: cash or card at the clinic, or the old online checkout.
function MethodTag({ method }) {
  const { t } = useTranslation();
  if (!method) return null;
  const tone = METHOD_TONE[method];
  return (
    <Tag variant="filled" className={`earn__method${tone ? ' is-toned' : ''}`} style={tone ? { '--tone': tone } : undefined}>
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
      width: 130,
      render: (id) => <span className="earn__id text-ltr">#{id}</span>,
    },
    { title: t('doctor.earnings.patientName'), dataIndex: 'patientName', render: (name) => <span className="earn__name">{name}</span> },
    {
      title: t('doctor.earnings.datePaid'),
      dataIndex: 'day',
      width: 150,
      sorter: (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0),
      render: (_, e) => (e.parsed ? format(e.parsed, 'DD MMM YYYY') : e.date || '—'),
    },
    {
      title: t('doctor.earnings.amount'),
      dataIndex: 'amount',
      width: 140,
      align: 'end',
      sorter: (a, b) => (Number(a.amount) || 0) - (Number(b.amount) || 0),
      render: (amount) => <span className="earn__amount">{formatCurrency(amount)}</span>,
    },
    {
      title: t('doctor.common.status'),
      dataIndex: 'status',
      width: 190,
      render: (_, e) => (
        <div className="earn__status">
          <StatusTag status="PAID" />
          <MethodTag method={e.method} />
        </div>
      ),
    },
  ];

  const emptyText = earnings.length === 0 ? t('doctor.earnings.emptyAll') : t('doctor.earnings.emptyFiltered');

  if (query.isError) {
    return (
      <ConfigProvider theme={COMPACT_THEME}>
        <div className="earn">
          <PageHeader icon={<DollarOutlined />} title={t('doctor.earnings.title')} subtitle={t('doctor.earnings.subtitle')} />
          <ErrorState error={query.error} title={t('doctor.earnings.loadError')} onRetry={query.refetch} />
        </div>
      </ConfigProvider>
    );
  }

  const recordCell = (e) => (
    <Card key={e.rowKey} size="small" className="earn__item">
      <div className="earn__item-head">
        <div style={{ minWidth: 0 }}>
          <span className="earn__name">{e.patientName}</span>
          <span className="earn__sub">
            <span className="text-ltr">#{e.appointmentId}</span> · {e.parsed ? format(e.parsed, 'DD MMM YYYY') : e.date}
          </span>
        </div>
        <span className="earn__amount">{formatCurrency(e.amount)}</span>
      </div>
      <div className="earn__status">
        <StatusTag status="PAID" />
        <MethodTag method={e.method} />
      </div>
    </Card>
  );

  return (
    <ConfigProvider theme={COMPACT_THEME}>
      <div className="earn">
        <PageHeader icon={<DollarOutlined />} title={t('doctor.earnings.title')} subtitle={t('doctor.earnings.subtitle')} />

        <Row gutter={[12, 12]} className="earn__kpis">
          <Col xs={24} sm={12} xl={6}>
            <div className="gradient-banner earn__total">
              <div className="earn__total-body">
                <span className="earn__total-icon" aria-hidden="true"><WalletOutlined /></span>
                <div style={{ minWidth: 0 }}>
                  <span className="earn__total-label">{t('doctor.earnings.totalPaid')}</span>
                  {query.isLoading ? (
                    <Skeleton.Input active size="small" className="earn__total-skeleton" />
                  ) : (
                    <div className="earn__total-value" data-testid="earnings-total">{formatCurrency(total)}</div>
                  )}
                  <span className="earn__total-hint">{t('doctor.earnings.paidCount', { count: earnings.length })}</span>
                </div>
              </div>
            </div>
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <StatCard
              icon={<CalendarOutlined />}
              label={t('doctor.earnings.thisMonth')}
              value={formatCurrency(monthTotal)}
              hint={periodLabel}
              loading={query.isLoading}
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <StatCard
              icon={<FileDoneOutlined />}
              label={t('doctor.earnings.paidAppointments')}
              value={earnings.length}
              hint={t('doctor.earnings.thisMonthCount', { count: thisMonth.length })}
              color="var(--app-secondary)"
              loading={query.isLoading}
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <StatCard
              icon={<RiseOutlined />}
              label={t('doctor.earnings.average')}
              value={formatCurrency(average)}
              hint={t('doctor.earnings.averageHint')}
              color="color-mix(in srgb, var(--app-primary), var(--app-secondary))"
              loading={query.isLoading}
            />
          </Col>
        </Row>

        <Card
          size="small"
          className="surface-card earn__card earn__chart-card"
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
          {query.isLoading ? <Skeleton active paragraph={{ rows: 4 }} /> : <EarningsChart months={months} />}
          <span className="earn__note">{t('doctor.earnings.chartNote')}</span>
        </Card>

        <Card
          size="small"
          className="surface-card earn__card"
          title={t('doctor.earnings.byAppointment')}
          extra={<span className="earn__records">{t('doctor.earnings.records', { count: filtered.length })}</span>}
        >
          <div className={`earn__toolbar${screens.md ? '' : ' is-compact'}`}>
            <DatePicker.RangePicker
              value={range}
              onChange={(v) => setRange(v)}
              allowEmpty={[true, true]}
              placeholder={[t('doctor.common.from'), t('doctor.common.to')]}
              aria-label={t('doctor.earnings.dateRange')}
            />
            <Input
              allowClear
              prefix={<SearchOutlined />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('doctor.earnings.searchPlaceholder')}
              aria-label={t('doctor.earnings.searchPlaceholder')}
            />
            {hasFilters && (
              <Button onClick={() => { setRange(null); setSearch(''); }}>{t('common.actions.clear')}</Button>
            )}
            {hasFilters && (
              <span className="earn__filtered">
                {t('doctor.earnings.filteredTotal', { amount: formatCurrency(filteredTotal) })}
              </span>
            )}
          </div>

          {query.isLoading ? (
            <Skeleton active paragraph={{ rows: 5 }} />
          ) : filtered.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} className="earn__empty" />
          ) : screens.md ? (
            <Table
              className="earn__table"
              size="small"
              rowKey="rowKey"
              columns={columns}
              dataSource={filtered}
              scroll={{ x: 680 }}
              pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false, size: 'small' }}
              summary={() => (
                <Table.Summary.Row className="earn__total-row">
                  <Table.Summary.Cell index={0} colSpan={3}>{t('doctor.earnings.tableTotal')}</Table.Summary.Cell>
                  <Table.Summary.Cell index={3} align="end">
                    {formatCurrency(filteredTotal)}
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={4} />
                </Table.Summary.Row>
              )}
            />
          ) : (
            <div className="earn__cards">
              {filtered.map(recordCell)}
              <div className="earn__cards-total">
                <span>{t('doctor.earnings.tableTotal')}</span>
                <span>{formatCurrency(filteredTotal)}</span>
              </div>
            </div>
          )}
        </Card>
      </div>
    </ConfigProvider>
  );
}
