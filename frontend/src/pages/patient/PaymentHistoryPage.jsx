import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Button, Card, ConfigProvider, Empty, Flex, Grid, Input, Pagination, Select, Skeleton, Table, Tooltip, Typography,
} from 'antd';
import { CreditCardOutlined, DownloadOutlined, EyeOutlined, FileTextOutlined, SearchOutlined, WalletOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import StatusTag from '../../components/common/StatusTag';
import ErrorState from '../../components/common/ErrorState';
import PaymentMobileCard from '../../components/billing/PaymentMobileCard';
import InvoicePreviewModal from '../../components/billing/InvoicePreviewModal';
import { Amount } from '../../components/billing/FeeBreakdown';
import PaymentMethod, { PaymentMethodIcon } from '../../components/billing/PaymentMethod';
import { useMyPayments } from '../../components/billing/usePayments';
import {
  byPaidAtDesc, feeBreakdown, invoiceNumber, isOnlinePayment, isRefunded, paymentMatches, paymentMethod,
} from '../../components/billing/billingUtils';
import { formatCurrency, formatDate } from '../../utils/format';
import { COMPACT_THEME } from '../../theme/compactTheme';
import '../../components/billing/billing.css';
import '../../components/billing/paymentHistory.css';

// Five per page, like the original list.
const PAGE_SIZE = 5;

// The method badge takes the theme's colours, like the doctor's earnings page: secondary for cash at the
// clinic, primary for card at the clinic, muted for the old online checkout.
const METHOD_TONE = { CASH: 'var(--app-secondary)', CARD: 'var(--app-primary)', ONLINE_CARD: 'var(--app-text-secondary)' };

/**
 * Searchable, paginated log of every payment (the original page showed hard-coded sample data;
 * this one is built on GET /payments/my): payments made at the clinic (cash or card) and older
 * online card payments.
 * Names are typed text, often English: <bdi> keeps their own direction on the Arabic page.
 */
export default function PaymentHistoryPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const screens = Grid.useBreakpoint();
  const isPhone = !screens.md;
  const paymentsQuery = useMyPayments();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const payments = useMemo(() => [...(paymentsQuery.data ?? [])].sort(byPaidAtDesc), [paymentsQuery.data]);
  const filtered = useMemo(
    () =>
      payments.filter((p) => {
        if (status === 'paid' && isRefunded(p)) return false;
        if (status === 'refunded' && !isRefunded(p)) return false;
        return paymentMatches(p, search);
      }),
    [payments, search, status]
  );
  const totalShown = useMemo(() => filtered.reduce((acc, p) => acc + feeBreakdown(p).total, 0), [filtered]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const isFiltered = !!search.trim() || status !== 'all';

  const onSearch = (value) => {
    setSearch(value);
    setPage(1);
  };
  const reset = () => {
    setSearch('');
    setStatus('all');
    setPage(1);
  };
  const openPreview = (p) => {
    setPreview(p);
    setPreviewOpen(true);
  };
  const viewInvoice = (p) => navigate(`/patient/billing/invoice/${p.id}`);
  const downloadInvoice = (p) => navigate(`/patient/billing/invoice/${p.id}`, { state: { print: true } });

  // Table rows: small icon buttons with tooltips.
  const tableActions = (p) => (
    <Flex gap={6} justify="flex-end">
      <Tooltip title={t('billing.history.preview')}>
        <Button size="small" icon={<EyeOutlined />} aria-label={t('billing.history.preview')} onClick={() => openPreview(p)} />
      </Tooltip>
      <Tooltip title={t('billing.shared.downloadInvoice')}>
        <Button
          size="small"
          color="primary"
          variant="filled"
          icon={<DownloadOutlined />}
          aria-label={t('billing.shared.downloadInvoice')}
          onClick={() => downloadInvoice(p)}
        />
      </Tooltip>
    </Flex>
  );

  // Phone cards: the same two actions with their labels and no tooltip (a tap would leave it stuck open).
  // One wrapper, so this page lays them out without touching the shared card.
  const cardActions = (p) => [
    <div key="actions" className="pay-history__card-actions">
      <Button icon={<EyeOutlined />} aria-label={t('billing.history.preview')} onClick={() => openPreview(p)}>
        {t('billing.history.preview')}
      </Button>
      <Button
        color="primary"
        variant="filled"
        icon={<DownloadOutlined />}
        aria-label={t('billing.shared.downloadInvoice')}
        onClick={() => downloadInvoice(p)}
      >
        {t('billing.shared.downloadInvoice')}
      </Button>
    </div>,
  ];

  const columns = [
    {
      title: t('billing.shared.invoiceNo'),
      dataIndex: 'id',
      key: 'invoice',
      width: 110,
      render: (id, p) => (
        <Button type="link" className="pay-history__invoice" onClick={() => viewInvoice(p)}>
          <span className="billing-invoice-no text-ltr">{invoiceNumber(id)}</span>
        </Button>
      ),
    },
    {
      title: t('billing.history.doctorName'),
      key: 'doctor',
      render: (_, p) => (
        <div style={{ minWidth: 0 }}>
          <span className="pay-history__name"><bdi>{p.doctorName}</bdi></span>
          {p.specialisation && <span className="pay-history__sub"><bdi>{p.specialisation}</bdi></span>}
        </div>
      ),
    },
    {
      title: t('billing.shared.dateTime'),
      dataIndex: 'paidAt',
      key: 'paidAt',
      render: (v) => (
        <div className="pay-history__when">
          <span className="pay-history__date">{formatDate(v)}</span>
          {v && <span className="pay-history__sub">{formatDate(v, 'hh:mm A')}</span>}
        </div>
      ),
    },
    {
      title: t('billing.shared.paymentMethod'),
      key: 'method',
      render: (_, p) => (
        <div className="pay-history__method">
          <span className="pay-history__method-icon" style={{ '--tone': METHOD_TONE[paymentMethod(p)] }}>
            <PaymentMethodIcon payment={p} />
          </span>
          <div style={{ minWidth: 0 }}>
            <PaymentMethod payment={p} />
            {/* Card details exist only for old online payments; clinic payments show none. */}
            {isOnlinePayment(p) && p.cardName && <span className="pay-history__sub"><bdi>{p.cardName}</bdi></span>}
          </div>
        </div>
      ),
    },
    {
      title: t('billing.shared.amount'),
      key: 'amount',
      align: 'end',
      render: (_, p) => <span className="pay-history__amount"><Amount value={feeBreakdown(p).total} /></span>,
    },
    { title: t('billing.shared.status'), key: 'status', render: (_, p) => <StatusTag status={p.status} /> },
    {
      title: t('billing.shared.actions'),
      key: 'actions',
      align: 'end',
      width: 84,
      render: (_, p) => tableActions(p),
    },
  ];

  const noResults = (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('billing.history.noResults')} className="pay-history__empty">
      <Button onClick={reset}>{t('common.actions.reset')}</Button>
    </Empty>
  );

  let content;
  if (paymentsQuery.isPending) {
    content = <Skeleton active title={false} paragraph={{ rows: 5 }} className="pay-history__skeleton" />;
  } else if (paymentsQuery.isError) {
    content = <ErrorState error={paymentsQuery.error} onRetry={paymentsQuery.refetch} />;
  } else if (payments.length === 0) {
    content = (
      <Empty
        className="pay-history__empty"
        image={<span className="pay-history__empty-icon"><WalletOutlined /></span>}
        styles={{ image: { height: 44, marginBottom: 8 } }}
        description={
          <Flex vertical align="center" gap={2}>
            <Typography.Text strong className="pay-history__empty-title">{t('billing.history.empty')}</Typography.Text>
            <Typography.Text type="secondary" className="pay-history__empty-hint">{t('billing.history.emptyHint')}</Typography.Text>
          </Flex>
        }
      >
        <Button type="primary" onClick={() => navigate('/my-appointments')}>{t('billing.shared.myAppointments')}</Button>
      </Empty>
    );
  } else if (isPhone) {
    content = filtered.length ? (
      <Flex vertical gap={12}>
        <div className="pay-history__cards">
          {pageItems.map((p) => (
            <PaymentMobileCard key={p.id} payment={p} variant="history" actions={cardActions(p)} />
          ))}
        </div>
        {filtered.length > PAGE_SIZE && (
          <Flex justify="center">
            <Pagination simple current={currentPage} pageSize={PAGE_SIZE} total={filtered.length} onChange={setPage} />
          </Flex>
        )}
      </Flex>
    ) : (
      noResults
    );
  } else {
    content = (
      <Table
        className="pay-history__table"
        size="small"
        rowKey="id"
        columns={columns}
        dataSource={filtered}
        scroll={{ x: 760 }}
        pagination={{
          current: currentPage,
          pageSize: PAGE_SIZE,
          onChange: setPage,
          hideOnSinglePage: true,
          showSizeChanger: false,
          size: 'small',
        }}
        locale={{ emptyText: noResults }}
      />
    );
  }

  return (
    <>
      <PageHeader
        title={t('billing.history.title')}
        subtitle={t('billing.history.subtitle')}
        icon={<WalletOutlined />}
        extra={
          <Button icon={<CreditCardOutlined />} onClick={() => navigate('/patient/billing')}>
            {t('billing.history.goToBilling')}
          </Button>
        }
      />

      <ConfigProvider theme={COMPACT_THEME}>
        <Card className="surface-card pay-history">
          <div className={`pay-history__toolbar${isPhone ? ' is-compact' : ''}`}>
            <Input
              allowClear
              className="pay-history__search"
              prefix={<SearchOutlined />}
              placeholder={t('billing.history.searchPlaceholder')}
              aria-label={t('billing.history.searchLabel')}
              value={search}
              onChange={(e) => onSearch(e.target.value)}
            />
            <Select
              className="pay-history__status"
              value={status}
              aria-label={t('billing.history.statusLabel')}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
              options={[
                { value: 'all', label: t('billing.history.statusAll') },
                { value: 'paid', label: t('common.status.SUCCESS') },
                { value: 'refunded', label: t('common.status.REFUNDED') },
              ]}
            />
            <Button onClick={reset} disabled={!isFiltered}>{t('common.actions.reset')}</Button>
          </div>

          {payments.length > 0 && (
            <div className="pay-history__meta" aria-live="polite">
              <span className="pay-history__count">
                <FileTextOutlined aria-hidden="true" />
                {t('billing.history.summary', { count: filtered.length, total: formatCurrency(totalShown) })}
              </span>
            </div>
          )}

          {content}
        </Card>

        <InvoicePreviewModal
          open={previewOpen}
          payment={preview}
          onClose={() => setPreviewOpen(false)}
          onView={viewInvoice}
          onDownload={downloadInvoice}
        />
      </ConfigProvider>
    </>
  );
}
