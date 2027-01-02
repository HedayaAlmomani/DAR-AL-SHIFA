import { useEffect } from 'react';
import { Alert, App, Button, Flex, Modal, Typography, theme } from 'antd';
import { CheckOutlined, RollbackOutlined } from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../../services/api';
import { paymentsApi } from '../../services/payments';
import { formatAppointmentDate, formatTime } from '../../utils/format';
import { Amount, DetailRow } from './FeeBreakdown';
import { feeBreakdown, invoiceNumber } from './billingUtils';
import { useInvalidateBilling } from './usePayments';
import './billingPage.css';

const AUTO_CLOSE_MS = 2000;

/**
 * "Cancel & refund" confirmation for one payment (DELETE /payments/:id/refund).
 * Shows what will be refunded, keeps errors inside the dialog, then a short success state.
 */
export default function RefundModal({ open, payment, onClose }) {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const { message } = App.useApp();
  const invalidate = useInvalidateBilling();
  const refund = useMutation({
    mutationFn: (id) => paymentsApi.refund(id),
    onSuccess: () => {
      message.success(t('billing.refund.successBody'));
      return invalidate();
    },
  });
  const { isSuccess, isPending, reset } = refund;

  // Like the original: the success state closes itself after two seconds.
  useEffect(() => {
    if (!isSuccess) return undefined;
    const timer = setTimeout(onClose, AUTO_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [isSuccess, onClose]);

  const total = payment ? feeBreakdown(payment).total : 0;

  const footer = isSuccess ? (
    <Button type="primary" block onClick={onClose}>{t('billing.refund.done')}</Button>
  ) : (
    <Flex vertical gap={8}>
      <Button danger type="primary" block loading={isPending} onClick={() => refund.mutate(payment.id)}>
        {isPending ? t('billing.refund.processing') : t('billing.refund.confirm')}
      </Button>
      <Button block disabled={isPending} onClick={onClose}>
        {t('billing.refund.keep')}
      </Button>
    </Flex>
  );

  return (
    <Modal
      open={open && !!payment}
      onCancel={isPending ? undefined : onClose}
      closable={!isPending}
      mask={{ closable: !isPending }}
      keyboard={!isPending}
      footer={footer}
      width={420}
      centered
      destroyOnHidden
      afterClose={reset}
      title={null}
      className="billing-page-refund"
    >
      {payment && (
        <Flex vertical align="stretch" gap={12} style={{ paddingTop: 4 }}>
          {isSuccess ? (
            <Flex vertical align="center" gap={6} style={{ textAlign: 'center', padding: '6px 0' }}>
              <span className="billing-icon-badge" style={{ color: token.colorSuccess, background: `color-mix(in srgb, ${token.colorSuccess} 14%, transparent)` }}>
                <CheckOutlined />
              </span>
              <Typography.Title level={5} className="billing-page-refund__title">{t('billing.refund.successTitle')}</Typography.Title>
              <Typography.Text type="secondary" className="billing-page-refund__body">{t('billing.refund.successBody')}</Typography.Text>
            </Flex>
          ) : (
            <>
              <Flex vertical align="center" gap={6} style={{ textAlign: 'center' }}>
                <span className="billing-icon-badge" style={{ color: token.colorError, background: `color-mix(in srgb, ${token.colorError} 12%, transparent)` }}>
                  <RollbackOutlined />
                </span>
                <Typography.Title level={5} className="billing-page-refund__title">{t('billing.refund.title')}</Typography.Title>
                <Typography.Text type="secondary" className="billing-page-refund__body">{t('billing.refund.body')}</Typography.Text>
              </Flex>

              <div className="billing-detail-panel">
                <DetailRow label={t('billing.refund.invoice')}>
                  <span className="billing-invoice-no text-ltr" style={{ color: 'var(--app-primary)' }}>{invoiceNumber(payment.id)}</span>
                </DetailRow>
                <DetailRow label={t('billing.shared.doctor')}><bdi>{payment.doctorName}</bdi></DetailRow>
                <DetailRow label={t('billing.shared.appointment')}>
                  {formatAppointmentDate(payment.date, 'DD MMM YYYY')}, <span className="text-ltr">{formatTime(payment.time)}</span>
                </DetailRow>
                <DetailRow label={t('billing.refund.amount')}>
                  <Amount value={total} style={{ color: token.colorSuccess, fontWeight: 700 }} />
                </DetailRow>
              </div>

              <Alert type="warning" showIcon title={t('billing.refund.warning')} />
              {refund.isError && (
                <Alert type="error" showIcon title={getErrorMessage(refund.error, t('billing.refund.failed'))} />
              )}
            </>
          )}
        </Flex>
      )}
    </Modal>
  );
}
