import { Button, Card, Flex, Tag, Typography } from 'antd';
import { CheckCircleFilled, CheckOutlined, TeamOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { doctorLimitLabel, formatJod, planPrice, usePlanText } from './subscriptionUtils';
import './subscription.css';

/**
 * One plan: name, price for the chosen cycle, doctor limit and description.
 * `selected` highlights it (registration), `current` marks the clinic's plan.
 * `action` is { label, onClick, disabled, loading, type } for the button.
 */
export default function PlanCard({ plan, cycle = 'MONTHLY', selected = false, current = false, onSelect, action, footer }) {
  const { t } = useTranslation();
  const text = usePlanText();
  const price = planPrice(plan, cycle);
  const clickable = typeof onSelect === 'function';

  return (
    <Card
      className={`plan-card${selected ? ' plan-card--selected' : ''}${clickable ? ' plan-card--clickable' : ''}`}
      onClick={clickable ? () => onSelect(plan) : undefined}
      role={clickable ? 'radio' : undefined}
      aria-checked={clickable ? selected : undefined}
      aria-label={clickable ? text.name(plan) : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={clickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(plan); } } : undefined}
    >
      <Flex vertical gap={10} style={{ height: '100%' }}>
        <Flex justify="space-between" align="center" gap={8}>
          <Typography.Title level={5} style={{ margin: 0 }}>{text.name(plan)}</Typography.Title>
          {current && <Tag color="blue" variant="filled" style={{ marginInlineEnd: 0 }}>{t('admin.subscription.currentPlan')}</Tag>}
          {selected && !current && <CheckCircleFilled className="plan-card__check" aria-hidden="true" />}
        </Flex>
        <div className="plan-card__price">
          {price == null ? (
            <Typography.Text strong className="plan-card__amount">{t('admin.subscription.onRequest')}</Typography.Text>
          ) : (
            <>
              <Typography.Text strong className="plan-card__amount">{formatJod(price, t)}</Typography.Text>
              <Typography.Text type="secondary"> {cycle === 'YEARLY' ? t('admin.subscription.perYear') : t('admin.subscription.perMonth')}</Typography.Text>
            </>
          )}
        </div>
        <Flex align="center" gap={8}>
          <TeamOutlined aria-hidden="true" />
          <Typography.Text strong>{doctorLimitLabel(plan.maxDoctors, t)}</Typography.Text>
        </Flex>
        {text.description(plan) && <Typography.Paragraph type="secondary" style={{ margin: 0 }}>{text.description(plan)}</Typography.Paragraph>}
        <Flex vertical gap={4} className="plan-card__features">
          {['booking', 'directory', 'staff'].map((k) => (
            <Typography.Text key={k}><CheckOutlined className="plan-card__tick" aria-hidden="true" /> {t(`admin.subscription.features.${k}`)}</Typography.Text>
          ))}
        </Flex>
        {footer}
        {action && (
          <Button
            block
            type={action.type ?? 'default'}
            disabled={action.disabled}
            loading={action.loading}
            onClick={(e) => { e.stopPropagation(); action.onClick?.(); }}
            style={{ marginTop: 'auto' }}
          >
            {action.label}
          </Button>
        )}
      </Flex>
    </Card>
  );
}
