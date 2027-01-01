import { Avatar, Dropdown, Flex, Typography } from 'antd';
import { DashboardOutlined, DownOutlined, LogoutOutlined, SettingOutlined, UserOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { DASHBOARD_PATH, PROFILE_PATH, useAuth } from '../../contexts/authContext';
import { fullName, initials } from '../../utils/format';

const AVATAR_STYLE = { background: 'linear-gradient(135deg, var(--app-primary), var(--app-secondary))' };

// chip: the dashboard header's bordered style (square avatar, caret, and the avatar repeated at the top of the menu).
export default function UserMenu({ showDashboard = false, compact = false, chip = false }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, role, logout } = useAuth();
  const name = fullName(user) || user?.email || t(`common.layout.roles.${role}`);
  const roleLabel = t(`common.layout.roles.${role}`);

  const handleLogout = () => {
    logout();
    navigate(role === 'admin' ? '/admin/login' : '/login');
  };

  const avatar = (size) => (
    <Avatar
      size={size}
      shape={chip ? 'square' : 'circle'}
      className={chip ? 'user-menu__avatar' : undefined}
      src={user?.profilePhoto || undefined}
      style={AVATAR_STYLE}
    >
      {initials(user)}
    </Avatar>
  );

  const who = (
    <div style={{ padding: '4px 0', minWidth: 0 }}>
      <Typography.Text strong style={{ display: 'block' }}>{name}</Typography.Text>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>{roleLabel}</Typography.Text>
    </div>
  );

  const items = [
    {
      key: 'who',
      type: 'group',
      label: chip ? (
        <Flex align="center" gap={10} className="user-menu-dropdown__who">
          {avatar(40)}
          {who}
        </Flex>
      ) : who,
    },
    { type: 'divider' },
    showDashboard && { key: 'dashboard', icon: <DashboardOutlined />, label: t('common.nav.dashboard'), onClick: () => navigate(DASHBOARD_PATH[role]) },
    PROFILE_PATH[role] && { key: 'profile', icon: <UserOutlined />, label: t('common.nav.profile'), onClick: () => navigate(PROFILE_PATH[role]) },
    { key: 'settings', icon: <SettingOutlined />, label: t('common.nav.settings'), onClick: () => navigate('/settings') },
    { type: 'divider' },
    { key: 'logout', icon: <LogoutOutlined />, label: t('common.actions.logout'), danger: true, onClick: handleLogout },
  ].filter(Boolean);

  return (
    <Dropdown
      menu={{ items }}
      trigger={['click']}
      placement="bottomRight"
      classNames={chip ? { root: 'user-menu-dropdown' } : undefined}
    >
      <Flex
        align="center"
        gap={chip ? 8 : 10}
        className={`user-menu${chip ? ' user-menu--chip' : ''}${chip && compact ? ' user-menu--compact' : ''}`}
        role="button"
        tabIndex={0}
        aria-label={name}
      >
        {avatar(chip ? 30 : undefined)}
        {!compact && (
          <span className="user-menu__text">
            <span className="user-menu__name">{name}</span>
            <span className="user-menu__role">{roleLabel}</span>
          </span>
        )}
        {chip && !compact && <DownOutlined className="user-menu__caret" aria-hidden="true" />}
      </Flex>
    </Dropdown>
  );
}
