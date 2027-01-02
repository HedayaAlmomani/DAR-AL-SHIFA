import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Col, ConfigProvider, Empty, Flex, Grid, Row, Segmented, Skeleton, Table, Tag, Tooltip, Typography } from 'antd';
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
import { COMPACT_THEME } from '../../theme/compactTheme';
import '../../components/billing/billing.css';
import '../../components/billing/billingPage.css';

// Stat tile colours come from the Settings theme: a blend of the two brand colours for refunds.
const REFUND_TONE = 'color-mix(in srgb, var(--app-primary), var(--app-secondary))';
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

// Card heading: tinted icon, title, optional subtitle and something on the far side.
function SectionHead({ icon, tone = 'var(--app-primary)', title, subtitle, extra, className = '' }) {
  return (
    <div className={`billing-page__head ${className}`.trim()}>
      <span className="billing-page__head-icon" style={{ '--tone': tone }} aria-hidden="true">{icon}</span>
      <div className="billing-page__head-text">
        <Typography.Title level={5} className="billing-page__title">{title}</Typography.Title>
        {subtitle && <span className="billing-page__subtitle">{subtitle}</span>}
      </div>
      {extra}
    </div>
  );
}

// Doctor avatar with name and speciality; both are typed text, so <bdi> keeps their own direction.
function DoctorCell({ name, specialisation, size = 30 }) {
  return (
    <div className="billing-page__doctor">
      <DoctorAvatar person={personFromDoctorName(name)} size={size} />
      <div className="billing-page__doctor-text">
        <bdi className="billing-page__name">{name}</bdi>
        {specialisation && <bdi className="billing-page__sub">{specialisation}</bdi>}
      </div>
    </div>
  );
}

// Confirmed visits still to be paid. Nothing is paid here: the patient pays at the clinic, at the visit.
function DueAtVisits({ appointments, total }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Card className="surface-card billing-page__card" data-testid="due-at-visits">
      <SectionHead
        icon={<ShopOutlined />}
        tone="var(--app-secondary)"
        title={t('billing.due.title')}
        subtitle={t('billing.due.subtitle')}
        extra={
          <div className="billing-page__due-total">
            <span className="billing-page__due-total-label">{t('billing.due.total')}</span>
            <span className="billing-page__due-total-value"><Amount value={total} /></span>
          </div>
        }
      />
      <div className="billing-page__due-list">
        {appointments.map((a) => (
          <div key={a.id} className="billing-page__due-row">
            <DoctorCell name={a.doctorName} specialisation={a.specialisation} size={32} />
            <div className="billing-page__due-when">
              <span className="billing-page__when">
                <CalendarOutlined aria-hidden="true" />
                <span>
                  {formatAppointmentDate(a.date, 'DD MMM YYYY')}, <span className="text-ltr">{formatTime(a.time)}</span>
                </span>
              </span>
              <VisitCountdown days={a.daysUntilVisit} />
            </div>
            <div className="billing-page__due-pay">
              <Amount value={a.totalAmount ?? a.consultationFee} style={{ fontWeight: 700 }} />
              <PayAtClinicTag style={{ marginInlineEnd: 0 }} />
            </div>
          </div>
        ))}
      </div>
      <div className="billing-page__foot">
        <Button type="link" size="small" className="billing-page__link" onClick={() => navigate('/my-appointments')}>
          {t('billing.shared.myAppointments')}
        </Button>
      </div>
    </Card>
  );
}

