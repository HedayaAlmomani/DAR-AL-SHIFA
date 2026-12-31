import { Button, Tooltip } from 'antd';
import { GlobalOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '../../hooks/useLanguage';

export default function LanguageSwitcher({ block = false }) {
  const { t } = useTranslation();
  const { language, toggleLanguage } = useLanguage();
  return (
    <Tooltip title={t('common.layout.language')}>
      <Button
        type="text"
        icon={<GlobalOutlined />}
        onClick={toggleLanguage}
        block={block}
        aria-label={t('common.layout.language')}
      >
        {language === 'ar' ? 'English' : 'العربية'}
      </Button>
    </Tooltip>
  );
}
