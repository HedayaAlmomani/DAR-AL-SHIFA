import { Avatar, Dropdown, Flex, Typography } from 'antd';
import { DashboardOutlined, LogoutOutlined, SettingOutlined, UserOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { DASHBOARD_PATH, PROFILE_PATH, useAuth } from '../../contexts/authContext';
import { fullName, initials } from '../../utils/format';

export default function UserMenu({ showDashboard = false, compact = false }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, role, logout } = useAuth();
  const name = fullName(user) || user?.email || t(`common.layout.roles.${role}`);

  const handleLogout = () => {
    logout();
    navigate(role === 'admin' ? '/admin/login' : '/login');
  };

  const items = [
    {
      key: 'who',
      type: 'group',
      label: (
        <div style={{ padding: '4px 0' }}>
          <Typography.Text strong style={{ display: 'block' }}>{name}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t(`common.layout.roles.${role}`)}</Typography.Text>
        </div>
      ),
    },
    { type: 'divider' },
    showDashboard && { key: 'dashboard', icon: <DashboardOutlined />, label: t('common.nav.dashboard'), onClick: () => navigate(DASHBOARD_PATH[role]) },
    PROFILE_PATH[role] && { key: 'profile', icon: <UserOutlined />, label: t('common.nav.profile'), onClick: () => navigate(PROFILE_PATH[role]) },
    { key: 'settings', icon: <SettingOutlined />, label: t('common.nav.settings'), onClick: () => navigate('/settings') },
    { type: 'divider' },
    { key: 'logout', icon: <LogoutOutlined />, label: t('common.actions.logout'), danger: true, onClick: handleLogout },
  ].filter(Boolean);

  return (
    <Dropdown menu={{ items }} trigger={['click']} placement="bottomRight">
      <Flex align="center" gap={10} className="user-menu" role="button" tabIndex={0} aria-label={name}>
        <Avatar src={user?.profilePhoto || undefined} style={{ background: 'linear-gradient(135deg, var(--app-primary), var(--app-secondary))' }}>
          {initials(user)}
        </Avatar>
        {!compact && (
          <span className="user-menu__text">
            <span className="user-menu__name">{name}</span>
            <span className="user-menu__role">{t(`common.layout.roles.${role}`)}</span>
          </span>
        )}
      </Flex>
    </Dropdown>
  );
}
