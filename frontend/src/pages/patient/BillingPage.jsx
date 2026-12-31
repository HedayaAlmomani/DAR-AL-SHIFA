import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Col, Empty, Flex, Grid, Row, Segmented, Skeleton, Table, Tag, Tooltip, Typography, theme } from 'antd';
import {
  CalendarOutlined, CreditCardOutlined, FieldTimeOutlined, FileTextOutlined, HistoryOutlined, NumberOutlined,
  ReloadOutlined, RollbackOutlined, ShopOutlined, WalletOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import StatCard from '../../components/common/StatCard';
import StatusTag from '../../components/common/StatusTag';
import ErrorState from '../../components/common/ErrorState';
import DoctorAvatar from '../../components/common/DoctorAvatar';
import RefundModal from '../../components/billing/RefundModal';
import PaymentMobileCard from '../../components/billing/PaymentMobileCard';
import PaymentMethod from '../../components/billing/PaymentMethod';
import { PayAtClinicTag } from '../../components/billing/PayAtClinic';
import { Amount } from '../../components/billing/FeeBreakdown';
import { useBillingAppointments, useMyPayments, useOutstanding } from '../../components/billing/usePayments';
import {
  feeBreakdown, invoiceNumber, isRefunded, personFromDoctorName, refundBlockReason,
} from '../../components/billing/billingUtils';
import { formatAppointmentDate, formatCurrency, formatDate, formatTime } from '../../utils/format';
import '../../components/billing/billing.css';

// Purple, like the REFUNDED status tag.
const REFUND_COLOR = '#9333ea';
const sum = (list) => list.reduce((acc, p) => acc + feeBreakdown(p).total, 0);

function VisitCountdown({ days }) {
  const { t } = useTranslation();
  const n = Number(days);
  if (!Number.isFinite(n)) return null;
  const label = n <= 0 ? t('billing.due.today') : n === 1 ? t('billing.due.tomorrow') : t('billing.due.inDays', { count: n });
  return (
    <Tag color={n <= 1 ? 'blue' : 'default'} variant="filled" icon={<FieldTimeOutlined />} style={{ marginInlineEnd: 0 }}>
      {label}
    </Tag>
  );
}

// Confirmed visits still to be paid. Nothing is paid here: the patient pays at the clinic, at the visit.
function DueAtVisits({ appointments, total }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Card className="surface-card" style={{ marginBottom: 20 }} data-testid="due-at-visits">
      <Flex justify="space-between" align="flex-start" gap={12} wrap style={{ marginBottom: 16 }}>
        <Flex vertical gap={4} style={{ minWidth: 0, flex: '1 1 260px' }}>
          <Typography.Title level={5} style={{ margin: 0 }}>
            <ShopOutlined style={{ color: 'var(--app-secondary)', marginInlineEnd: 8 }} />
            {t('billing.due.title')}
          </Typography.Title>
          <Typography.Text type="secondary">{t('billing.due.subtitle')}</Typography.Text>
        </Flex>
        <Flex vertical align="flex-end" gap={2}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('billing.due.total')}</Typography.Text>
          <Amount value={total} style={{ fontWeight: 700, fontSize: 18 }} />
        </Flex>
      </Flex>
      <Flex vertical gap={10}>
        {appointments.map((a) => (
          <Flex key={a.id} className="billing-due-row" align="center" justify="space-between" gap={12} wrap>
            <Flex align="center" gap={12} style={{ minWidth: 0, flex: '1 1 220px' }}>
              <DoctorAvatar person={personFromDoctorName(a.doctorName)} size={40} />
              <div style={{ minWidth: 0 }}>
                <Typography.Text strong style={{ display: 'block' }}>{a.doctorName}</Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>{a.specialisation}</Typography.Text>
              </div>
            </Flex>
            <Flex vertical gap={4} align="flex-start" style={{ flex: '1 1 160px' }}>
              <Typography.Text>
                <CalendarOutlined style={{ color: 'var(--app-text-secondary)', marginInlineEnd: 6 }} />
                {formatAppointmentDate(a.date, 'DD MMM YYYY')}, <span className="text-ltr">{formatTime(a.time)}</span>
              </Typography.Text>
              <VisitCountdown days={a.daysUntilVisit} />
            </Flex>
            <Flex align="center" gap={10} wrap>
              <Amount value={a.totalAmount ?? a.consultationFee} style={{ fontWeight: 700 }} />
              <PayAtClinicTag style={{ marginInlineEnd: 0 }} />
            </Flex>
          </Flex>
        ))}
      </Flex>
      <Flex justify="flex-end" style={{ marginTop: 12 }}>
        <Button type="link" onClick={() => navigate('/my-appointments')} style={{ paddingInline: 0 }}>
          {t('billing.shared.myAppointments')}
        </Button>
      </Flex>
    </Card>
  );
}

