import { useState } from 'react';
import { Card, Empty, Flex, Pagination, Skeleton, Table, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { useIsMobile } from './adminUtils';
import './admin.css';

const PAGE_SIZES = [5, 10, 20, 50];

/**
 * A table on tablets/desktops and a list of stacked cards on phones, sharing one
 * client-side pagination. `resetKey` sends the user back to page 1 when filters change.
 */
export default function DataView({
  columns,
  data,
  rowKey = 'id',
  loading = false,
  renderCard,
  emptyText,
  emptyExtra,
  pageSize: initialPageSize = 10,
  scrollX = 880,
  resetKey,
  ariaLabel,
}) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [lastResetKey, setLastResetKey] = useState(resetKey);

  // Back to page 1 when the filters change (adjusting state during render, no effect needed).
  if (resetKey !== lastResetKey) {
    setLastResetKey(resetKey);
    setPage(1);
  }

  const total = data.length;
  const current = Math.min(page, Math.max(1, Math.ceil(total / pageSize)));
  const keyOf = (row) => (typeof rowKey === 'function' ? rowKey(row) : row[rowKey]);
  const onChange = (nextPage, nextSize) => {
    setPage(nextSize !== pageSize ? 1 : nextPage);
    setPageSize(nextSize);
  };
  const showing = t('admin.common.showing', { count: total });

  const empty = (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText}>
      {emptyExtra}
    </Empty>
  );

  if (isMobile) {
    if (loading && !total) {
      return (
        <Flex vertical gap={12} aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Card key={i} size="small" className="admin-record-card">
              <Skeleton active avatar paragraph={{ rows: 2 }} />
            </Card>
          ))}
        </Flex>
      );
    }
    if (!total) return empty;
    const rows = data.slice((current - 1) * pageSize, current * pageSize);
    return (
      <Flex vertical gap={12} role="list" aria-label={ariaLabel}>
        {rows.map((row) => (
          <Card key={keyOf(row)} size="small" className="admin-record-card" role="listitem">
            {renderCard(row)}
          </Card>
        ))}
        <Flex vertical align="center" gap={6}>
          {total > pageSize && (
            <Pagination simple current={current} pageSize={pageSize} total={total} onChange={onChange} />
          )}
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>{showing}</Typography.Text>
        </Flex>
      </Flex>
    );
  }

  return (
    <Table
      rowKey={rowKey}
      columns={columns}
      dataSource={data}
      loading={loading}
      aria-label={ariaLabel}
      scroll={{ x: scrollX }}
      locale={{ emptyText: empty }}
      pagination={{
        current,
        pageSize,
        onChange,
        showSizeChanger: true,
        pageSizeOptions: PAGE_SIZES,
        showTotal: () => showing,
      }}
    />
  );
}
