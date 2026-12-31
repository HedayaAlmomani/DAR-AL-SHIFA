import { useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Result, Skeleton, Tooltip } from 'antd';
import { ArrowLeftOutlined, ArrowRightOutlined, DownloadOutlined, FileTextOutlined, PrinterOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import ErrorState from '../../components/common/ErrorState';
import InvoiceDocument from '../../components/billing/InvoiceDocument';
import { useMyPayments } from '../../components/billing/usePayments';
import { invoiceNumber } from '../../components/billing/billingUtils';
import { useAuth } from '../../contexts/authContext';
import { useLanguage } from '../../hooks/useLanguage';
import '../../components/billing/billing.css';

// Print and "Download PDF" both open the browser print dialog (Save as PDF), as the original page did.
const printInvoice = () => window.print();

export default function InvoicePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { paymentId } = useParams();
  const { user } = useAuth();
  const { isRTL } = useLanguage();
  const paymentsQuery = useMyPayments();
  const id = Number(paymentId);
  const payment = paymentsQuery.data?.find((p) => Number(p.id) === id);

  // "Download invoice" from Payment history opens this page with { print: true }.
  const autoPrint = !!location.state?.print;
  useEffect(() => {
    if (!autoPrint || !payment) return undefined;
    const timer = setTimeout(() => {
      printInvoice();
      // Forget the request so a refresh does not print again.
      navigate(location.pathname, { replace: true, state: null });
    }, 300);
    return () => clearTimeout(timer);
  }, [autoPrint, payment, navigate, location.pathname]);

  const BackIcon = isRTL ? ArrowRightOutlined : ArrowLeftOutlined;
  const backButton = (
    <Button icon={<BackIcon />} onClick={() => navigate('/patient/billing')}>{t('billing.shared.backToBilling')}</Button>
  );

  let body;
  if (paymentsQuery.isPending) {
    body = (
      <Card className="surface-card invoice-print-root">
        <Skeleton active paragraph={{ rows: 10 }} />
      </Card>
    );
  } else if (paymentsQuery.isError) {
    body = (
      <Card className="surface-card">
        <ErrorState error={paymentsQuery.error} onRetry={paymentsQuery.refetch} />
      </Card>
    );
  } else if (!payment) {
    body = (
      <Card className="surface-card" style={{ maxWidth: 720, margin: '0 auto' }}>
        <Result
          status="404"
          title={t('billing.invoice.notFoundTitle')}
          subTitle={t('billing.invoice.notFoundBody')}
          extra={backButton}
        />
      </Card>
    );
  } else {
    body = (
      <div className="invoice-print-root">
        <InvoiceDocument payment={payment} patient={user} />
      </div>
    );
  }

  return (
    <>
      <div className="no-print">
        <PageHeader
          title={t('billing.invoice.title')}
          subtitle={payment ? <span className="text-ltr">{invoiceNumber(payment.id)}</span> : t('billing.invoice.subtitle')}
          icon={<FileTextOutlined />}
          extra={
            <>
              {backButton}
              {payment && (
                <>
                  <Button icon={<PrinterOutlined />} onClick={printInvoice}>{t('common.actions.print')}</Button>
                  <Tooltip title={t('billing.invoice.downloadHint')}>
                    <Button type="primary" icon={<DownloadOutlined />} onClick={printInvoice}>
                      {t('billing.invoice.downloadPdf')}
                    </Button>
                  </Tooltip>
                </>
              )}
            </>
          }
        />
      </div>
      {body}
    </>
  );
}
