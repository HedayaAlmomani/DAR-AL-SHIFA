import { Suspense, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Button, Divider, Drawer, Flex, Grid, Layout, Space, Typography } from 'antd';
import { MailOutlined, MenuOutlined, PhoneOutlined, EnvironmentOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { DASHBOARD_PATH, useAuth } from '../../contexts/authContext';
import { useLanguage } from '../../hooks/useLanguage';
import Logo from '../common/Logo';
import LanguageSwitcher from '../common/LanguageSwitcher';
import ThemeToggle from '../common/ThemeToggle';
import NotificationBell from '../common/NotificationBell';
import UserMenu from '../common/UserMenu';
import PageLoader from '../common/PageLoader';
import AccountChooserModal from '../auth/AccountChooserModal';
import { PUBLIC_LINKS } from './menus';
import { CONTACT_EMAIL, CONTACT_PHONE } from '../public/contact';

const { Header, Content, Footer } = Layout;

export function SiteFooter() {
  const { t } = useTranslation();
  return (
    <Footer className="site-footer">
      <div className="site-container">
        <div className="site-footer__grid">
          <div>
            <Logo />
            <Typography.Paragraph type="secondary" style={{ marginTop: 14, maxWidth: 340 }}>
              {t('common.layout.footerAbout')}
            </Typography.Paragraph>
          </div>
          <div>
            <Typography.Title level={5}>{t('common.layout.quickLinks')}</Typography.Title>
            <Flex vertical gap={8}>
              {PUBLIC_LINKS.map((l) => (
                <Link key={l.to} to={l.to} className="site-footer__link">{t(l.label)}</Link>
              ))}
              <Link to="/register/clinic" className="site-footer__link">{t('common.nav.registerClinic')}</Link>
            </Flex>
          </div>
          <div>
            <Typography.Title level={5}>{t('common.layout.contactInfo')}</Typography.Title>
            <Flex vertical gap={10}>
              <Typography.Text type="secondary"><PhoneOutlined /> <a href={`tel:${CONTACT_PHONE.replace(/\s/g, '')}`} dir="ltr">{CONTACT_PHONE}</a></Typography.Text>
              <Typography.Text type="secondary"><MailOutlined /> <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></Typography.Text>
              <Typography.Text type="secondary"><EnvironmentOutlined /> {t('public.contact.addressValue')}</Typography.Text>
            </Flex>
          </div>
        </div>
        <Divider />
        <Typography.Text type="secondary" style={{ fontSize: 13 }}>
          © {new Date().getFullYear()} {t('common.appName')}. {t('common.layout.rights')}
        </Typography.Text>
      </div>
    </Footer>
  );
}

// contained: wrap the page in the site width with padding (for pages built for the dashboard, like Settings).
export default function PublicLayout({ contained = false }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isAuthenticated, role } = useAuth();
  const { isRTL } = useLanguage();
  const screens = Grid.useBreakpoint();
  const [open, setOpen] = useState(false);
  // 'login' | 'register' | null: which account chooser is open.
  const [chooser, setChooser] = useState(null);
  const openChooser = (mode) => { setOpen(false); setChooser(mode); };
  // The full menu needs ~1,100px (six links plus the account buttons); below
  // that the header uses the menu drawer instead of wrapping.
  const isDesktop = !!screens.xl;

  const authButtons = isAuthenticated ? (
    <>
      <Button type="primary" onClick={() => { setOpen(false); navigate(DASHBOARD_PATH[role]); }}>
        {t('common.nav.dashboard')}
      </Button>
    </>
  ) : (
    <>
      <Button aria-haspopup="dialog" onClick={() => openChooser('login')}>{t('common.actions.login')}</Button>
      <Button type="primary" aria-haspopup="dialog" onClick={() => openChooser('register')}>{t('common.actions.register')}</Button>
    </>
  );

  return (
    <Layout className="public-layout">
      <Header className="site-header">
        <div className="site-container site-header__inner">
          <Logo />
          {isDesktop && (
            <nav className="site-nav">
              {PUBLIC_LINKS.map((l) => (
                <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `site-nav__link${isActive ? ' is-active' : ''}`}>
                  {t(l.label)}
                </NavLink>
              ))}
            </nav>
          )}
          <Flex align="center" gap={6}>
            {screens.md && <LanguageSwitcher />}
            <ThemeToggle />
            {isAuthenticated && <NotificationBell />}
            {isDesktop && <Space>{authButtons}</Space>}
            {isAuthenticated && <UserMenu compact showDashboard />}
            {!isDesktop && <Button type="text" icon={<MenuOutlined />} aria-label={t('common.nav.menu')} onClick={() => setOpen(true)} />}
          </Flex>
        </div>
      </Header>

      <Drawer open={open} onClose={() => setOpen(false)} placement={isRTL ? 'left' : 'right'} size={300} title={<Logo />}>
        <Flex vertical gap={4}>
          {PUBLIC_LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) => `drawer-link${isActive ? ' is-active' : ''}`}
            >
              {t(l.label)}
            </NavLink>
          ))}
        </Flex>
        <Divider />
        <Flex vertical gap={10}>
          {authButtons}
          <LanguageSwitcher block />
        </Flex>
      </Drawer>

      <AccountChooserModal mode={chooser} onClose={() => setChooser(null)} onSwitch={setChooser} />

      <Content className="public-content">
        <Suspense fallback={<PageLoader />}>
          {contained ? (
            <div className="site-container site-section--tight"><Outlet /></div>
          ) : (
            <Outlet />
          )}
        </Suspense>
      </Content>
      <SiteFooter />
    </Layout>
  );
}
