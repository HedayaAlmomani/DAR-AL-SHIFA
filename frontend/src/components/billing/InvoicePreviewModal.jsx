import { Button, Flex, Modal, Typography } from 'antd';
import { DownloadOutlined, FileTextOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import StatusTag from '../common/StatusTag';
import { formatDateTime } from '../../utils/format';
import { Amount, DetailRow } from './FeeBreakdown';
import PaymentMethod from './PaymentMethod';
import { feeBreakdown, invoiceNumber } from './billingUtils';

// Quick invoice summary from the payment history list, with links to the full printable invoice.
export default function InvoicePreviewModal({ open, payment, onClose, onView, onDownload }) {
  const { t } = useTranslation();
  return (
    <Modal
      open={open && !!payment}
      onCancel={onClose}
      title={t('billing.history.previewTitle')}
      width={460}
      centered
      footer={
        <Flex gap={8} justify="flex-end" wrap>
          <Button onClick={onClose}>{t('common.actions.close')}</Button>
          <Button icon={<FileTextOutlined />} onClick={() => onView(payment)}>{t('billing.shared.viewInvoice')}</Button>
          <Button type="primary" icon={<DownloadOutlined />} onClick={() => onDownload(payment)}>
            {t('billing.shared.downloadInvoice')}
          </Button>
        </Flex>
      }
    >
      {payment && (
        <Flex vertical gap={14}>
          <Flex justify="space-between" align="center" gap={8}>
            <div>
              <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
                {t('billing.shared.invoiceNo')}
              </Typography.Text>
              <Typography.Text className="billing-invoice-no text-ltr" style={{ color: 'var(--app-primary)', fontSize: 16 }}>
                {invoiceNumber(payment.id)}
              </Typography.Text>
            </div>
            <StatusTag status={payment.status} style={{ marginInlineEnd: 0 }} />
          </Flex>
          <div className="billing-detail-panel">
            <DetailRow label={t('billing.history.doctorName')}>{payment.doctorName}</DetailRow>
            <DetailRow label={t('billing.history.date')}>{formatDateTime(payment.paidAt)}</DetailRow>
            <DetailRow label={t('billing.shared.paymentMethod')}><PaymentMethod payment={payment} /></DetailRow>
            <DetailRow label={t('billing.history.amountPaid')}>
              <Amount value={feeBreakdown(payment).total} style={{ fontWeight: 700 }} />
            </DetailRow>
          </div>
        </Flex>
      )}
    </Modal>
  );
}
