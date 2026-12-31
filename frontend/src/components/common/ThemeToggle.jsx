import { Button, Tooltip } from 'antd';
import { MoonOutlined, SunOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../hooks/useAppTheme';

export default function ThemeToggle() {
  const { t } = useTranslation();
  const { isDark, toggleDark } = useAppTheme();
  const label = isDark ? t('common.layout.switchToLight') : t('common.layout.switchToDark');
  return (
    <Tooltip title={label}>
      <Button type="text" shape="circle" icon={isDark ? <SunOutlined /> : <MoonOutlined />} onClick={toggleDark} aria-label={label} />
    </Tooltip>
  );
}
