import { Card, Flex, Skeleton, Typography } from 'antd';

export default function StatCard({ icon, label, value, hint, color = 'var(--app-primary)', loading = false, onClick, className = '' }) {
  return (
    <Card className={`stat-card${onClick ? ' stat-card--link' : ''} ${className}`.trim()} onClick={onClick} hoverable={!!onClick}>
      <Flex align="center" gap={16}>
        <span className="stat-card__icon" style={{ color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}>
          {icon}
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <Typography.Text type="secondary" className="stat-card__label">{label}</Typography.Text>
          {loading ? (
            <Skeleton.Input active size="small" style={{ width: 80, marginTop: 4 }} />
          ) : (
            <div className="stat-card__value">{value}</div>
          )}
          {hint && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{hint}</Typography.Text>}
        </div>
      </Flex>
    </Card>
  );
}
