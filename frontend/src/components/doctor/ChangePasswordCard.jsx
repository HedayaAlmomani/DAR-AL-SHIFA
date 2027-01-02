import { useState } from 'react';
import { Alert, App, Button, Card, Flex, Form, Input, Modal, Typography } from 'antd';
import { KeyOutlined, LockOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { doctorPortalApi } from '../../services/doctorPortal';
import { getErrorMessage } from '../../services/api';
import { useAuth } from '../../contexts/authContext';

// PUT /doctor/password. The backend invalidates every existing token on success, so the doctor
// is signed out and sent to the login page.
function ChangePasswordModal({ open, onClose }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [form] = Form.useForm();

  const change = useMutation({
    mutationFn: ({ currentPassword, newPassword }) => doctorPortalApi.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      message.success(t('doctor.password.success'));
      logout();
      navigate('/login', { replace: true });
    },
  });

  return (
    <Modal
      open={open}
      title={
        <Flex align="center" gap={8}>
          <KeyOutlined /> {t('doctor.password.title')}
        </Flex>
      }
      okText={t('doctor.password.submit')}
      cancelText={t('common.actions.cancel')}
      onOk={() => form.submit()}
      onCancel={onClose}
      confirmLoading={change.isPending}
      destroyOnHidden
    >
      <Form
        form={form}
        name="doctor-password"
        layout="vertical"
        requiredMark={false}
        style={{ marginTop: 16 }}
        onFinish={(values) => change.mutate(values)}
      >
        <Form.Item
          name="currentPassword"
          label={t('doctor.password.current')}
          rules={[{ required: true, message: t('doctor.password.currentRequired') }]}
        >
          <Input.Password autoComplete="current-password" prefix={<LockOutlined />} />
        </Form.Item>
        <Form.Item
          name="newPassword"
          label={t('doctor.password.new')}
          rules={[
            { required: true, message: t('doctor.password.newRequired') },
            { min: 8, message: t('doctor.password.minLength') },
          ]}
        >
          <Input.Password autoComplete="new-password" prefix={<LockOutlined />} />
        </Form.Item>
        <Form.Item
          name="confirmPassword"
          label={t('doctor.password.confirm')}
          dependencies={['newPassword']}
          rules={[
            { required: true, message: t('doctor.password.confirmRequired') },
            ({ getFieldValue }) => ({
              validator: (_, value) =>
                !value || value === getFieldValue('newPassword')
                  ? Promise.resolve()
                  : Promise.reject(new Error(t('doctor.password.mismatch'))),
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" prefix={<LockOutlined />} />
        </Form.Item>
        {/* Submit on Enter from any field. */}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </Form>

      {change.isError && (
        <Alert type="error" showIcon style={{ marginBottom: 12 }} title={getErrorMessage(change.error, t('doctor.password.failed'))} />
      )}
      <Alert type="info" showIcon title={t('doctor.password.hint')} />
    </Modal>
  );
}

// Password card of the doctor profile, built like the patient profile's: a short note and a
// button that opens the change-password dialog.
export default function ChangePasswordCard() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <Card
      className="surface-card"
      title={<span className="doctor-profile__card-title"><SafetyCertificateOutlined /> {t('doctor.password.cardTitle')}</span>}
    >
      <Typography.Paragraph type="secondary" className="doctor-profile__card-text">{t('doctor.password.cardText')}</Typography.Paragraph>
      <Button color="primary" variant="outlined" block icon={<KeyOutlined />} onClick={() => setOpen(true)} className="doctor-profile__card-action">
        {t('doctor.password.button')}
      </Button>
      <ChangePasswordModal open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}
