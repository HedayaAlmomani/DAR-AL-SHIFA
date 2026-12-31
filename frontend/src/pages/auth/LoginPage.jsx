import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Alert, Button, Card, Checkbox, Divider, Flex, Form, Input, Segmented, Typography } from 'antd';
import {
  ArrowLeftOutlined, ArrowRightOutlined, CalendarOutlined, HeartOutlined, LockOutlined, MailOutlined,
  MedicineBoxOutlined, SafetyCertificateOutlined, UserOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import Logo from '../../components/common/Logo';
import LanguageSwitcher from '../../components/common/LanguageSwitcher';
import ThemeToggle from '../../components/common/ThemeToggle';
import RouterLink from '../../components/auth/RouterLink';
import { useSignIn } from '../../components/auth/useSignIn';
import { getRememberedEmail, setRememberedEmail, signInErrorMessage } from '../../components/auth/authUtils';
import { DASHBOARD_PATH, useAuth } from '../../contexts/authContext';
import { useLanguage } from '../../hooks/useLanguage';
import heroImg from '../../assets/LoginDoctor.png';
import '../../components/auth/loginPage.css';

const NOTICES = {
  registered: 'auth.login.registered',
  passwordChanged: 'auth.login.passwordChanged',
};

const FEATURES = [
  { key: 'booking', icon: <CalendarOutlined /> },
  { key: 'trusted', icon: <SafetyCertificateOutlined /> },
  { key: 'tracking', icon: <HeartOutlined /> },
];

// Bottom-left brand wave with a heartbeat outline (decorative).
function BrandWave() {
  return (
    <svg className="login-split__wave" viewBox="0 0 900 360" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="login-wave" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--app-secondary)', stopOpacity: 0.9 }} />
          <stop offset="1" style={{ stopColor: 'var(--app-primary)', stopOpacity: 0.75 }} />
        </linearGradient>
      </defs>
      <path d="M0 120 C 180 40, 360 60, 520 170 S 800 330, 900 360 L 0 360 Z" fill="url(#login-wave)" />
      <path d="M0 175 C 160 110, 330 130, 470 220 S 720 350, 820 360 L 0 360 Z" fill="url(#login-wave)" opacity="0.55" />
      <g className="login-split__wave-heart" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M150 330 C 90 290, 60 255, 60 220 a 40 40 0 0 1 90 -20 a 40 40 0 0 1 90 20 c 0 35 -30 70 -90 110 Z" />
        <path d="M40 260 h 55 l 18 -30 l 22 55 l 18 -40 l 12 15 h 70" />
      </g>
    </svg>
  );
}

