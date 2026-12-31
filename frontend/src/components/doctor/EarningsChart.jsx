import { Empty, Flex, Tooltip, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '../../utils/format';

const CHART_HEIGHT = 200;
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

function niceMax(value) {
  if (value <= 0) return 100;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const step = steps.find((s) => s * magnitude >= value * 1.05) ?? 10;
  return step * magnitude;
}

// Monthly bar chart built from plain elements so it follows the theme, dark mode and RTL
// (flex rows reverse automatically in RTL, so time reads from the start edge).
// months: [{ key: '2026-12', label: 'Dec', title: 'December 2026', amount, count, current }]
export default function EarningsChart({ months }) {
  const { t } = useTranslation();
  const max = niceMax(Math.max(0, ...months.map((m) => m.amount)));
  const ticks = [1, 0.75, 0.5, 0.25, 0];
  const hasData = months.some((m) => m.amount > 0);

  if (!hasData) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('doctor.earnings.noChart')} style={{ padding: '32px 0' }} />;
  }

  return (
    <Flex gap={10} style={{ width: '100%' }}>
      <Flex vertical justify="space-between" style={{ height: CHART_HEIGHT, paddingBottom: 0, flexShrink: 0 }} aria-hidden="true">
        {ticks.map((tick) => (
          <Typography.Text key={tick} type="secondary" className="text-ltr" style={{ fontSize: 10, lineHeight: '10px', textAlign: 'end' }}>
            {compact.format(max * tick)}
          </Typography.Text>
        ))}
      </Flex>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ position: 'relative', height: CHART_HEIGHT }}>
          {ticks.map((tick) => (
            <div
              key={tick}
              style={{
                position: 'absolute',
                insetInline: 0,
                top: `${(1 - tick) * 100}%`,
                borderTop: `1px ${tick === 0 ? 'solid' : 'dashed'} var(--app-border)`,
              }}
            />
          ))}
          <Flex align="end" gap={months.length > 8 ? 6 : 12} style={{ position: 'absolute', inset: 0, paddingInline: 4 }}>
            {months.map((m) => {
              const height = m.amount > 0 ? Math.max(3, (m.amount / max) * 100) : 0;
              return (
                <Tooltip
                  key={m.key}
                  title={
                    <div>
                      <div style={{ fontWeight: 600 }}>{m.title}</div>
                      <div>{formatCurrency(m.amount)}</div>
                      <div>{t('doctor.earnings.paidCount', { count: m.count })}</div>
                    </div>
                  }
                >
                  <div
                    role="img"
                    aria-label={`${m.title}: ${formatCurrency(m.amount)}`}
                    style={{ flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', cursor: 'default' }}
                  >
                    <div
                      style={{
                        width: '100%',
                        maxWidth: 44,
                        height: `${height}%`,
                        minHeight: m.amount > 0 ? 3 : 2,
                        borderRadius: '6px 6px 2px 2px',
                        background: m.amount > 0 ? 'linear-gradient(180deg, var(--app-primary), var(--app-secondary))' : 'var(--app-border)',
                        opacity: m.current || m.amount === 0 ? 1 : 0.8,
                        boxShadow: m.current ? '0 6px 14px color-mix(in srgb, var(--app-primary) 30%, transparent)' : 'none',
                        transition: 'height 0.3s ease',
                      }}
                    />
                  </div>
                </Tooltip>
              );
            })}
          </Flex>
        </div>
        <Flex gap={months.length > 8 ? 6 : 12} style={{ paddingInline: 4, marginTop: 6 }}>
          {months.map((m) => (
            <Typography.Text
              key={m.key}
              type={m.current ? undefined : 'secondary'}
              strong={m.current}
              style={{ flex: 1, textAlign: 'center', fontSize: 11, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap' }}
            >
              {m.label}
            </Typography.Text>
          ))}
        </Flex>
      </div>
    </Flex>
  );
}
