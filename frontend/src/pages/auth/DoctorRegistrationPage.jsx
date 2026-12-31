import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Alert, Button, Checkbox, Col, Flex, Form, Input, Row, Select, Steps, Typography } from 'antd';
import {
  LockOutlined,
  MailOutlined,
  MedicineBoxOutlined,
  SolutionOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import AuthShell from '../../components/layouts/AuthShell';
import RouterLink from '../../components/auth/RouterLink';
import PhoneField from '../../components/auth/PhoneField';
import PasswordStrength from '../../components/auth/PasswordStrength';
import SuccessIcon from '../../components/auth/SuccessIcon';
import { PASSWORD_PATTERN, applyServerFieldErrors, setRememberedEmail } from '../../components/auth/authUtils';
import { DEFAULT_PHONE_COUNTRY, phoneValidator, toInternationalPhone } from '../../components/auth/phone';
import { authApi } from '../../services/auth';
import { getErrorMessage } from '../../services/api';
import { fullName } from '../../utils/format';

const FIELDS = ['firstName', 'lastName', 'email', 'password', 'phone', 'specialisation'];

// Confirmation shown after a successful doctor registration (account status PENDING).
function ApplicationSubmitted({ doctor }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <AuthShell
      width={520}
      icon={<SuccessIcon />}
      title={t('auth.doctorRegister.successTitle')}
      subtitle={t('auth.doctorRegister.successSubtitle')}
    >
      <Alert
        type="info"
        showIcon
        title={t('auth.doctorRegister.successFor', { name: fullName(doctor), email: doctor.email })}
        style={{ marginBottom: 20 }}
      />
      <Typography.Title level={5} style={{ marginTop: 0 }}>{t('auth.doctorRegister.nextTitle')}</Typography.Title>
      <Steps
        orientation="vertical"
        size="small"
        current={1}
        items={[
          { title: t('auth.doctorRegister.stepSubmitted'), content: t('auth.doctorRegister.stepSubmittedText'), status: 'finish' },
          { title: t('auth.doctorRegister.stepReview'), content: t('auth.doctorRegister.stepReviewText'), status: 'process' },
          { title: t('auth.doctorRegister.stepStart'), content: t('auth.doctorRegister.stepStartText'), status: 'wait' },
        ]}
      />
      <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
        {t('auth.doctorRegister.pendingNote')}
      </Typography.Paragraph>
      <Flex vertical gap={10}>
        <Button
          type="primary"
          size="large"
          block
          onClick={() => navigate('/login', { state: { role: 'doctor', email: doctor.email } })}
        >
          {t('auth.doctorRegister.goToLogin')}
        </Button>
        <Button size="large" block onClick={() => navigate('/')}>
          {t('common.actions.goHome')}
        </Button>
      </Flex>
    </AuthShell>
  );
}

