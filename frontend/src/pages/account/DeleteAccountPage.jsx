import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Alert, App, Button, Card, Col, Divider, Flex, Row, Typography, theme } from 'antd';
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CalendarOutlined,
  CloseCircleOutlined,
  DeleteOutlined,
  ExclamationCircleFilled,
  LogoutOutlined,
  UserDeleteOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/common/PageHeader';
import { useAuth } from '../../contexts/authContext';
import { useLanguage } from '../../hooks/useLanguage';
import { accountApi } from '../../services/account';
import { getErrorMessage } from '../../services/api';

export default function DeleteAccountPage() {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const { modal, message } = App.useApp();
  const { isRTL } = useLanguage();
  const { logout } = useAuth();
  const navigate = useNavigate();

  // DELETE /patient/account anonymises the account and invalidates the session: sign out and leave.
  const remove = useMutation({
    mutationFn: () => accountApi.deletePatientAccount(),
    onSuccess: () => {
      message.success(t('account.delete.success'));
      navigate('/', { replace: true });
      logout();
    },
    onError: (error) => message.error(getErrorMessage(error, t('account.delete.failed'))),
  });

  const confirmDelete = () =>
    modal.confirm({
      title: t('account.delete.confirmTitle'),
      icon: <ExclamationCircleFilled style={{ color: token.colorError }} />,
      content: (
        <>
          <Typography.Paragraph>{t('account.delete.confirmText')}</Typography.Paragraph>
          <Alert type="error" showIcon title={t('account.delete.irreversible')} description={t('account.delete.allDeleted')} />
        </>
      ),
      okText: t('account.delete.confirmButton'),
      okButtonProps: { danger: true },
      cancelText: t('common.actions.cancel'),
      onOk: () => remove.mutateAsync().catch(() => {}),
    });

  const points = [
    { key: 'erase', icon: <CloseCircleOutlined />, text: t('account.delete.point1') },
    { key: 'logout', icon: <LogoutOutlined />, text: t('account.delete.point2') },
    { key: 'appointments', icon: <CalendarOutlined />, text: t('account.delete.point3') },
  ];

  return (
    <div>
      <PageHeader
        icon={<UserDeleteOutlined />}
        title={t('account.delete.title')}
        subtitle={t('account.delete.subtitle')}
        extra={
          <Button icon={isRTL ? <ArrowRightOutlined /> : <ArrowLeftOutlined />} onClick={() => navigate('/patient/profile')}>
            {t('account.delete.backToProfile')}
          </Button>
        }
      />

      <Row justify="center">
        <Col xs={24} lg={20} xl={16}>
          <Card className="surface-card" style={{ borderColor: token.colorErrorBorder }}>
            <Flex gap={28} align="center" wrap>
              <Flex
                align="center"
                justify="center"
                style={{
                  width: 132,
                  height: 132,
                  borderRadius: '50%',
                  flexShrink: 0,
                  margin: '0 auto',
                  fontSize: 58,
                  color: token.colorError,
                  background: token.colorErrorBg,
                }}
              >
                <UserDeleteOutlined />
              </Flex>
              <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                <Typography.Title level={4} style={{ marginTop: 0, color: token.colorError }}>
                  {t('account.delete.question')}
                </Typography.Title>
                <Flex vertical gap={10} style={{ marginBottom: 16 }}>
                  {points.map((p) => (
                    <Flex key={p.key} gap={10} align="start">
                      <span style={{ color: token.colorError, marginTop: 3 }}>{p.icon}</span>
                      <Typography.Text strong type="secondary">{p.text}</Typography.Text>
                    </Flex>
                  ))}
                </Flex>
                <Alert type="info" showIcon title={t('account.delete.retention')} />
              </div>
            </Flex>

            <Divider />

            <Flex vertical align="center" gap={12} style={{ textAlign: 'center' }}>
              <Button
                type="primary"
                danger
                size="large"
                icon={<DeleteOutlined />}
                loading={remove.isPending}
                onClick={confirmDelete}
                style={{ minWidth: 'min(300px, 100%)' }}
              >
                {t('account.delete.request')}
              </Button>
              <Typography.Text type="secondary">{t('account.delete.footer')}</Typography.Text>
            </Flex>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
