import { Alert, App, Button, Card, Form, Input, Typography } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { doctorPortalApi } from '../../services/doctorPortal';
import { getErrorMessage } from '../../services/api';
import { useAuth } from '../../contexts/authContext';

// PUT /doctor/password. The backend invalidates every existing token on success, so the doctor
// is signed out and sent to the login page.
export default function ChangePasswordCard() {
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
    <Card className="surface-card" title={<span><LockOutlined /> {t('doctor.password.title')}</span>}>
      <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>{t('doctor.password.hint')}</Typography.Paragraph>
      <Form form={form} name="doctor-password" layout="vertical" requiredMark={false} onFinish={(values) => change.mutate(values)}>
        <Form.Item
          name="currentPassword"
          label={t('doctor.password.current')}
          rules={[{ required: true, message: t('doctor.password.currentRequired') }]}
        >
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Form.Item
          name="newPassword"
          label={t('doctor.password.new')}
          rules={[
            { required: true, message: t('doctor.password.newRequired') },
            { min: 8, message: t('doctor.password.minLength') },
          ]}
        >
          <Input.Password autoComplete="new-password" />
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
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        {change.isError && (
          <Alert type="error" showIcon style={{ marginBottom: 16 }} title={getErrorMessage(change.error, t('doctor.password.failed'))} />
        )}
        <Button color="primary" variant="outlined" htmlType="submit" loading={change.isPending} block>
          {t('doctor.password.submit')}
        </Button>
      </Form>
    </Card>
  );
}