export default function LoginPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const { isRTL } = useLanguage();
  const { isAuthenticated, role: sessionRole } = useAuth();
  const signIn = useSignIn();
  const [role, setRole] = useState(location.state?.role === 'doctor' ? 'doctor' : 'patient');
  const [initialValues] = useState(() => {
    const remembered = getRememberedEmail();
    return { email: location.state?.email || remembered, password: '', remember: !!remembered };
  });

  // Already signed in: go straight to the dashboard (but not while this form is finishing a login).
  if (isAuthenticated && signIn.isIdle) {
    return <Navigate to={DASHBOARD_PATH[sessionRole] || '/'} replace />;
  }

  const notice = NOTICES[location.state?.notice];
  const SubmitArrow = isRTL ? ArrowLeftOutlined : ArrowRightOutlined;

  const onFinish = ({ email, password, remember }) => {
    const trimmed = email.trim();
    setRememberedEmail(trimmed, remember);
    signIn.mutate({ role, email: trimmed, password });
  };

  const changeRole = (next) => {
    setRole(next);
    signIn.reset();
  };

  return (
    <div className="login-split">
      <span className="login-split__blob" aria-hidden="true" />
      <BrandWave />

      <aside className="login-split__brand">
        <div className="login-split__brand-logo">
          <Logo size={40} />
          <span className="login-split__tagline">{t('common.tagline')}</span>
        </div>

        <div className="login-split__copy">
          <Typography.Title level={1} className="login-split__headline">{t('auth.login.heroTitle')}</Typography.Title>
          <p className="login-split__lead">{t('auth.login.heroText')}</p>
          <ul className="login-split__features">
            {FEATURES.map((f) => (
              <li key={f.key} className="login-split__feature">
                <span className="login-split__feature-icon" aria-hidden="true">{f.icon}</span>
                <span>
                  <span className="login-split__feature-title">{t(`auth.login.features.${f.key}.title`)}</span>
                  <span className="login-split__feature-text">{t(`auth.login.features.${f.key}.text`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <img src={heroImg} alt="" className="login-split__img" />
      </aside>

      <main className="login-split__main">
        <div className="login-split__topbar">
          <div className="login-split__controls">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>

        <div className="login-split__center">
          <div className="login-split__card-wrap">
            <Card className="login-card" variant="borderless">
              <div className="login-card__brand"><Logo size={34} /></div>
              <Typography.Title level={2} className="login-card__title">{t('auth.login.title')}</Typography.Title>
              <p className="login-card__subtitle">{t('auth.login.subtitle')}</p>

              {notice && <Alert type="success" showIcon title={t(notice)} className="login-card__notice" />}

              <Segmented
                block
                size="large"
                className="login-card__roles"
                aria-label={t('auth.login.roleLabel')}
                value={role}
                onChange={changeRole}
                options={[
                  { value: 'doctor', label: t('auth.login.doctor'), icon: <MedicineBoxOutlined aria-hidden="true" /> },
                  { value: 'patient', label: t('auth.login.patient'), icon: <UserOutlined aria-hidden="true" /> },
                ]}
              />
              <p className="login-card__hint">
                {role === 'doctor' ? t('auth.login.doctorHint') : t('auth.login.patientHint')}
              </p>

              <Form
                className="login-form"
                layout="vertical"
                requiredMark={false}
                initialValues={initialValues}
                onFinish={onFinish}
                noValidate
              >
                <Form.Item
                  label={t('auth.fields.email')}
                  name="email"
                  rules={[
                    { required: true, whitespace: true, message: t('auth.validation.emailRequired') },
                    { type: 'email', message: t('auth.validation.emailInvalid') },
                  ]}
                >
                  <Input
                    type="email"
                    size="large"
                    autoComplete="email"
                    prefix={<MailOutlined />}
                    placeholder={t('auth.fields.email')}
                    dir="ltr"
                  />
                </Form.Item>
                <Form.Item
                  label={t('auth.fields.yourPassword')}
                  name="password"
                  rules={[{ required: true, message: t('auth.validation.passwordRequired') }]}
                >
                  <Input.Password
                    size="large"
                    autoComplete="current-password"
                    prefix={<LockOutlined />}
                    placeholder={t('auth.fields.password')}
                  />
                </Form.Item>

                <Flex justify="space-between" align="center" wrap gap={8} className="login-form__row">
                  <Form.Item name="remember" valuePropName="checked" noStyle>
                    <Checkbox>{t('auth.fields.rememberMe')}</Checkbox>
                  </Form.Item>
                  <RouterLink to="/forgot-password">{t('auth.login.forgot')}</RouterLink>
                </Flex>

                {signIn.isError && (
                  <Alert type="error" showIcon title={signInErrorMessage(signIn.error, t)} className="login-card__error" />
                )}

                <Button type="primary" htmlType="submit" size="large" block loading={signIn.isPending} className="login-card__submit">
                  {t('auth.login.submit')}
                  {!signIn.isPending && <SubmitArrow aria-hidden="true" />}
                </Button>
              </Form>

              <p className="login-card__signup">
                {t('auth.login.noAccount')} <RouterLink to="/register">{t('auth.login.signUp')}</RouterLink>
              </p>
              <Divider className="login-card__divider" />
              <p className="login-card__doctor">
                {t('auth.login.doctorPrompt')} <RouterLink to="/doctor/register">{t('auth.login.doctorLink')}</RouterLink>
              </p>
            </Card>

            <div className="login-split__footer">
              {t('auth.login.adminPrompt')} <RouterLink to="/admin/login">{t('auth.login.adminLink')}</RouterLink>
              <span className="login-split__footer-sep" aria-hidden="true">·</span>
              <Link to="/">{t('common.actions.goHome')}</Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
