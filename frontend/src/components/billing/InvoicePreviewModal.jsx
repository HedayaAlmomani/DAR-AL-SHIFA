import { Button, Descriptions, Flex, Modal } from 'antd';
import { DownloadOutlined, FileTextOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import StatusTag from '../common/StatusTag';
import { formatDateTime } from '../../utils/format';
import { Amount } from './FeeBreakdown';
import PaymentMethod from './PaymentMethod';
import { feeBreakdown, invoiceNumber } from './billingUtils';
import './paymentHistory.css';

// Quick invoice summary from the payment history list, with links to the full printable invoice.
// The doctor's name is typed text, often English: <bdi> keeps its own direction on the Arabic page.
export default function InvoicePreviewModal({ open, payment, onClose, onView, onDownload }) {
  const { t } = useTranslation();
  return (
    <Modal
      open={open && !!payment}
      onCancel={onClose}
      title={t('billing.history.previewTitle')}
      width={460}
      centered
      className="pay-history-preview"
      footer={
        <Flex gap={8} justify="flex-end" wrap className="pay-history-preview__footer">
          <Button onClick={onClose}>{t('common.actions.close')}</Button>
          <Button icon={<FileTextOutlined />} onClick={() => onView(payment)}>{t('billing.shared.viewInvoice')}</Button>
          <Button
            type="primary"
            className="pay-history-preview__primary"
            icon={<DownloadOutlined />}
            onClick={() => onDownload(payment)}
          >
            {t('billing.shared.downloadInvoice')}
          </Button>
        </Flex>
      }
    >
      {payment && (
        <div style={{ paddingTop: 4 }}>
          <div className="pay-history-preview__head">
            <span className="pay-history-preview__icon" aria-hidden="true"><FileTextOutlined /></span>
            <div className="pay-history-preview__id">
              <span className="pay-history-preview__label">{t('billing.shared.invoiceNo')}</span>
              <span className="pay-history-preview__invoice billing-invoice-no text-ltr">{invoiceNumber(payment.id)}</span>
            </div>
            <StatusTag status={payment.status} />
          </div>
          <Descriptions
            column={1}
            size="small"
            colon={false}
            className="pay-history-preview__list"
            items={[
              { key: 'doctor', label: t('billing.history.doctorName'), children: <bdi>{payment.doctorName}</bdi> },
              { key: 'date', label: t('billing.history.date'), children: formatDateTime(payment.paidAt) },
              { key: 'method', label: t('billing.shared.paymentMethod'), children: <PaymentMethod payment={payment} /> },
            ]}
          />
          <div className="pay-history-preview__total">
            <span>{t('billing.history.amountPaid')}</span>
            <Amount value={feeBreakdown(payment).total} />
          </div>
        </div>
      )}
    </Modal>
  );
}
