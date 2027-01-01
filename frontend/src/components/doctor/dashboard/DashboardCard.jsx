import { useState } from 'react';
import { Button, Card, Empty, Flex, Skeleton, Tooltip } from 'antd';
import { BarChartOutlined, TableOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

// Compact dashboard card. With `tableToggle`, it offers a switch between the chart and the same
// figures as a table, so no value is reachable only by hovering; `children` is then a function
// that receives `asTable`.
export default function DashboardCard({
  title,
  subtitle,
  extra,
  tableToggle = false,
  loading = false,
  empty = false,
  emptyText,
  fetching = false,
  className = '',
  children,
}) {
  const { t } = useTranslation();
  const [asTable, setAsTable] = useState(false);
  const toggleLabel = asTable ? t('doctor.dashboard.showChart') : t('doctor.dashboard.showTable');

  return (
    <Card
      size="small"
      className={`surface-card dash__card ${className}`.trim()}
      title={
        <div className="dash__card-head">
          <span className="dash__card-title">{title}</span>
          {subtitle && <span className="dash__card-sub">{subtitle}</span>}
        </div>
      }
      extra={
        <Flex align="center" gap={2}>
          {extra}
          {tableToggle && !loading && !empty && (
            <Tooltip title={toggleLabel}>
              <Button
                type="text"
                size="small"
                icon={asTable ? <BarChartOutlined /> : <TableOutlined />}
                aria-label={toggleLabel}
                aria-pressed={asTable}
                onClick={() => setAsTable((v) => !v)}
              />
            </Tooltip>
          )}
        </Flex>
      }
    >
      {loading ? (
        <Skeleton active paragraph={{ rows: 3 }} title={false} />
      ) : empty ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} className="dash__empty" />
      ) : (
        <div className={fetching ? 'dash__refetching' : undefined}>
          {typeof children === 'function' ? children(asTable) : children}
        </div>
      )}
    </Card>
  );
}
