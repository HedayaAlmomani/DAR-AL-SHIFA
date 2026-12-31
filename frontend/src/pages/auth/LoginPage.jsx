import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Alert, Checkbox, Flex, Form, Input, Segmented } from 'antd';
import { LockOutlined, MailOutlined, MedicineBoxOutlined, UserOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import AuthShell from '../../components/layouts/AuthShell';
import AuthSubmitButton from '../../components/auth/AuthSubmitButton';
import RouterLink from '../../components/auth/RouterLink';
import { useSignIn } from '../../components/auth/useSignIn';
import { getRememberedEmail, setRememberedEmail, signInErrorMessage } from '../../components/auth/authUtils';
import { DASHBOARD_PATH, useAuth } from '../../contexts/authContext';

const NOTICES = {
  registered: 'auth.login.registered',
  passwordChanged: 'auth.login.passwordChanged',
};

export default function LoginPage() {
  const { t } = useTranslation();
  const location = useLocation();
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
    <AuthShell
      title={t('auth.login.title')}
      subtitle={t('auth.login.subtitle')}
      prompt={<>{t('auth.login.noAccount')} <RouterLink to="/register">{t('auth.login.signUp')}</RouterLink></>}
      more={<>{t('auth.login.doctorPrompt')} <RouterLink to="/doctor/register">{t('auth.login.doctorLink')}</RouterLink></>}
      footer={<>{t('auth.login.adminPrompt')} <RouterLink to="/admin/login">{t('auth.login.adminLink')}</RouterLink></>}
    >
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

        <AuthSubmitButton htmlType="submit" loading={signIn.isPending}>
          {t('auth.login.submit')}
        </AuthSubmitButton>
      </Form>
    </AuthShell>
  );
}
