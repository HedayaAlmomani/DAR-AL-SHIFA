import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Alert, Button, Form, Input } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import AuthShell from '../../components/layouts/AuthShell';
import AuthSubmitButton from '../../components/auth/AuthSubmitButton';
import RouterLink from '../../components/auth/RouterLink';
import PasswordStrength from '../../components/auth/PasswordStrength';
import { PASSWORD_MIN } from '../../components/auth/authUtils';
import { authApi } from '../../services/auth';
import { getErrorMessage } from '../../services/api';

// The backend answers 400 "Invalid or expired reset token" for a used or stale link.
const isTokenError = (error) =>
  error?.response?.status === 400 && /token/i.test(error.response.data?.message || '');

export default function ResetPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [form] = Form.useForm();
  const password = Form.useWatch('password', form);

  const reset = useMutation({
    mutationFn: (body) => authApi.resetPassword(body),
    onSuccess: () => navigate('/forgot-password/resetsuccess', { replace: true }),
  });

  const onFinish = ({ password: pwd }) => reset.mutate({ token, password: pwd });

  const requestNew = (
    <Button size="small" onClick={() => navigate('/forgot-password')}>
      {t('auth.reset.requestNew')}
    </Button>
  );

  let problem = null;
  if (!token) {
    problem = { title: t('auth.reset.missingToken'), description: t('auth.reset.missingTokenText') };
  } else if (reset.isError && isTokenError(reset.error)) {
    problem = { title: t('auth.reset.invalidToken'), description: t('auth.reset.invalidTokenText') };
  }

  return (
    <AuthShell
      title={t('auth.reset.title')}
      subtitle={t('auth.reset.subtitle')}
      footer={<RouterLink to="/login">{t('auth.reset.backToLogin')}</RouterLink>}
    >
      {problem && (
        <Alert type="error" showIcon title={problem.title} description={problem.description} action={requestNew} style={{ marginBottom: 20 }} />
      )}

      <Form form={form} layout="vertical" requiredMark={false} onFinish={onFinish} noValidate disabled={!token}>
        <Form.Item
          label={t('auth.reset.newPassword')}
          name="password"
          rules={[
            { required: true, message: t('auth.validation.passwordRequired') },
            { min: PASSWORD_MIN, message: t('auth.validation.passwordMin') },
          ]}
        >
          <Input.Password size="large" autoComplete="new-password" prefix={<LockOutlined />} placeholder={t('auth.reset.newPassword')} />
        </Form.Item>
        <Form.Item
          label={t('auth.reset.confirmPassword')}
          name="confirmPassword"
          dependencies={['password']}
          rules={[
            { required: true, message: t('auth.validation.confirmRequired') },
            ({ getFieldValue }) => ({
              validator: (_, value) =>
                !value || value === getFieldValue('password')
                  ? Promise.resolve()
                  : Promise.reject(new Error(t('auth.validation.passwordMismatch'))),
            }),
          ]}
        >
          <Input.Password size="large" autoComplete="new-password" prefix={<LockOutlined />} placeholder={t('auth.reset.confirmPassword')} />
        </Form.Item>
        <PasswordStrength value={password} />

        {reset.isError && !problem && (
          <Alert type="error" showIcon title={getErrorMessage(reset.error, t('auth.reset.failed'))} style={{ marginBottom: 16 }} />
        )}

        <AuthSubmitButton htmlType="submit" loading={reset.isPending}>
          {reset.isPending ? t('auth.reset.submitting') : t('auth.reset.submit')}
        </AuthSubmitButton>
      </Form>
    </AuthShell>
  );
}
