import { useMemo } from 'react';
import { ConfigProvider, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import Logo from '../common/Logo';
import { buildTheme } from '../../theme/buildTheme';
import { useAppTheme } from '../../hooks/useAppTheme';
import { formatAppointmentDate, formatDate, formatDateTime, formatTime, fullName } from '../../utils/format';
import { Amount } from './FeeBreakdown';
import PaymentMethod from './PaymentMethod';
import { feeBreakdown, invoiceNumber, isClinicPayment, isRefunded } from './billingUtils';
import './billing.css';

/**
 * The printable invoice. It is a "paper" document: always light (also in dark mode) and printed on
 * white, so it renders inside a light Ant Design theme and its own light colour variables.
 */
export default function InvoiceDocument({ payment, patient }) {
  const { t } = useTranslation();
  const { primaryColor } = useAppTheme();
  const lightTheme = useMemo(() => buildTheme({ isDark: false, primaryColor }), [primaryColor]);
  const { amount, serviceFee, total } = feeBreakdown(payment);
  const refunded = isRefunded(payment);
  // Clinic payments are recorded when the doctor completes the visit.
  const atClinic = isClinicPayment(payment);
  const number = invoiceNumber(payment.id);
  const patientName = fullName(patient);

  return (
    <ConfigProvider theme={lightTheme}>
      <article className="invoice-paper" aria-label={t('billing.invoice.title')} data-testid="invoice-document">
        <header className="invoice-paper__head">
          <div>
            <Logo to="/" />
            <div className="invoice-paper__muted" style={{ marginTop: 8 }}>{t('common.tagline')}</div>
          </div>
          <div className="invoice-paper__meta">
            <h2 className="invoice-paper__title">{t('billing.invoice.title')}</h2>
            <span className="billing-invoice-no text-ltr" style={{ color: 'var(--app-primary)', fontSize: 15 }}>{number}</span>
            <span className="invoice-paper__muted">{t('billing.invoice.issued', { date: formatDate(payment.paidAt) })}</span>
          </div>
        </header>

        <hr className="invoice-paper__rule" />

        <section className="invoice-paper__parties">
          <div>
            <div className="invoice-paper__section-title">{t('billing.invoice.billedTo')}</div>
            <div className="invoice-paper__strong">{patientName || (atClinic ? '' : payment.cardName)}</div>
            {patient?.email && <div className="invoice-paper__muted text-ltr">{patient.email}</div>}
            {patient?.phone && <div className="invoice-paper__muted text-ltr">{patient.phone}</div>}
          </div>
          <div>
            <div className="invoice-paper__section-title">{t('billing.invoice.appointmentDetails')}</div>
            <div className="invoice-paper__strong">{payment.doctorName}</div>
            {payment.specialisation && <div className="invoice-paper__muted">{payment.specialisation}</div>}
            <div className="invoice-paper__muted">
              {formatAppointmentDate(payment.date)}, <span className="text-ltr">{formatTime(payment.time)}</span>
            </div>
          </div>
        </section>

        <hr className="invoice-paper__rule" />

        <table className="invoice-lines">
          <thead>
            <tr>
              <th scope="col">{t('billing.invoice.description')}</th>
              <th scope="col">{t('billing.shared.amount')}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <div style={{ fontWeight: 500 }}>{t('billing.shared.consultationFee')}</div>
                <div className="invoice-paper__muted">
                  {t('billing.invoice.consultationLine', { doctor: payment.doctorName })}
                  {payment.specialisation ? ` (${payment.specialisation})` : ''}
                </div>
              </td>
              <td><Amount value={amount} /></td>
            </tr>
            {/* Only old online payments carried a booking/platform service fee. */}
            {serviceFee > 0 && (
              <tr>
                <td>
                  <div style={{ fontWeight: 500 }}>{t('billing.shared.serviceFee')}</div>
                  <div className="invoice-paper__muted">{t('billing.invoice.serviceLine')}</div>
                </td>
                <td><Amount value={serviceFee} /></td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="invoice-summary">
          <div className={`invoice-stamp invoice-stamp--${refunded ? 'refunded' : 'paid'}`} data-testid="invoice-stamp">
            {refunded ? t('billing.invoice.stampRefunded') : t('billing.invoice.stampPaid')}
            <small>{formatDate(refunded ? payment.refundedAt || payment.paidAt : payment.paidAt)}</small>
          </div>
          <div className="invoice-totals">
            <div className="invoice-totals__row">
              <span className="invoice-paper__muted">{t('billing.invoice.subtotal')}</span>
              <Amount value={amount + serviceFee} />
            </div>
            <div className="invoice-totals__row invoice-totals__row--grand">
              <span>{t('billing.shared.totalAmount')}</span>
              <Amount value={total} />
            </div>
            {refunded && (
              <div className="invoice-totals__row" style={{ color: '#7e22ce', fontWeight: 600 }}>
                <span>{t('billing.invoice.refundedAmount')}</span>
                <Amount value={total} />
              </div>
            )}
          </div>
        </div>

        <hr className="invoice-paper__rule" />

        <section className="invoice-paper__parties">
          <div>
            <div className="invoice-paper__section-title">{t('billing.shared.paymentMethod')}</div>
            <div className="invoice-paper__strong" data-testid="invoice-method"><PaymentMethod payment={payment} /></div>
            {atClinic ? (
              <div className="invoice-paper__muted">{t('billing.invoice.paidInPerson')}</div>
            ) : (
              payment.cardName && (
                <div className="invoice-paper__muted">{t('billing.invoice.cardholder', { name: payment.cardName })}</div>
              )
            )}
          </div>
          <div>
            <div className="invoice-paper__section-title">{t('billing.invoice.paymentDetails')}</div>
            <div>
              <span className="invoice-paper__muted">{t('billing.invoice.paidAt')}: </span>
              {formatDateTime(payment.paidAt)}
            </div>
            {refunded && (
              <div>
                <span className="invoice-paper__muted">{t('billing.invoice.refundedAt')}: </span>
                {formatDateTime(payment.refundedAt)}
              </div>
            )}
            <div>
              <span className="invoice-paper__muted">{t('billing.invoice.appointmentStatus')}: </span>
              {refunded ? t('common.status.CANCELLED') : atClinic ? t('common.status.COMPLETED') : t('common.status.PAID')}
            </div>
          </div>
        </section>

        <footer className="invoice-paper__footer">
          <Typography.Text strong>{t('billing.invoice.thanks', { appName: t('common.appName') })}</Typography.Text>
          <div className="invoice-paper__muted" style={{ marginTop: 4 }}>{t('billing.invoice.computerGenerated')}</div>
        </footer>
      </article>
    </ConfigProvider>
  );
}
