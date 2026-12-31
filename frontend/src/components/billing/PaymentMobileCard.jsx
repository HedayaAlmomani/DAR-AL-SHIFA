import { Card, Flex, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import StatusTag from '../common/StatusTag';
import { formatAppointmentDate, formatDate, formatDateTime, formatTime } from '../../utils/format';
import { Amount, DetailRow } from './FeeBreakdown';
import PaymentMethod from './PaymentMethod';
import { feeBreakdown, invoiceNumber, isRefunded } from './billingUtils';

// Stacked payment row for phones, used instead of a table on small screens.
export default function PaymentMobileCard({ payment, variant = 'billing', actions }) {
  const { t } = useTranslation();
  return (
    <Card className="surface-card billing-mobile-card" data-testid={`payment-card-${payment.id}`}>
      <Flex vertical gap={12}>
        <Flex justify="space-between" align="center" gap={8}>
          <span className="billing-invoice-no text-ltr" style={{ color: 'var(--app-primary)' }}>{invoiceNumber(payment.id)}</span>
          <StatusTag status={payment.status} style={{ marginInlineEnd: 0 }} />
        </Flex>
        <div>
          <Typography.Text strong>{payment.doctorName}</Typography.Text>
          {payment.specialisation && (
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 13 }}>{payment.specialisation}</Typography.Text>
          )}
        </div>
        <div className="billing-detail-panel">
          {variant === 'billing' ? (
            <>
              <DetailRow label={t('billing.shared.appointment')}>
                {formatAppointmentDate(payment.date, 'DD MMM YYYY')}, <span className="text-ltr">{formatTime(payment.time)}</span>
              </DetailRow>
              <DetailRow label={t('billing.shared.datePaid')}>{formatDate(payment.paidAt)}</DetailRow>
            </>
          ) : (
            <DetailRow label={t('billing.shared.dateTime')}>{formatDateTime(payment.paidAt)}</DetailRow>
          )}
          <DetailRow label={t('billing.shared.paymentMethod')}>
            <PaymentMethod payment={payment} />
          </DetailRow>
          {isRefunded(payment) && payment.refundedAt && (
            <DetailRow label={t('billing.shared.refunded')}>{formatDate(payment.refundedAt)}</DetailRow>
          )}
          <DetailRow label={t('billing.shared.amount')}>
            <Amount value={feeBreakdown(payment).total} style={{ fontWeight: 700 }} />
          </DetailRow>
        </div>
        {actions && actions.length > 0 && <Flex gap={8} wrap>{actions}</Flex>}
      </Flex>
    </Card>
  );
}
