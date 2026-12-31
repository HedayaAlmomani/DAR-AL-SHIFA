import { CreditCardOutlined, GlobalOutlined, MoneyCollectOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { paymentMethod } from './billingUtils';

const ICONS = {
  CASH: MoneyCollectOutlined,
  CARD: CreditCardOutlined,
  ONLINE_CARD: GlobalOutlined,
};

const LABEL_KEYS = {
  CASH: 'billing.method.cash',
  CARD: 'billing.method.card',
  ONLINE_CARD: 'billing.method.online',
};

export function PaymentMethodIcon({ payment, style }) {
  const Icon = ICONS[paymentMethod(payment)] || CreditCardOutlined;
  return <Icon aria-hidden="true" style={style} />;
}

/**
 * "Cash at clinic", "Card at clinic" or "Online card •••• 1234" (old online payments).
 * Clinic payments never show card details; the digits stay left-to-right in Arabic.
 */
export default function PaymentMethod({ payment, withIcon = false }) {
  const { t } = useTranslation();
  const method = paymentMethod(payment);
  if (!method) return null;
  const last4 = method === 'ONLINE_CARD' ? payment.cardLast4 : null;
  return (
    <span className="billing-method" data-method={method}>
      {withIcon && <PaymentMethodIcon payment={payment} style={{ color: 'var(--app-primary)', marginInlineEnd: 6 }} />}
      {t(LABEL_KEYS[method])}
      {last4 && <> <span className="text-ltr">•••• {last4}</span></>}
    </span>
  );
}
