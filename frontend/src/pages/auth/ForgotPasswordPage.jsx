import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Alert, Form, Input, Typography } from 'antd';
import { MailOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import AuthShell from '../../components/layouts/AuthShell';
import AuthSubmitButton from '../../components/auth/AuthSubmitButton';
import RouterLink from '../../components/auth/RouterLink';
import { authApi } from '../../services/auth';
import { getErrorMessage } from '../../services/api';

export default function ForgotPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const request = useMutation({
    mutationFn: (email) => authApi.forgotPassword(email),
    onSuccess: (_data, email) => navigate('/forgot-password/sent', { state: { email } }),
  });

  const onFinish = ({ email }) => request.mutate(email.trim());

  return (
    <AuthShell
      title={t('auth.forgot.title')}
      subtitle={t('auth.forgot.subtitle')}
      footer={<RouterLink to="/login">{t('auth.forgot.backToLogin')}</RouterLink>}
    >
      <Form className="login-form" layout="vertical" requiredMark={false} onFinish={onFinish} noValidate onValuesChange={() => request.isError && request.reset()}>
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
            placeholder={t('auth.forgot.emailPlaceholder')}
            dir="ltr"
          />
        </Form.Item>

        {request.isError && (
          <Alert type="error" showIcon title={getErrorMessage(request.error, t('auth.forgot.failed'))} className="login-card__error" />
        )}

        <AuthSubmitButton htmlType="submit" loading={request.isPending}>
          {request.isPending ? t('auth.forgot.sending') : t('auth.forgot.submit')}
        </AuthSubmitButton>
      </Form>
      <Typography.Paragraph type="secondary" style={{ fontSize: 13, margin: '16px 0 0', textAlign: 'center' }}>
        {t('auth.sent.expiry')}
      </Typography.Paragraph>
    </AuthShell>
  );
}
