import { Navigate, useLocation } from 'react-router-dom';
import { Alert, Form, Input } from 'antd';
import { LockOutlined, MailOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import AuthShell from '../../components/layouts/AuthShell';
import AuthSubmitButton from '../../components/auth/AuthSubmitButton';
import RouterLink from '../../components/auth/RouterLink';
import { useSignIn } from '../../components/auth/useSignIn';
import { signInErrorMessage } from '../../components/auth/authUtils';
import { DASHBOARD_PATH, useAuth } from '../../contexts/authContext';

export default function AdminLoginPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const { isAuthenticated, role: sessionRole } = useAuth();
  // Clinic and platform admins share this sign-in; the header's chooser says which one was picked.
  const portal = ['clinic', 'platform'].includes(location.state?.portal) ? location.state.portal : null;
  const signIn = useSignIn();

  if (isAuthenticated && signIn.isIdle) {
    return <Navigate to={DASHBOARD_PATH[sessionRole] || '/'} replace />;
  }

  const onFinish = ({ email, password }) => signIn.mutate({ role: 'admin', email: email.trim(), password });

  return (
    <AuthShell
      audience="clinic"
      eyebrow={t(portal ? `auth.admin.portals.${portal}.eyebrow` : 'auth.admin.portal')}
      title={t('auth.admin.title')}
      subtitle={t(portal ? `auth.admin.portals.${portal}.subtitle` : 'auth.admin.subtitle')}
      prompt={<>{t('auth.admin.newClinic')} <RouterLink to="/register/clinic">{t('auth.admin.startTrial')}</RouterLink></>}
      footer={<>{t('auth.admin.notAdmin')} <RouterLink to="/login">{t('auth.admin.userLogin')}</RouterLink></>}
    >
      <Form className="login-form" layout="vertical" requiredMark={false} onFinish={onFinish} noValidate>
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
            autoComplete="username"
            prefix={<MailOutlined />}
            placeholder={t('auth.fields.emailPlaceholder')}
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
            placeholder={t('auth.fields.passwordPlaceholder')}
          />
        </Form.Item>

        {signIn.isError && (
          <Alert type="error" showIcon title={signInErrorMessage(signIn.error, t)} className="login-card__error" />
        )}

        <AuthSubmitButton htmlType="submit" loading={signIn.isPending}>
          {t('auth.admin.submit')}
        </AuthSubmitButton>
      </Form>
    </AuthShell>
  );
}
