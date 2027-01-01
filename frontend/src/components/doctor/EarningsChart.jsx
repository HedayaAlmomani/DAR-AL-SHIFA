import { Empty } from 'antd';
import { useTranslation } from 'react-i18next';
import ColumnChart from './dashboard/ColumnChart';
import { formatCurrency } from '../../utils/format';

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

// Paid earnings per month, drawn with the same column chart as the dashboard so both follow the
// theme, dark mode and right-to-left layouts. Each column has a hover and keyboard-focus tooltip.
// months: [{ key: '2026-12', label: 'Dec', title: 'December 2026', amount, count, current }]
export default function EarningsChart({ months, height = 170 }) {
  const { t } = useTranslation();
  const best = Math.max(0, ...months.map((m) => m.amount));

  if (best === 0) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('doctor.earnings.noChart')} className="earn__chart-empty" />;
  }

  const data = months.map((m) => ({
    key: m.key,
    label: m.title,
    short: m.label,
    current: m.current,
    values: { amount: m.amount },
    note: t('doctor.earnings.paidCount', { count: m.count }),
  }));

  return (
    <ColumnChart
      data={data}
      series={[{ key: 'amount', color: 'var(--app-primary)' }]}
      label={t('doctor.earnings.byMonth')}
      height={height}
      integer={false}
      formatValue={formatCurrency}
      formatTick={(v) => compact.format(v)}
      formatCap={(v) => compact.format(v)}
      // Label only this month and the best month, so the numbers don't crowd the columns.
      showCap={(item, total) => item.current || total === best}
    />
  );
}
