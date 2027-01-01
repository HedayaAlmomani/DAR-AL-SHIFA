import { Suspense, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Button, Drawer, Flex, Grid, Layout, Menu, Tag, Typography } from 'antd';
import { LogoutOutlined, MenuFoldOutlined, MenuOutlined, MenuUnfoldOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/authContext';
import { useLanguage } from '../../hooks/useLanguage';
import { useAppTheme } from '../../hooks/useAppTheme';
import Logo from '../common/Logo';
import LanguageSwitcher from '../common/LanguageSwitcher';
import ThemeToggle from '../common/ThemeToggle';
import NotificationBell from '../common/NotificationBell';
import UserMenu from '../common/UserMenu';
import PageLoader from '../common/PageLoader';
import ClinicAccessGate from '../subscription/ClinicAccessGate';
import { useAdminAccess } from '../admin/adminUtils';
import { MENU_ALIASES, ROLE_MENUS } from './menus';

const { Header, Sider, Content } = Layout;

function activeKey(pathname, entries) {
  const aliased = Object.entries(MENU_ALIASES).find(([prefix]) => pathname.startsWith(prefix))?.[1];
  const target = aliased || pathname;
  const match = entries
    .filter((e) => e.path && (target === e.path || target.startsWith(`${e.path}/`)))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return match?.path;
}

export default function DashboardLayout({ role: roleProp }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { role: sessionRole, user, logout } = useAuth();
  const { isRTL } = useLanguage();
  const { isDark } = useAppTheme();
  const screens = Grid.useBreakpoint();
  const isDesktop = !!screens.lg;
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const role = roleProp || sessionRole;
  const adminAccess = useAdminAccess();
  // Platform-only entries need a known platform admin; clinic-only ones a known clinic admin.
  const entries = useMemo(
    () =>
      (ROLE_MENUS[role] || []).filter((e) => {
        if (!e.audience) return true;
        if (!adminAccess.known) return false;
        return e.audience === 'platform' ? adminAccess.isSuperAdmin : !adminAccess.isSuperAdmin;
      }),
    [role, adminAccess.known, adminAccess.isSuperAdmin]
  );
  const selected = activeKey(pathname, entries);

  const items = useMemo(
    () =>
      entries.map((e) =>
        e.soon
          ? {
              key: e.key,
              icon: e.icon,
              disabled: true,
              label: (
                <Flex justify="space-between" align="center">
                  {t(e.label)}
                  <Tag variant="filled" style={{ marginInline: 0, fontSize: 10 }}>{t('common.nav.soon')}</Tag>
                </Flex>
              ),
            }
          : { key: e.path, icon: e.icon, label: t(e.label) }
      ),
    [entries, t]
  );

  const handleLogout = () => {
    logout();
    navigate(role === 'admin' ? '/admin/login' : '/login');
  };

  const onMenuClick = ({ key }) => {
    setDrawerOpen(false);
    navigate(key);
  };

  const sidebar = (showLabels) => (
    <Flex vertical justify="space-between" style={{ height: '100%' }}>
      <div>
        <div className={`sider-logo${showLabels ? '' : ' sider-logo--compact'}`}>
          <Logo to="/" compact={!showLabels} />
        </div>
        <Menu
          mode="inline"
          theme={isDark ? 'dark' : 'light'}
          selectedKeys={selected ? [selected] : []}
          items={items}
          onClick={onMenuClick}
          inlineCollapsed={!showLabels}
          style={{ borderInlineEnd: 0, background: 'transparent' }}
        />
      </div>
      <div style={{ padding: 12 }}>
        <Button
          block
          type="text"
          danger
          icon={<LogoutOutlined />}
          onClick={handleLogout}
          style={{ justifyContent: showLabels ? 'flex-start' : 'center' }}
        >
          {showLabels && t('common.actions.logout')}
        </Button>
      </div>
    </Flex>
  );

  return (
    <Layout className="dashboard-layout" hasSider>
      {isDesktop && (
        <Sider
          width={248}
          collapsedWidth={80}
          collapsed={collapsed}
          className="dashboard-sider"
          theme={isDark ? 'dark' : 'light'}
        >
          {sidebar(!collapsed)}
        </Sider>
      )}
      {!isDesktop && (
        <Drawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          placement={isRTL ? 'right' : 'left'}
          size={272}
          closable={false}
          styles={{ body: { padding: 0 } }}
        >
          {sidebar(true)}
        </Drawer>
      )}
      <Layout>
        <Header className="dashboard-header">
          <Flex align="center" gap={10} style={{ minWidth: 0 }}>
            {isDesktop ? (
              <Button
                type="text"
                aria-label={collapsed ? t('common.nav.expand') : t('common.nav.collapse')}
                icon={collapsed !== isRTL ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={() => setCollapsed((c) => !c)}
              />
            ) : (
              <Button type="text" aria-label={t('common.nav.menu')} icon={<MenuOutlined />} onClick={() => setDrawerOpen(true)} />
            )}
            {!isDesktop && <Logo compact />}
            {screens.md && (
              <Typography.Text ellipsis className="dashboard-header__greeting">
                {t('common.layout.greeting', { name: user?.firstName || t(`common.layout.roles.${role}`) })}
              </Typography.Text>
            )}
          </Flex>
          <Flex align="center" gap={8} className="dashboard-header__actions">
            {screens.sm && <LanguageSwitcher />}
            <ThemeToggle />
            <NotificationBell />
            <UserMenu compact={!screens.md} chip />
          </Flex>
        </Header>
        <Content className="dashboard-content">
          <div className="dashboard-content__inner">
            <Suspense fallback={<PageLoader />}>
              <ClinicAccessGate role={role}>
                <Outlet />
              </ClinicAccessGate>
            </Suspense>
          </div>
        </Content>
      </Layout>
    </Layout>
  );
}
