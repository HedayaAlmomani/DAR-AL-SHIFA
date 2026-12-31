import { useLocation, useNavigate } from 'react-router-dom';
import { Alert, Flex, Typography, theme } from 'antd';
import { ClockCircleOutlined, InboxOutlined, MailOutlined } from '@ant-design/icons';
import { Trans, useTranslation } from 'react-i18next';
import AuthShell from '../../components/layouts/AuthShell';
import AuthSubmitButton from '../../components/auth/AuthSubmitButton';
import RouterLink from '../../components/auth/RouterLink';

export default function ResetLinkSentPage() {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const navigate = useNavigate();
  const email = useLocation().state?.email;

  const tips = [
    { key: 'expiry', icon: <ClockCircleOutlined />, text: t('auth.sent.expiry') },
    { key: 'spam', icon: <InboxOutlined />, text: t('auth.sent.spam') },
  ];

  return (
    <AuthShell
      icon={<MailOutlined />}
      title={t('auth.sent.title')}
      subtitle={
        email ? (
          <Trans i18nKey="auth.sent.subtitleTo" values={{ email }} components={{ b: <strong className="text-ltr" /> }} />
        ) : (
          t('auth.sent.subtitle')
        )
      }
    >
      <Alert
        type="success"
        showIcon
        title={t('auth.sent.successTitle')}
        description={t('auth.sent.successText')}
        style={{ marginBottom: 20 }}
      />

      <Flex vertical gap={10} style={{ marginBottom: 24 }}>
        {tips.map((tip) => (
          <Flex key={tip.key} gap={10} align="start">
            <span style={{ color: token.colorPrimary, marginTop: 2 }}>{tip.icon}</span>
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>{tip.text}</Typography.Text>
          </Flex>
        ))}
      </Flex>

      <AuthSubmitButton onClick={() => navigate('/login')}>
        {t('auth.sent.backToLogin')}
      </AuthSubmitButton>
      <Typography.Paragraph type="secondary" style={{ textAlign: 'center', margin: '16px 0 0' }}>
        {t('auth.sent.resendPrompt')} <RouterLink to="/forgot-password">{t('auth.sent.resend')}</RouterLink>
      </Typography.Paragraph>
    </AuthShell>
  );
}
