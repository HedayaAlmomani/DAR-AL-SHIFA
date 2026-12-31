import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Alert, App, Button, Card, Flex, Form, Input, Modal, Typography, theme } from 'antd';
import { KeyOutlined, LockOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/authContext';
import { accountApi } from '../../services/account';
import { getErrorMessage } from '../../services/api';
import { PASSWORD_MIN } from '../auth/authUtils';
import PasswordStrength from '../auth/PasswordStrength';

// PUT /patient/password. The backend invalidates every session afterwards, so the
// patient is signed out and sent to the login page.
function ChangePasswordModal({ open, onClose }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { logout, user } = useAuth();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const newPassword = Form.useWatch('newPassword', form);

  const change = useMutation({
    mutationFn: (body) => accountApi.changePatientPassword(body),
    onSuccess: () => {
      message.success(t('account.security.success'));
      navigate('/login', { replace: true, state: { notice: 'passwordChanged', email: user?.email } });
      logout();
    },
    onError: (error) => {
      // Wrong current password comes back as 400 "Current password is incorrect".
      if (/current password/i.test(error?.response?.data?.message || '')) {
        form.setFields([{ name: 'currentPassword', errors: [getErrorMessage(error)] }]);
      }
    },
  });

  return (
    <Modal
      open={open}
      title={
        <Flex align="center" gap={8}>
          <KeyOutlined /> {t('account.security.modalTitle')}
        </Flex>
      }
      okText={t('account.security.button')}
      cancelText={t('common.actions.cancel')}
      onOk={() => form.submit()}
      onCancel={onClose}
      confirmLoading={change.isPending}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        requiredMark={false}
        noValidate
        style={{ marginTop: 16 }}
        onFinish={({ currentPassword, newPassword: next }) => change.mutate({ currentPassword, newPassword: next })}
        onValuesChange={() => change.isError && change.reset()}
      >
        <Form.Item
          label={t('account.security.current')}
          name="currentPassword"
          rules={[{ required: true, message: t('account.security.currentRequired') }]}
        >
          <Input.Password autoComplete="current-password" prefix={<LockOutlined />} />
        </Form.Item>
        <Form.Item
          label={t('account.security.new')}
          name="newPassword"
          rules={[
            { required: true, message: t('account.security.newRequired') },
            { min: PASSWORD_MIN, message: t('account.security.min') },
          ]}
        >
          <Input.Password autoComplete="new-password" prefix={<LockOutlined />} />
        </Form.Item>
        <PasswordStrength value={newPassword} />
        <Form.Item
          label={t('account.security.confirm')}
          name="confirmPassword"
          dependencies={['newPassword']}
          rules={[
            { required: true, message: t('account.security.confirmRequired') },
            ({ getFieldValue }) => ({
              validator: (_, value) =>
                !value || value === getFieldValue('newPassword')
                  ? Promise.resolve()
                  : Promise.reject(new Error(t('account.security.mismatch'))),
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" prefix={<LockOutlined />} />
        </Form.Item>
        {/* Submit on Enter from any field. */}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </Form>

      {change.isError && (
        <Alert type="error" showIcon title={getErrorMessage(change.error, t('account.security.failed'))} style={{ marginBottom: 12 }} />
      )}
      <Alert type="info" showIcon title={t('account.security.signOutNote')} />
    </Modal>
  );
}

export default function ChangePasswordCard() {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const [open, setOpen] = useState(false);

  return (
    <Card className="surface-card" style={{ height: '100%' }}>
      <Flex gap={16} align="start" wrap>
        <span
          style={{
            width: 46,
            height: 46,
            flexShrink: 0,
            borderRadius: 12,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 22,
            color: token.colorPrimary,
            background: token.colorPrimaryBg,
          }}
        >
          <SafetyCertificateOutlined />
        </span>
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          <Typography.Title level={5} style={{ marginTop: 0 }}>{t('account.security.title')}</Typography.Title>
          <Typography.Paragraph type="secondary">{t('account.security.text')}</Typography.Paragraph>
          <Button icon={<KeyOutlined />} onClick={() => setOpen(true)}>
            {t('account.security.button')}
          </Button>
        </div>
      </Flex>
      <ChangePasswordModal open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}
