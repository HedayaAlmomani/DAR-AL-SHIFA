import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Col, Empty, Flex, Grid, Input, Pagination, Row, Select, Skeleton, Table, Tooltip, Typography } from 'antd';
import { CreditCardOutlined, DownloadOutlined, EyeOutlined, SearchOutlined, WalletOutlined } from '@ant-design/icons';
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
  byPaidAtDesc, feeBreakdown, invoiceNumber, isOnlinePayment, isRefunded, paymentMatches,
} from '../../components/billing/billingUtils';
import { formatCurrency, formatDateTime } from '../../utils/format';
import '../../components/billing/billing.css';

// Five per page, like the original list.
const PAGE_SIZE = 5;

/**
 * Searchable, paginated log of every payment (the original page showed hard-coded sample data;
 * this one is built on GET /payments/my): payments made at the clinic (cash or card) and older
 * online card payments.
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

  const actions = (p) => [
    <Tooltip key="preview" title={t('billing.history.preview')}>
      <Button icon={<EyeOutlined />} aria-label={t('billing.history.preview')} onClick={() => openPreview(p)} />
    </Tooltip>,
    <Tooltip key="download" title={t('billing.shared.downloadInvoice')}>
      <Button type="primary" ghost icon={<DownloadOutlined />} aria-label={t('billing.shared.downloadInvoice')} onClick={() => downloadInvoice(p)} />
    </Tooltip>,
  ];

  const columns = [
    {
      title: t('billing.shared.invoiceNo'),
      dataIndex: 'id',
      key: 'invoice',
      width: 130,
      render: (id, p) => (
        <Button type="link" onClick={() => viewInvoice(p)} style={{ paddingInline: 0 }}>
          <span className="billing-invoice-no text-ltr">{invoiceNumber(id)}</span>
        </Button>
      ),
    },
    {
      title: t('billing.history.doctorName'),
      key: 'doctor',
      render: (_, p) => (
        <div>
          <Typography.Text strong style={{ display: 'block' }}>{p.doctorName}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>{p.specialisation}</Typography.Text>
        </div>
      ),
    },
    { title: t('billing.shared.dateTime'), dataIndex: 'paidAt', key: 'paidAt', render: (v) => formatDateTime(v) },
    {
      title: t('billing.shared.paymentMethod'),
      key: 'method',
      render: (_, p) => (
        <Flex align="center" gap={10}>
          <PaymentMethodIcon payment={p} style={{ fontSize: 20, color: 'var(--app-primary)' }} />
          <div>
            <PaymentMethod payment={p} />
            {/* Card details exist only for old online payments; clinic payments show none. */}
            {isOnlinePayment(p) && p.cardName && (
              <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{p.cardName}</Typography.Text>
            )}
          </div>
        </Flex>
      ),
    },
    {
      title: t('billing.shared.amount'),
      key: 'amount',
      align: 'end',
      render: (_, p) => <Amount value={feeBreakdown(p).total} style={{ fontWeight: 600 }} />,
    },
    { title: t('billing.shared.status'), key: 'status', render: (_, p) => <StatusTag status={p.status} /> },
    {
      title: t('billing.shared.actions'),
      key: 'actions',
      align: 'end',
      width: 110,
      render: (_, p) => <Flex gap={6} justify="flex-end">{actions(p)}</Flex>,
    },
  ];

  const noResults = (
    <Empty description={t('billing.history.noResults')} style={{ padding: '24px 0' }}>
      <Button onClick={reset}>{t('common.actions.reset')}</Button>
    </Empty>
  );

  let content;
  if (paymentsQuery.isPending) {
    content = <Skeleton active paragraph={{ rows: 6 }} />;
  } else if (paymentsQuery.isError) {
    content = <ErrorState error={paymentsQuery.error} onRetry={paymentsQuery.refetch} />;
  } else if (payments.length === 0) {
    content = (
      <Empty
        image={<WalletOutlined style={{ fontSize: 56, color: 'var(--app-text-secondary)', opacity: 0.5 }} />}
        description={
          <Flex vertical gap={4}>
            <Typography.Text strong>{t('billing.history.empty')}</Typography.Text>
            <Typography.Text type="secondary">{t('billing.history.emptyHint')}</Typography.Text>
          </Flex>
        }
        style={{ padding: '32px 0' }}
      >
        <Button type="primary" onClick={() => navigate('/my-appointments')}>{t('billing.shared.myAppointments')}</Button>
      </Empty>
    );
  } else if (isPhone) {
    content = filtered.length ? (
      <Flex vertical gap={12}>
        {pageItems.map((p) => (
          <PaymentMobileCard key={p.id} payment={p} variant="history" actions={actions(p)} />
        ))}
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
        rowKey="id"
        columns={columns}
        dataSource={filtered}
        scroll={{ x: 980 }}
        pagination={{
          current: currentPage,
          pageSize: PAGE_SIZE,
          onChange: setPage,
          hideOnSinglePage: true,
          showSizeChanger: false,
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

      <Card className="surface-card">
        <Row gutter={[12, 12]} align="middle" style={{ marginBottom: 16 }}>
          <Col xs={24} md={12} lg={10}>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder={t('billing.history.searchPlaceholder')}
              aria-label={t('billing.history.searchLabel')}
              value={search}
              onChange={(e) => onSearch(e.target.value)}
            />
          </Col>
          <Col xs={14} md={7} lg={5}>
            <Select
              style={{ width: '100%' }}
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
          </Col>
          <Col xs={10} md={5} lg={3}>
            <Button block onClick={reset} disabled={!isFiltered}>{t('common.actions.reset')}</Button>
          </Col>
          {payments.length > 0 && (
            <Col xs={24} lg={6} style={{ textAlign: 'end' }}>
              <Typography.Text type="secondary">
                {t('billing.history.summary', { count: filtered.length, total: formatCurrency(totalShown) })}
              </Typography.Text>
            </Col>
          )}
        </Row>
        {content}
      </Card>

      <InvoicePreviewModal
        open={previewOpen}
        payment={preview}
        onClose={() => setPreviewOpen(false)}
        onView={viewInvoice}
        onDownload={downloadInvoice}
      />
    </>
  );
}
