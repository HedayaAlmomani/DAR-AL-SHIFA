import { useNavigate } from 'react-router-dom';
import { Button, Card, Typography, theme } from 'antd';
import { DeleteOutlined, WarningOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

// Link to /patient/acc-delete, as in the original profile page.
export default function DangerZoneCard() {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const navigate = useNavigate();

  return (
    <Card
      className="surface-card"
      style={{ borderColor: token.colorErrorBorder }}
      title={
        <span className="patient-profile__card-title" style={{ color: token.colorError }}>
          <WarningOutlined /> {t('account.danger.title')}
        </span>
      }
    >
      <Typography.Paragraph type="secondary" className="patient-profile__card-text">{t('account.danger.text')}</Typography.Paragraph>
      <Button danger block icon={<DeleteOutlined />} onClick={() => navigate('/patient/acc-delete')} className="patient-profile__card-action">
        {t('account.danger.button')}
      </Button>
    </Card>
  );
}