export default function DoctorRegistrationPage() {
  const { t } = useTranslation();
  const [form] = Form.useForm();
  const password = Form.useWatch('password', form);
  const [submitted, setSubmitted] = useState(null);

  const specialisations = [
    { value: 'Cardiology', label: t('auth.doctorRegister.specialties.cardiology') },
    { value: 'Dermatology', label: t('auth.doctorRegister.specialties.dermatology') },
    { value: 'Neurology', label: t('auth.doctorRegister.specialties.neurology') },
    { value: 'Pediatrics', label: t('auth.doctorRegister.specialties.pediatrics') },
    { value: 'General Practice', label: t('auth.doctorRegister.specialties.generalPractice') },
    { value: 'Orthopedics', label: t('auth.doctorRegister.specialties.orthopedics') },
    { value: 'Psychiatry', label: t('auth.doctorRegister.specialties.psychiatry') },
  ];

  const register = useMutation({
    mutationFn: ({ body }) => authApi.registerDoctor(body),
    onSuccess: (data, { body, remember }) => {
      if (remember) setRememberedEmail(body.email, true);
      setSubmitted(data?.doctor ?? body);
    },
    onError: (error) => {
      applyServerFieldErrors(form, error, FIELDS);
      if (error?.response?.status === 409) form.setFields([{ name: 'email', errors: [getErrorMessage(error)] }]);
    },
  });

  if (submitted) return <ApplicationSubmitted doctor={submitted} />;

  const onFinish = ({ firstName, lastName, phone, email, password: pwd, specialisation, remember }) => {
    const body = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      phone: toInternationalPhone(phone),
      email: email.trim(),
      password: pwd,
      specialisation,
    };
    register.mutate({ body, remember });
  };

  return (
    <AuthShell
      width={540}
      icon={<SolutionOutlined />}
      title={t('auth.doctorRegister.title')}
      subtitle={
        <>
          {t('auth.doctorRegister.haveAccount')} <RouterLink to="/login" state={{ role: 'doctor' }}>{t('auth.doctorRegister.login')}</RouterLink>
        </>
      }
      footer={
        <Typography.Text type="secondary">
          {t('auth.doctorRegister.patientPrompt')} <RouterLink to="/register">{t('auth.doctorRegister.patientLink')}</RouterLink>
        </Typography.Text>
      }
    >
      <Typography.Paragraph type="secondary" style={{ fontSize: 13, marginTop: -4 }}>
        {t('auth.doctorRegister.subtitle')}
      </Typography.Paragraph>

      <Form
        form={form}
        layout="vertical"
        requiredMark={false}
        noValidate
        initialValues={{ phone: { country: DEFAULT_PHONE_COUNTRY, number: '' }, remember: false }}
        onFinish={onFinish}
        onValuesChange={() => register.isError && register.reset()}
      >
        <Row gutter={12}>
          <Col xs={24} sm={12}>
            <Form.Item
              label={t('auth.fields.firstName')}
              name="firstName"
              rules={[{ required: true, whitespace: true, message: t('auth.validation.firstNameRequired') }]}
            >
              <Input size="large" autoComplete="given-name" prefix={<UserOutlined />} placeholder={t('auth.fields.firstNamePlaceholder')} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              label={t('auth.fields.lastName')}
              name="lastName"
              rules={[{ required: true, whitespace: true, message: t('auth.validation.lastNameRequired') }]}
            >
              <Input size="large" autoComplete="family-name" placeholder={t('auth.fields.lastNamePlaceholder')} />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item label={t('auth.fields.phone')} name="phone" rules={[phoneValidator(t)]}>
          <PhoneField placeholder={t('auth.fields.phonePlaceholder')} />
        </Form.Item>

        <Form.Item
          label={t('auth.fields.email')}
          name="email"
          rules={[
            { required: true, whitespace: true, message: t('auth.validation.emailRequired') },
            { type: 'email', message: t('auth.validation.emailInvalid') },
          ]}
        >
          <Input type="email" size="large" autoComplete="email" prefix={<MailOutlined />} placeholder={t('auth.fields.emailPlaceholder')} dir="ltr" />
        </Form.Item>

        <Form.Item
          label={t('auth.fields.password')}
          name="password"
          extra={t('auth.passwordHint')}
          rules={[
            { required: true, message: t('auth.validation.passwordRequired') },
            { pattern: PASSWORD_PATTERN, message: t('auth.validation.passwordRule') },
          ]}
        >
          <Input.Password size="large" autoComplete="new-password" prefix={<LockOutlined />} placeholder={t('auth.fields.createPasswordPlaceholder')} />
        </Form.Item>
        <PasswordStrength value={password} />

        <Form.Item
          label={t('auth.fields.specialisation')}
          name="specialisation"
          rules={[{ required: true, message: t('auth.validation.specialisationRequired') }]}
        >
          <Select
            size="large"
            placeholder={t('auth.fields.specialisationPlaceholder')}
            options={specialisations}
            prefix={<MedicineBoxOutlined />}
          />
        </Form.Item>

        <Form.Item name="remember" valuePropName="checked" style={{ marginBottom: 16 }}>
          <Checkbox>{t('auth.fields.rememberMe')}</Checkbox>
        </Form.Item>

        {register.isError && (
          <Alert type="error" showIcon title={getErrorMessage(register.error, t('auth.doctorRegister.failed'))} style={{ marginBottom: 16 }} />
        )}

        <Button type="primary" htmlType="submit" size="large" block loading={register.isPending}>
          {t('auth.doctorRegister.submit')}
        </Button>
      </Form>
    </AuthShell>
  );
}