export default function BillingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const isPhone = !screens.md;
  const paymentsQuery = useMyPayments();
  const appointmentsQuery = useBillingAppointments();
  const outstandingQuery = useOutstanding();
  const [filter, setFilter] = useState('all');
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const closeRefund = useCallback(() => setRefundOpen(false), []);

  const payments = useMemo(() => paymentsQuery.data ?? [], [paymentsQuery.data]);
  const appointmentStatus = useMemo(
    () => new Map((appointmentsQuery.data ?? []).map((a) => [Number(a.id), a.status])),
    [appointmentsQuery.data]
  );

  const stats = useMemo(() => {
    const refunded = payments.filter(isRefunded);
    const paid = payments.filter((p) => !isRefunded(p));
    const last = payments.reduce((latest, p) => (!latest || new Date(p.paidAt) > new Date(latest) ? p.paidAt : latest), null);
    return { paid, refunded, paidTotal: sum(paid), refundedTotal: sum(refunded), last };
  }, [payments]);

  const visible = useMemo(() => {
    if (filter === 'paid') return stats.paid;
    if (filter === 'refunded') return stats.refunded;
    return payments;
  }, [filter, payments, stats]);

  const dueVisits = outstandingQuery.data?.unpaidAppointments ?? [];
  const dueTotal = Number(outstandingQuery.data?.totalOutstanding) || 0;

  const openInvoice = (p) => navigate(`/patient/billing/invoice/${p.id}`);
  const openRefund = (p) => {
    setRefundTarget(p);
    setRefundOpen(true);
  };

  const refresh = () => {
    paymentsQuery.refetch();
    appointmentsQuery.refetch();
    outstandingQuery.refetch();
  };

  // Invoice for every payment; "Cancel & refund" only for old online card payments that are not refunded yet.
  const renderActions = (p) => {
    const reason = refundBlockReason(p, appointmentStatus.get(Number(p.appointmentId)));
    const actions = [
      <Button key="invoice" icon={<FileTextOutlined />} onClick={() => openInvoice(p)}>
        {t('billing.shared.viewInvoice')}
      </Button>,
    ];
    if (reason === null || reason === 'visitTookPlace') {
      const refundButton = (
        <Button key="refund" danger icon={<RollbackOutlined />} disabled={!!reason} onClick={() => openRefund(p)}>
          {t('billing.list.refund')}
        </Button>
      );
      actions.push(
        reason ? <Tooltip key="refund" title={t('billing.list.refundBlocked.visitTookPlace')}>{refundButton}</Tooltip> : refundButton
      );
    }
    return actions;
  };

  const columns = [
    {
      title: t('billing.shared.invoiceNo'),
      dataIndex: 'id',
      key: 'invoice',
      width: 130,
      render: (id, p) => (
        <Button type="link" onClick={() => openInvoice(p)} style={{ paddingInline: 0 }}>
          <span className="billing-invoice-no text-ltr">{invoiceNumber(id)}</span>
        </Button>
      ),
    },
    {
      title: t('billing.shared.doctor'),
      key: 'doctor',
      render: (_, p) => (
        <Flex align="center" gap={10}>
          <DoctorAvatar person={personFromDoctorName(p.doctorName)} size={36} />
          <div style={{ minWidth: 0 }}>
            <Typography.Text strong style={{ display: 'block' }}>{p.doctorName}</Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>{p.specialisation}</Typography.Text>
          </div>
        </Flex>
      ),
    },
    {
      title: t('billing.shared.appointment'),
      key: 'appointment',
      render: (_, p) => (
        <div>
          <div>{formatAppointmentDate(p.date, 'DD MMM YYYY')}</div>
          <Typography.Text type="secondary" className="text-ltr" style={{ fontSize: 12 }}>{formatTime(p.time)}</Typography.Text>
        </div>
      ),
    },
    {
      title: t('billing.shared.datePaid'),
      dataIndex: 'paidAt',
      key: 'paidAt',
      render: (v) => formatDate(v),
      sorter: (a, b) => new Date(a.paidAt) - new Date(b.paidAt),
    },
    {
      title: t('billing.shared.paymentMethod'),
      key: 'method',
      render: (_, p) => <PaymentMethod payment={p} withIcon />,
    },
    {
      title: t('billing.shared.amount'),
      key: 'amount',
      align: 'end',
      render: (_, p) => <Amount value={feeBreakdown(p).total} style={{ fontWeight: 600 }} />,
      sorter: (a, b) => feeBreakdown(a).total - feeBreakdown(b).total,
    },
    {
      title: t('billing.shared.status'),
      key: 'status',
      render: (_, p) => (
        <Flex vertical gap={2} align="flex-start">
          <StatusTag status={p.status} />
          {isRefunded(p) && p.refundedAt && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t('billing.shared.refundedOn', { date: formatDate(p.refundedAt) })}
            </Typography.Text>
          )}
        </Flex>
      ),
    },
    {
      title: t('billing.shared.actions'),
      key: 'actions',
      align: 'end',
      render: (_, p) => <Flex gap={8} justify="flex-end">{renderActions(p)}</Flex>,
    },
  ];

  const filterOptions = [
    { value: 'all', label: `${t('billing.list.filterAll')} (${payments.length})` },
    { value: 'paid', label: `${t('billing.list.filterPaid')} (${stats.paid.length})` },
    { value: 'refunded', label: `${t('billing.list.filterRefunded')} (${stats.refunded.length})` },
  ];

  let list;
  if (paymentsQuery.isPending) {
    list = <Skeleton active paragraph={{ rows: 6 }} />;
  } else if (paymentsQuery.isError) {
    list = <ErrorState error={paymentsQuery.error} onRetry={paymentsQuery.refetch} />;
  } else if (payments.length === 0) {
    list = (
      <Empty
        image={<CreditCardOutlined style={{ fontSize: 56, color: 'var(--app-text-secondary)', opacity: 0.5 }} />}
        description={
          <Flex vertical gap={4}>
            <Typography.Text strong>{t('billing.list.empty')}</Typography.Text>
            <Typography.Text type="secondary">{t('billing.list.emptyHint')}</Typography.Text>
          </Flex>
        }
        style={{ padding: '32px 0' }}
      >
        <Button type="primary" onClick={() => navigate('/my-appointments')}>{t('billing.shared.myAppointments')}</Button>
      </Empty>
    );
  } else if (isPhone) {
    list = visible.length ? (
      <Flex vertical gap={12}>
        {visible.map((p) => (
          <PaymentMobileCard key={p.id} payment={p} actions={renderActions(p)} />
        ))}
      </Flex>
    ) : (
      <Empty description={t('billing.list.noMatch')} />
    );
  } else {
    list = (
      <Table
        rowKey="id"
        columns={columns}
        dataSource={visible}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        scroll={{ x: 1180 }}
        locale={{ emptyText: <Empty description={t('billing.list.noMatch')} /> }}
      />
    );
  }

  return (
    <>
      <PageHeader
        title={t('billing.billing.title')}
        subtitle={t('billing.billing.subtitle')}
        icon={<CreditCardOutlined />}
        extra={
          <>
            <Button icon={<HistoryOutlined />} onClick={() => navigate('/payment-history')}>
              {t('billing.billing.paymentHistory')}
            </Button>
            <Tooltip title={t('common.actions.refresh')}>
              <Button
                icon={<ReloadOutlined />}
                aria-label={t('common.actions.refresh')}
                loading={paymentsQuery.isFetching && !paymentsQuery.isPending}
                onClick={refresh}
              />
            </Tooltip>
          </>
        }
      />

      <Alert
        type="info"
        showIcon
        icon={<ShopOutlined />}
        style={{ marginBottom: 20 }}
        title={t('billing.clinic.title')}
        description={t('billing.clinic.billingNote')}
      />

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<WalletOutlined />}
            label={t('billing.stats.totalPaid')}
            value={<span className="billing-amount">{formatCurrency(stats.paidTotal)}</span>}
            hint={t('billing.stats.totalPaidHint', { count: stats.paid.length })}
            color="var(--app-primary)"
            loading={paymentsQuery.isPending}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<RollbackOutlined />}
            label={t('billing.stats.refunded')}
            value={<span className="billing-amount">{formatCurrency(stats.refundedTotal)}</span>}
            hint={t('billing.stats.refundedHint', { count: stats.refunded.length })}
            color={REFUND_COLOR}
            loading={paymentsQuery.isPending}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<NumberOutlined />}
            label={t('billing.stats.payments')}
            value={payments.length}
            hint={stats.last ? t('billing.stats.lastPayment', { date: formatDate(stats.last) }) : t('billing.stats.noPaymentsYet')}
            color="var(--app-secondary)"
            loading={paymentsQuery.isPending}
          />
        </Col>
        <Col xs={24} sm={12} xl={6}>
          <StatCard
            icon={<ShopOutlined />}
            label={t('billing.stats.dueAtClinic')}
            value={outstandingQuery.isError ? '—' : <span className="billing-amount">{formatCurrency(dueTotal)}</span>}
            hint={dueVisits.length ? t('billing.stats.dueAtClinicHint', { count: dueVisits.length }) : t('billing.stats.nothingDue')}
            color={dueVisits.length ? token.colorInfo : token.colorTextSecondary}
            loading={outstandingQuery.isPending}
          />
        </Col>
      </Row>

      {dueVisits.length > 0 && <DueAtVisits appointments={dueVisits} total={dueTotal} />}

      <Card className="surface-card">
        <Flex justify="space-between" align="center" gap={12} wrap style={{ marginBottom: 16 }}>
          <Typography.Title level={5} style={{ margin: 0 }}>{t('billing.list.title')}</Typography.Title>
          {payments.length > 0 && (
            <Segmented
              options={filterOptions}
              value={filter}
              onChange={setFilter}
              aria-label={t('billing.list.filterLabel')}
            />
          )}
        </Flex>
        {list}
      </Card>

      <RefundModal open={refundOpen} payment={refundTarget} onClose={closeRefund} />
    </>
  );
}
