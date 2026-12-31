import { Tag, Typography } from 'antd';
import { ShopOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '../../utils/format';
import './billing.css';

// Small "Pay at clinic" badge for confirmed visits that are still to be paid.
export function PayAtClinicTag({ style }) {
  const { t } = useTranslation();
  return (
    <Tag color="cyan" variant="filled" icon={<ShopOutlined />} style={{ fontWeight: 500, ...style }}>
      {t('billing.clinic.tag')}
    </Tag>
  );
}

/**
 * "Payment: at the clinic (cash or card)" panel used in the booking flow and on the payment page.
 * With a fee it adds the consultation fee as the amount due at the visit.
 */
export default function PayAtClinicNotice({ fee, title, children }) {
  const { t } = useTranslation();
  const amount = Number(fee) || 0;
  return (
    <div className="clinic-pay-panel" data-testid="pay-at-clinic">
      <span className="clinic-pay-panel__icon" aria-hidden="true"><ShopOutlined /></span>
      <div style={{ minWidth: 0 }}>
        <Typography.Text strong style={{ display: 'block' }}>{title || t('billing.clinic.title')}</Typography.Text>
        <Typography.Text type="secondary" style={{ fontSize: 13 }}>
          {amount > 0 ? (
            <>
              {t('billing.clinic.feeDueLabel')}{' '}
              <Typography.Text strong className="billing-amount">{formatCurrency(amount)}</Typography.Text>
            </>
          ) : (
            t('billing.clinic.body')
          )}
        </Typography.Text>
        {children}
      </div>
    </div>
  );
}
