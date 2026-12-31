import { Flex, Typography } from 'antd';
import DoctorAvatar from '../common/DoctorAvatar';

// Avatar + name + secondary line (usually the e-mail), used in tables and cards.
export default function PersonCell({ person, title, subtitle, size = 40, extra }) {
  return (
    <Flex align="center" gap={12} style={{ minWidth: 0 }}>
      <DoctorAvatar person={person} size={size} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <Flex align="center" gap={6} wrap>
          <Typography.Text strong style={{ overflowWrap: 'anywhere' }}>{title}</Typography.Text>
          {extra}
        </Flex>
        {subtitle && (
          <Typography.Text type="secondary" className="text-ltr" style={{ display: 'block', fontSize: 12, overflowWrap: 'anywhere' }}>
            {subtitle}
          </Typography.Text>
        )}
      </div>
    </Flex>
  );
}

// Label / value pairs for phone cards.
export function MetaList({ items }) {
  return (
    <dl className="admin-meta">
      {items.filter(Boolean).map((item) => (
        <div key={item.key} style={{ display: 'contents' }}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