export default function BillingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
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
  // The table uses small buttons; phone cards keep the regular size for touch.
  const renderActions = (p, size) => {
    const reason = refundBlockReason(p, appointmentStatus.get(Number(p.appointmentId)));
    const actions = [
      <Button key="invoice" size={size} icon={<FileTextOutlined />} onClick={() => openInvoice(p)}>
        {t('billing.shared.viewInvoice')}
      </Button>,
    ];
    if (reason === null || reason === 'visitTookPlace') {
      const refundButton = (
        <Button key="refund" size={size} danger icon={<RollbackOutlined />} disabled={!!reason} onClick={() => openRefund(p)}>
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
      render: (id, p) => (
        <Button type="link" className="billing-page__invoice" onClick={() => openInvoice(p)}>
          <span className="billing-invoice-no text-ltr">{invoiceNumber(id)}</span>
        </Button>
      ),
    },
    {
      title: t('billing.shared.doctor'),
      key: 'doctor',
      render: (_, p) => <DoctorCell name={p.doctorName} specialisation={p.specialisation} />,
    },
    {
      title: t('billing.shared.appointment'),
      key: 'appointment',
      render: (_, p) => (
        <div className="billing-page__cell">
          <span className="billing-page__date">{formatAppointmentDate(p.date, 'DD MMM YYYY')}</span>
          <span className="billing-page__sub text-ltr">{formatTime(p.time)}</span>
        </div>
      ),
    },
    {
      title: t('billing.shared.datePaid'),
      dataIndex: 'paidAt',
      key: 'paidAt',
      render: (v) => <span className="billing-page__date">{formatDate(v)}</span>,
      sorter: (a, b) => new Date(a.paidAt) - new Date(b.paidAt),
    },
    {
      title: t('billing.shared.paymentMethod'),
      key: 'method',
      render: (_, p) => <span className="billing-page__method"><PaymentMethod payment={p} withIcon /></span>,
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
        <div className="billing-page__status">
          <StatusTag status={p.status} />
          {isRefunded(p) && p.refundedAt && (
            <span className="billing-page__sub">{t('billing.shared.refundedOn', { date: formatDate(p.refundedAt) })}</span>
          )}
        </div>
      ),
    },
    {
      title: t('billing.shared.actions'),
      key: 'actions',
      align: 'end',
      render: (_, p) => <div className="billing-page__actions">{renderActions(p, 'small')}</div>,
    },
  ];

  const filterOptions = [
    { value: 'all', label: `${t('billing.list.filterAll')} (${payments.length})` },
    { value: 'paid', label: `${t('billing.list.filterPaid')} (${stats.paid.length})` },
    { value: 'refunded', label: `${t('billing.list.filterRefunded')} (${stats.refunded.length})` },
  ];

  const noMatch = <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('billing.list.noMatch')} className="billing-page__no-match" />;

  let list;
  if (paymentsQuery.isPending) {
    list = <Skeleton active title={false} paragraph={{ rows: 5 }} className="billing-page__skeleton" />;
  } else if (paymentsQuery.isError) {
    list = <ErrorState error={paymentsQuery.error} onRetry={paymentsQuery.refetch} />;
  } else if (payments.length === 0) {
    list = (
      <Empty
        className="billing-page__empty"
        image={<span className="billing-page__empty-icon"><CreditCardOutlined /></span>}
        description={
          <Flex vertical gap={2}>
            <Typography.Text strong>{t('billing.list.empty')}</Typography.Text>
            <Typography.Text type="secondary" className="billing-page__empty-hint">{t('billing.list.emptyHint')}</Typography.Text>
          </Flex>
        }
      >
        <Button type="primary" onClick={() => navigate('/my-appointments')}>{t('billing.shared.myAppointments')}</Button>
      </Empty>
    );
  } else if (isPhone) {
    list = visible.length ? (
      <div className="billing-page__cards">
        {visible.map((p) => (
          <PaymentMobileCard key={p.id} payment={p} actions={renderActions(p)} />
        ))}
      </div>
    ) : (
      noMatch
    );
  } else {
    list = (
      <Table
        className="billing-page__table"
        size="small"
        rowKey="id"
        columns={columns}
        dataSource={visible}
        pagination={{ pageSize: 10, hideOnSinglePage: true, size: 'small' }}
        scroll={{ x: 'max-content' }}
        locale={{ emptyText: noMatch }}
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

      <ConfigProvider theme={COMPACT_THEME}>
        <div className="billing-page">
          <Alert
            type="info"
            showIcon
            icon={<ShopOutlined />}
            className="billing-page__alert"
            title={t('billing.clinic.title')}
            description={t('billing.clinic.billingNote')}
          />

          <Row gutter={[12, 12]} className="billing-page__kpis">
            <Col xs={12} xl={6}>
              <div className="gradient-banner billing-page__total">
                <div className="billing-page__total-body">
                  <span className="billing-page__total-icon" aria-hidden="true"><WalletOutlined /></span>
                  <div style={{ minWidth: 0 }}>
                    <span className="billing-page__total-label">{t('billing.stats.totalPaid')}</span>
                    {paymentsQuery.isPending ? (
                      <Skeleton.Input active size="small" className="billing-page__total-skeleton" />
                    ) : (
                      <div className="billing-page__total-value">
                        <span className="billing-amount">{formatCurrency(stats.paidTotal)}</span>
                      </div>
                    )}
                    <span className="billing-page__total-hint">{t('billing.stats.totalPaidHint', { count: stats.paid.length })}</span>
                  </div>
                </div>
              </div>
            </Col>
            <Col xs={12} xl={6}>
              <StatCard
                icon={<RollbackOutlined />}
                label={t('billing.stats.refunded')}
                value={<span className="billing-amount">{formatCurrency(stats.refundedTotal)}</span>}
                hint={t('billing.stats.refundedHint', { count: stats.refunded.length })}
                color={REFUND_TONE}
                loading={paymentsQuery.isPending}
              />
            </Col>
            <Col xs={12} xl={6}>
              <StatCard
                icon={<NumberOutlined />}
                label={t('billing.stats.payments')}
                value={payments.length}
                hint={stats.last ? t('billing.stats.lastPayment', { date: formatDate(stats.last) }) : t('billing.stats.noPaymentsYet')}
                color="var(--app-primary)"
                loading={paymentsQuery.isPending}
              />
            </Col>
            <Col xs={12} xl={6}>
              <StatCard
                icon={<ShopOutlined />}
                label={t('billing.stats.dueAtClinic')}
                value={outstandingQuery.isError ? '—' : <span className="billing-amount">{formatCurrency(dueTotal)}</span>}
                hint={dueVisits.length ? t('billing.stats.dueAtClinicHint', { count: dueVisits.length }) : t('billing.stats.nothingDue')}
                color={dueVisits.length ? 'var(--app-secondary)' : 'var(--app-text-secondary)'}
                loading={outstandingQuery.isPending}
              />
            </Col>
          </Row>

          {dueVisits.length > 0 && <DueAtVisits appointments={dueVisits} total={dueTotal} />}

          <Card className="surface-card billing-page__card">
            <SectionHead
              icon={<FileTextOutlined />}
              title={t('billing.list.title')}
              className={isPhone ? 'is-stacked' : ''}
              extra={
                payments.length > 0 && (
                  <Segmented
                    className="billing-page__filter"
                    block={isPhone}
                    options={filterOptions}
                    value={filter}
                    onChange={setFilter}
                    aria-label={t('billing.list.filterLabel')}
                  />
                )
              }
            />
            {list}
          </Card>

          <RefundModal open={refundOpen} payment={refundTarget} onClose={closeRefund} />
        </div>
      </ConfigProvider>
    </>
  );
}
