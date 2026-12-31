import { Flex, Typography } from 'antd';

export default function PageHeader({ title, subtitle, extra, icon }) {
  return (
    <Flex className="page-header" justify="space-between" align="center" wrap gap={16}>
      <Flex align="center" gap={14} style={{ minWidth: 0 }}>
        {icon && <span className="page-header__icon">{icon}</span>}
        <div style={{ minWidth: 0 }}>
          <Typography.Title level={3} style={{ margin: 0 }}>{title}</Typography.Title>
          {subtitle && <Typography.Text type="secondary">{subtitle}</Typography.Text>}
        </div>
      </Flex>
      {extra && <Flex gap={8} wrap align="center">{extra}</Flex>}
    </Flex>
  );
}
