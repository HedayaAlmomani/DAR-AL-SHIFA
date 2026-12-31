import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Col, DatePicker, Flex, Form, Input, Row, Typography } from 'antd';
import { LockOutlined, PhoneOutlined, UserOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import DoctorAvatar from '../common/DoctorAvatar';
import { useAuth } from '../../contexts/authContext';
import { accountApi, accountKeys } from '../../services/account';
import { getErrorMessage } from '../../services/api';
import { fullName } from '../../utils/format';
import { applyServerFieldErrors } from '../auth/authUtils';
import { PHONE_PATTERN, dobToDay, toProfilePayload } from './profileUtils';

const FIELDS = ['firstName', 'lastName', 'phone', 'address', 'dateOfBirth'];

// "Edit Personal Information": PUT /patient/profile, then refresh the cached profile and the header name.
export default function ProfileEditForm({ patient, onDone }) {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const { updateUser } = useAuth();
  const queryClient = useQueryClient();
  const [form] = Form.useForm();

  const save = useMutation({
    mutationFn: (body) => accountApi.updatePatientProfile(body),
    onSuccess: (data, body) => {
      const sent = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined));
      const updated = { ...sent, ...(data?.patient ?? {}) };
      queryClient.setQueryData(accountKeys.patientProfile(), (prev) => ({ ...prev, ...updated }));
      const changed = Object.fromEntries(
        ['firstName', 'lastName', 'phone'].filter((k) => updated[k] !== undefined).map((k) => [k, updated[k]])
      );
      updateUser(changed);
      message.success(t('account.profile.saved'));
      onDone();
    },
    onError: (error) => applyServerFieldErrors(form, error, FIELDS),
  });

  const phoneRule = {
    validator(_, value) {
      const text = (value || '').trim();
      if (text && (!PHONE_PATTERN.test(text) || text.replace(/\D/g, '').length < 6)) {
        return Promise.reject(new Error(t('account.profile.phoneInvalid')));
      }
      return Promise.resolve();
    },
  };

  return (
    <Card className="surface-card" title={t('account.profile.editTitle')} style={{ height: '100%' }}>
      <Flex align="center" gap={14} style={{ marginBottom: 20 }}>
        <DoctorAvatar person={patient} size={56} />
        <div style={{ minWidth: 0 }}>
          <Typography.Text strong style={{ display: 'block' }}>{fullName(patient)}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            <LockOutlined style={{ marginInlineEnd: 6 }} />
            <span className="text-ltr">{patient.email}</span>
          </Typography.Text>
        </div>
      </Flex>
      <Typography.Paragraph type="secondary">{t('account.profile.editSubtitle')}</Typography.Paragraph>

      <Form
        form={form}
        layout="vertical"
        requiredMark="optional"
        noValidate
        disabled={save.isPending}
        onFinish={(values) => save.mutate(toProfilePayload(values))}
        onValuesChange={() => save.isError && save.reset()}
        initialValues={{
          firstName: patient.firstName ?? '',
          lastName: patient.lastName ?? '',
          phone: patient.phone ?? '',
          address: patient.address ?? '',
          dateOfBirth: dobToDay(patient.dateOfBirth),
        }}
      >
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item
              label={t('account.profile.firstName')}
              name="firstName"
              rules={[{ required: true, whitespace: true, message: t('account.profile.firstNameRequired') }]}
            >
              <Input prefix={<UserOutlined />} autoComplete="given-name" placeholder={t('account.profile.firstName')} />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              label={t('account.profile.lastName')}
              name="lastName"
              rules={[{ required: true, whitespace: true, message: t('account.profile.lastNameRequired') }]}
            >
              <Input autoComplete="family-name" placeholder={t('account.profile.lastName')} />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              label={t('account.profile.phone')}
              name="phone"
              rules={[{ required: true, whitespace: true, message: t('account.profile.phoneRequired') }, phoneRule]}
            >
              <Input
                type="tel"
                prefix={<PhoneOutlined />}
                autoComplete="tel"
                dir="ltr"
                placeholder={t('account.profile.placeholders.phone')}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label={t('account.profile.dateOfBirth')} name="dateOfBirth">
              <DatePicker
                style={{ width: '100%' }}
                format={['DD MMM YYYY', 'YYYY-MM-DD', 'DD/MM/YYYY']}
                placeholder={t('account.profile.placeholders.dateOfBirth')}
                disabledDate={(d) => d.isAfter(dayjs(), 'day')}
                defaultPickerValue={dayjs().subtract(30, 'year')}
              />
            </Form.Item>
          </Col>
          <Col xs={24}>
            <Form.Item label={t('account.profile.address')} name="address">
              <Input.TextArea
                autoSize={{ minRows: 2, maxRows: 4 }}
                maxLength={255}
                autoComplete="street-address"
                placeholder={t('account.profile.placeholders.address')}
              />
            </Form.Item>
          </Col>
          <Col xs={24}>
            <Form.Item label={t('account.profile.email')} extra={t('account.profile.emailLocked')}>
              <Input value={patient.email} disabled prefix={<LockOutlined />} dir="ltr" aria-label={t('account.profile.email')} />
            </Form.Item>
          </Col>
        </Row>

        {save.isError && (
          <Alert type="error" showIcon title={getErrorMessage(save.error, t('account.profile.saveFailed'))} style={{ marginBottom: 16 }} />
        )}

        <Flex justify="end" gap={10} wrap>
          <Button onClick={onDone}>{t('common.actions.cancel')}</Button>
          <Button type="primary" htmlType="submit" loading={save.isPending}>
            {t('common.actions.saveChanges')}
          </Button>
        </Flex>
      </Form>
    </Card>
  );
}
