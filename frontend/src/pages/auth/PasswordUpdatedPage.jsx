import { useNavigate } from 'react-router-dom';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import AuthShell from '../../components/layouts/AuthShell';
import SuccessIcon from '../../components/auth/SuccessIcon';

export default function PasswordUpdatedPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <AuthShell
      icon={<SuccessIcon />}
      title={t('auth.updated.title')}
      subtitle={t('auth.updated.subtitle')}
    >
      <Button type="primary" size="large" block onClick={() => navigate('/login', { replace: true })} style={{ marginTop: 8 }}>
        {t('auth.updated.goToLogin')}
      </Button>
    </AuthShell>
  );
}
