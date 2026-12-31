import { useNavigate } from 'react-router-dom';
import { Button, Card, Flex, Typography, theme } from 'antd';
import { DeleteOutlined, WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

// Link to /patient/acc-delete, as in the original profile page.
export default function DangerZoneCard() {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const navigate = useNavigate();

  return (
    <Card className="surface-card" style={{ height: '100%', borderColor: token.colorErrorBorder }}>
      <Flex gap={16} align="start" wrap>
        <span
          style={{
            width: 46,
            height: 46,
            flexShrink: 0,
            borderRadius: 12,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 22,
            color: token.colorError,
            background: token.colorErrorBg,
          }}
        >
          <WarningOutlined />
        </span>
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          <Typography.Title level={5} style={{ marginTop: 0, color: token.colorError }}>{t('account.danger.title')}</Typography.Title>
          <Typography.Paragraph type="secondary">{t('account.danger.text')}</Typography.Paragraph>
          <Button danger type="primary" icon={<DeleteOutlined />} onClick={() => navigate('/patient/acc-delete')}>
            {t('account.danger.button')}
          </Button>
        </div>
      </Flex>
    </Card>
  );
}
