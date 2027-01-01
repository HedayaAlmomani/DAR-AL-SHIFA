import { Tooltip } from 'antd';
import { niceTicks } from './dashboardStats';
import './columnChart.css';

const colorOf = (series, item) => (typeof series.color === 'function' ? series.color(item) : series.color);
const valueOf = (item, key) => Number(item.values[key]) || 0;

// Tooltip: the value leads, the series name follows, each keyed by a short stroke of its colour.
function ColumnTooltip({ item, series, formatValue }) {
  return (
    <div className="dchart-tip">
      <div className="dchart-tip__title">{item.label}</div>
      {series.map((s) => (
        <div key={s.key} className="dchart-tip__row">
          <span className="dchart-tip__key" style={{ background: colorOf(s, item) }} />
          <strong>{formatValue(valueOf(item, s.key))}</strong>
          {s.label && <span>{s.label}</span>}
        </div>
      ))}
      {item.note && <div className="dchart-tip__note">{item.note}</div>}
    </div>
  );
}

// Column chart (stacked when given several series) built from plain elements, so it mirrors in
// right-to-left layouts and each column can carry a hover and keyboard-focus tooltip.
// data:   [{ key, label, short?, current?, values: { [seriesKey]: number }, note? }]
// series: [{ key, label, color }], listed bottom-up; color may be a function of the item.
export default function ColumnChart({
  data,
  series,
  label,
  height = 150,
  integer = true,
  formatValue = (v) => v,
  formatTick = formatValue,
  formatCap = formatValue,
  showCap = () => true,
}) {
  const totals = data.map((item) => series.reduce((sum, s) => sum + valueOf(item, s.key), 0));
  const ticks = niceTicks(Math.max(0, ...totals), { integer });
  const top = ticks.at(-1);
  const widest = ticks.map((t) => String(formatTick(t))).sort((a, b) => b.length - a.length)[0];

  return (
    <div className="dchart" style={{ '--dchart-h': `${height}px` }}>
      <div className="dchart__yaxis" aria-hidden="true">
        <span className="dchart__sizer">{widest}</span>
        {ticks.map((t) => (
          <span key={t} className="dchart__tick" style={{ '--at': t / top }}>{formatTick(t)}</span>
        ))}
      </div>

      <div className="dchart__plot">
        <div aria-hidden="true">
          {ticks.slice(1).map((t) => (
            <span key={t} className="dchart__gridline" style={{ '--at': t / top }} />
          ))}
        </div>
        <div className="dchart__cols" role="list" aria-label={label}>
          {data.map((item, i) => {
            const total = totals[i];
            // Drawn top-down, so the top segment gets the rounded end.
            const parts = [...series].reverse().filter((s) => valueOf(item, s.key) > 0);
            const summary = series
              .map((s) => (s.label ? `${s.label} ${formatValue(valueOf(item, s.key))}` : formatValue(valueOf(item, s.key))))
              .join(', ');
            return (
              <Tooltip
                key={item.key}
                title={<ColumnTooltip item={item} series={series} formatValue={formatValue} />}
                trigger={['hover', 'focus']}
                mouseEnterDelay={0.05}
              >
                <div className="dchart__band" role="listitem" tabIndex={0} aria-label={`${item.label}: ${summary}`}>
                  {total > 0 && showCap(item, total) && <span className="dchart__cap">{formatCap(total)}</span>}
                  <div className="dchart__stack" style={{ '--at': total / top }}>
                    {parts.map((s) => (
                      <span key={s.key} style={{ flexGrow: valueOf(item, s.key), background: colorOf(s, item) }} />
                    ))}
                  </div>
                </div>
              </Tooltip>
            );
          })}
        </div>
      </div>

      <div className="dchart__xaxis" aria-hidden="true">
        {data.map((item) => (
          <span key={item.key} className={item.current ? 'is-current' : undefined}>{item.short ?? item.label}</span>
        ))}
      </div>
    </div>
  );
}
