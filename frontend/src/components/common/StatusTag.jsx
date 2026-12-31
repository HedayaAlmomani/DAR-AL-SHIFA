import { Tag } from 'antd';
import { useTranslation } from 'react-i18next';

const COLORS = {
  PENDING: 'gold',
  PENDING_REVIEW: 'gold',
  CONFIRMED: 'blue',
  COMPLETED: 'green',
  APPROVED: 'green',
  ACTIVE: 'green',
  SUCCESS: 'green',
  PAID: 'cyan',
  CANCELLED: 'red',
  REJECTED: 'red',
  FAILED: 'red',
  SUSPENDED: 'volcano',
  MISSED: 'red',
  REFUNDED: 'purple',
  UNPAID: 'orange',
  NOT_SUBMITTED: 'default',
  DELETED: 'default',
};

// Accepts backend values in any case ("PENDING", "Pending", "pending review").
export default function StatusTag({ status, style }) {
  const { t } = useTranslation();
  if (!status) return null;
  const key = String(status).trim().toUpperCase().replace(/\s+/g, '_');
  return (
    <Tag color={COLORS[key] || 'default'} variant="filled" style={{ fontWeight: 500, ...style }}>
      {t(`common.status.${key}`, { defaultValue: status })}
    </Tag>
  );
}
