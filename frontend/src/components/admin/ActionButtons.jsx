import { Button, Flex, Tooltip } from 'antd';
import {
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlayCircleOutlined,
  StopOutlined,
} from '@ant-design/icons';

const ACTION_ICONS = {
  view: <EyeOutlined />,
  edit: <EditOutlined />,
  approve: <CheckOutlined />,
  reject: <CloseOutlined />,
  suspend: <StopOutlined />,
  activate: <PlayCircleOutlined />,
  delete: <DeleteOutlined />,
  approveProfile: <CheckOutlined />,
  rejectProfile: <CloseOutlined />,
};

const ACTION_COLORS = {
  view: 'primary',
  edit: 'primary',
  approve: 'green',
  reject: 'danger',
  suspend: 'orange',
  activate: 'green',
  delete: 'danger',
  approveProfile: 'green',
  rejectProfile: 'danger',
};

/**
 * Row actions. `compact` renders icon buttons with tooltips (tables); otherwise
 * labelled buttons (phone cards, drawers).
 * items: [{ key, label, onClick, loading, disabled, tooltip, solid }]
 */
export default function ActionButtons({ items, compact = false, justify, size = 'small' }) {
  return (
    <Flex gap={compact ? 2 : 8} wrap justify={justify} align="center">
      {items.map((item) => {
        const variant = item.solid ? 'solid' : compact ? 'text' : 'filled';
        const button = (
          <Button
            key={item.key}
            size={size}
            color={ACTION_COLORS[item.key] || 'default'}
            variant={variant}
            icon={ACTION_ICONS[item.key]}
            loading={item.loading}
            disabled={item.disabled}
            onClick={item.onClick}
            aria-label={compact ? item.label : undefined}
          >
            {!compact && item.label}
          </Button>
        );
        const tip = item.disabled && item.tooltip ? item.tooltip : compact ? item.label : null;
        return tip ? (
          <Tooltip key={item.key} title={tip}>
            {button}
          </Tooltip>
        ) : (
          button
        );
      })}
    </Flex>
  );
}
