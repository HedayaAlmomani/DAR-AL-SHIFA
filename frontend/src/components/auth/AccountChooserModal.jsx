import { useId } from 'react';
import { Link } from 'react-router-dom';
import { Button, Modal, Tag, Typography } from 'antd';
import {
  ApartmentOutlined, BankOutlined, InfoCircleOutlined, MedicineBoxOutlined, RightOutlined,
  SafetyCertificateOutlined, UserOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import './accountChooser.css';

// What the header's Log in and Sign up buttons offer, and where each choice goes.
// `state` preselects the right form: the Patient/Doctor switch on /login, and the
// clinic or platform wording on /admin/login (both admins use the same sign-in).
const ACCOUNT_CHOICES = {
  login: [
    {
      group: 'care',
      items: [
        { key: 'patient', icon: <UserOutlined />, tone: 'primary', to: '/login', state: { role: 'patient' } },
        { key: 'doctor', icon: <MedicineBoxOutlined />, tone: 'secondary', to: '/login', state: { role: 'doctor' } },
      ],
    },
    {
      group: 'staff',
      items: [
        { key: 'clinicAdmin', icon: <ApartmentOutlined />, tone: 'violet', to: '/admin/login', state: { portal: 'clinic' } },
        { key: 'superAdmin', icon: <SafetyCertificateOutlined />, tone: 'slate', to: '/admin/login', state: { portal: 'platform' } },
      ],
    },
  ],
  register: [
    {
      group: 'care',
      items: [
        { key: 'patient', icon: <UserOutlined />, tone: 'primary', to: '/register' },
        { key: 'doctor', icon: <MedicineBoxOutlined />, tone: 'secondary', to: '/doctor/register' },
      ],
    },
    {
      group: 'clinics',
      items: [{ key: 'clinic', icon: <BankOutlined />, tone: 'violet', to: '/register/clinic', badge: true }],
    },
  ],
};

// mode: 'login' | 'register' | null (closed). onSwitch(mode) flips between the two.
export default function AccountChooserModal({ mode, onClose, onSwitch }) {
  const { t } = useTranslation();
  const baseId = useId();
  const kind = mode === 'register' ? 'register' : 'login';
  const appName = t('common.appName');
  const text = (key, vars) => t(`auth.chooser.${kind}.${key}`, { appName, ...vars });

  return (
    <Modal
      open={mode === 'login' || mode === 'register'}
      onCancel={onClose}
      footer={null}
      centered
      width={520}
      title={text('title')}
      className="account-chooser"
    >
      <Typography.Paragraph type="secondary" className="account-chooser__intro">{text('intro')}</Typography.Paragraph>

      {ACCOUNT_CHOICES[kind].map((group) => {
        const groupId = `${baseId}-${kind}-${group.group}`;
        return (
          <section key={group.group} className="account-chooser__group" aria-labelledby={groupId}>
            <h3 id={groupId} className="account-chooser__group-title">{t(`auth.chooser.groups.${group.group}`)}</h3>
            <ul className="account-chooser__list">
              {group.items.map((item) => {
                const id = `${baseId}-${kind}-${item.key}`;
                return (
                  <li key={item.key}>
                    <Link
                      to={item.to}
                      state={item.state}
                      onClick={onClose}
                      className={`account-option account-option--${item.tone}`}
                      aria-labelledby={`${id}-title`}
                      aria-describedby={`${id}-desc`}
                    >
                      <span className="account-option__icon" aria-hidden="true">{item.icon}</span>
                      <span className="account-option__text">
                        <span className="account-option__heading">
                          <span id={`${id}-title`} className="account-option__title">{text(`options.${item.key}.title`)}</span>
                          {item.badge && (
                            <Tag color="success" variant="filled" className="account-option__badge" aria-hidden="true">
                              {text(`options.${item.key}.badge`)}
                            </Tag>
                          )}
                        </span>
                        <span id={`${id}-desc`} className="account-option__desc">{text(`options.${item.key}.desc`)}</span>
                      </span>
                      <RightOutlined className="account-option__arrow" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {kind === 'register' && (
        <Typography.Paragraph type="secondary" className="account-chooser__note">
          <InfoCircleOutlined aria-hidden="true" /> {text('note')}
        </Typography.Paragraph>
      )}

      <div className="account-chooser__footer">
        <Typography.Text type="secondary">{text('switchPrompt')}</Typography.Text>
        <Button type="link" size="small" onClick={() => onSwitch(kind === 'login' ? 'register' : 'login')}>
          {text('switchAction')}
        </Button>
      </div>
    </Modal>
  );
}
