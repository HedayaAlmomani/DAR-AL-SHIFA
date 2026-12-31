import { Button, Result } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export default function NotFoundPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Result
      status="404"
      title={t('common.notFound.title')}
      subTitle={t('common.notFound.subtitle')}
      extra={<Button type="primary" onClick={() => navigate('/')}>{t('common.actions.goHome')}</Button>}
      style={{ padding: '80px 16px' }}
    />
  );
}
