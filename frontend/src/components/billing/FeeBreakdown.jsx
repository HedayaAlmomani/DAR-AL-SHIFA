import { useTranslation } from 'react-i18next';
import { formatCurrency } from '../../utils/format';
import './billing.css';

// One "label .... value" line inside a .billing-detail-panel.
export function DetailRow({ label, children }) {
  return (
    <div className="billing-detail-row">
      <span>{label}</span>
      <span>{children}</span>
    </div>
  );
}

export function Amount({ value, style }) {
  return <span className="billing-amount" style={style}>{formatCurrency(value)}</span>;
}

// What the patient pays at the clinic: the consultation fee only (there is no service fee).
export default function FeeBreakdown({ consultationFee, totalLabel }) {
  const { t } = useTranslation();
  return (
    <div className="billing-fee-rows">
      <DetailRow label={t('billing.shared.consultationFee')}><Amount value={consultationFee} /></DetailRow>
      <div className="billing-fee-total" data-testid="fee-total">
        <span>{totalLabel || t('billing.clinic.dueAtVisit')}</span>
        <Amount value={consultationFee} />
      </div>
    </div>
  );
}
