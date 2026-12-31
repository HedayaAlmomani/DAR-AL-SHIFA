import { Navigate } from 'react-router-dom';
import { Alert, Button, Form, Input, Typography } from 'antd';
import { LockOutlined, MailOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import AuthShell from '../../components/layouts/AuthShell';
import RouterLink from '../../components/auth/RouterLink';
import { useSignIn } from '../../components/auth/useSignIn';
import { signInErrorMessage } from '../../components/auth/authUtils';
import { DASHBOARD_PATH, useAuth } from '../../contexts/authContext';

export default function AdminLoginPage() {
  const { t } = useTranslation();
  const { isAuthenticated, role: sessionRole } = useAuth();
  const signIn = useSignIn();

  if (isAuthenticated && signIn.isIdle) {
    return <Navigate to={DASHBOARD_PATH[sessionRole] || '/'} replace />;
  }

  const onFinish = ({ email, password }) => signIn.mutate({ role: 'admin', email: email.trim(), password });

  return (
    <AuthShell
      icon={<SafetyCertificateOutlined />}
      title={t('auth.admin.title')}
      subtitle={
        <>
          <span className="section-eyebrow" style={{ display: 'block', marginBottom: 4 }}>{t('auth.admin.portal')}</span>
          {t('auth.admin.subtitle')}
        </>
      }
      footer={
        <Typography.Text type="secondary">
          {t('auth.admin.notAdmin')} <RouterLink to="/login">{t('auth.admin.userLogin')}</RouterLink>
        </Typography.Text>
      }
    >
      <Form layout="vertical" requiredMark={false} onFinish={onFinish} noValidate style={{ marginTop: 8 }}>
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
          <Alert type="error" showIcon title={signInErrorMessage(signIn.error, t)} style={{ marginBottom: 16 }} />
        )}

        <Button type="primary" htmlType="submit" size="large" block loading={signIn.isPending}>
          {t('auth.admin.submit')}
        </Button>
      </Form>
    </AuthShell>
  );
}
