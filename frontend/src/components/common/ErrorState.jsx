import { Button, Result } from 'antd';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../../services/api';

// Full-width error with a retry button, for failed page-level queries.
export default function ErrorState({ error, onRetry, title }) {
  const { t } = useTranslation();
  return (
    <Result
      status="warning"
      title={title || t('common.states.error')}
      subTitle={getErrorMessage(error, t('common.errors.loadFailed'))}
      extra={onRetry && <Button type="primary" onClick={() => onRetry()}>{t('common.actions.retry')}</Button>}
    />
  );
}
