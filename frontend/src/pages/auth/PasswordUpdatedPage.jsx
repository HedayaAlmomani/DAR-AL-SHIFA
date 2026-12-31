import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import AuthShell from '../../components/layouts/AuthShell';
import AuthSubmitButton from '../../components/auth/AuthSubmitButton';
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
      <AuthSubmitButton onClick={() => navigate('/login', { replace: true })} style={{ marginTop: 8 }}>
        {t('auth.updated.goToLogin')}
      </AuthSubmitButton>
    </AuthShell>
  );
}
