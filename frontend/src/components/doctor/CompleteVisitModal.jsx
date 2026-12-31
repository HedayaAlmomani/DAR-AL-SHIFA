import { useState } from 'react';
import { Alert, Button, Flex, Modal, Segmented, Typography } from 'antd';
import { CheckCircleOutlined, CreditCardOutlined, WalletOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { doctorPortalApi, doctorPortalKeys } from '../../services/doctorPortal';
import { formatCurrency } from '../../utils/format';
import { displayTime } from './doctorUtils';
import { useDayFormat } from './useDayFormat';
import { nameOf, statusOf } from './visitOutcome';

// Confirms that the patient attended and paid at the clinic, and asks how they paid.
export default function CompleteVisitModal({ appointment, open, onClose, afterClose, onConfirm, loading }) {
  const { t } = useTranslation();
  const { formatDay } = useDayFormat();
  const [method, setMethod] = useState('CASH');
  const profile = useQuery({
    queryKey: doctorPortalKeys.profile(),
    queryFn: doctorPortalApi.profile,
    enabled: open,
  });
  const paidOnline = statusOf(appointment) === 'PAID';
  const fee = Number(profile.data?.doctor?.consultationFee) || 0;

  return (
    <Modal
      open={open}
      onCancel={onClose}
      afterClose={() => {
        setMethod('CASH');
        afterClose?.();
      }}
      title={
        <Flex align="center" gap={10}>
          <CheckCircleOutlined style={{ color: 'var(--app-primary)' }} />
          {t('doctor.outcome.completeTitle')}
        </Flex>
      }
      footer={[
        <Button key="cancel" onClick={onClose}>{t('common.actions.cancel')}</Button>,
        <Button
          key="ok"
          type="primary"
          icon={<CheckCircleOutlined />}
          loading={loading}
          onClick={() => onConfirm(paidOnline ? undefined : method)}
        >
          {t('doctor.appointments.markCompleted')}
        </Button>,
      ]}
      destroyOnHidden
    >
      {appointment && (
        <Flex vertical gap={16}>
          <div style={{ border: '1px solid var(--app-border)', borderRadius: 12, padding: 12 }}>
            <Typography.Text strong style={{ display: 'block' }}>{nameOf(appointment)}</Typography.Text>
            <Typography.Text type="secondary">
              {appointment.date ? `${formatDay(appointment.date)} · ` : ''}
              <span className="text-ltr">{displayTime(appointment.time)}</span>
            </Typography.Text>
          </div>
          {paidOnline ? (
            <Alert type="success" showIcon title={t('doctor.outcome.paidOnline')} />
          ) : (
            <>
              <Typography.Text>{t('doctor.outcome.completeIntro')}</Typography.Text>
              <div>
                <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 6 }}>
                  {t('doctor.outcome.methodLabel')}
                </Typography.Text>
                <Segmented
                  block
                  value={method}
                  onChange={setMethod}
                  aria-label={t('doctor.outcome.methodLabel')}
                  options={[
                    { value: 'CASH', label: t('doctor.payment.CASH'), icon: <WalletOutlined /> },
                    { value: 'CARD', label: t('doctor.payment.CARD'), icon: <CreditCardOutlined /> },
                  ]}
                />
              </div>
              <Flex justify="space-between" align="center" style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--app-primary-bg)' }}>
                <Typography.Text>{t('doctor.outcome.amount')}</Typography.Text>
                <Typography.Text strong data-testid="visit-fee">
                  {profile.isLoading ? '…' : formatCurrency(fee)}
                </Typography.Text>
              </Flex>
            </>
          )}
        </Flex>
      )}
    </Modal>
  );
}
