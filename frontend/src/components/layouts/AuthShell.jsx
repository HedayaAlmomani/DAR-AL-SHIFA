import { Link } from 'react-router-dom';
import { Card, Flex, Typography } from 'antd';
import { CheckCircleFilled } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import Logo from '../common/Logo';
import LanguageSwitcher from '../common/LanguageSwitcher';
import ThemeToggle from '../common/ThemeToggle';
import heroImg from '../../assets/LoginImg.png';

// Split-screen frame for login, registration and password-reset pages.
// The brand panel hides on small screens; the form card is always centred.
export default function AuthShell({ title, subtitle, children, width = 460, footer, icon }) {
  const { t } = useTranslation();
  const points = ['auth.shell.point1', 'auth.shell.point2', 'auth.shell.point3'];

  return (
    <div className="auth-shell">
      <aside className="auth-shell__brand">
        <Logo />
        <div className="auth-shell__brand-body">
          <Typography.Title level={2} className="auth-shell__headline">
            {t('auth.shell.headline', { defaultValue: t('common.tagline') })}
          </Typography.Title>
          <Flex vertical gap={12}>
            {points.map((k) => (
              <Flex key={k} align="center" gap={10} className="auth-shell__point">
                <CheckCircleFilled /> {t(k, { defaultValue: '' })}
              </Flex>
            ))}
          </Flex>
        </div>
        <img src={heroImg} alt="" className="auth-shell__img" />
      </aside>

      <main className="auth-shell__main">
        <Flex justify="space-between" align="center" className="auth-shell__topbar">
          <span className="auth-shell__mobile-logo"><Logo /></span>
          <Flex gap={4} style={{ marginInlineStart: 'auto' }}>
            <LanguageSwitcher />
            <ThemeToggle />
          </Flex>
        </Flex>
        <Flex flex={1} align="center" justify="center" className="auth-shell__center">
          <div style={{ width: '100%', maxWidth: width }}>
            <Card className="auth-card">
              {icon && <div className="auth-card__icon">{icon}</div>}
              <Typography.Title level={3} style={{ marginBottom: 4 }}>{title}</Typography.Title>
              {subtitle && <Typography.Paragraph type="secondary">{subtitle}</Typography.Paragraph>}
              {children}
            </Card>
            {footer && <div className="auth-shell__footer">{footer}</div>}
            <div className="auth-shell__home">
              <Link to="/">{t('common.actions.goHome')}</Link>
            </div>
          </div>
        </Flex>
      </main>
    </div>
  );
}
