import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Alert, Button, Checkbox, Col, Flex, Form, Input, Row, Select, Steps, Typography } from 'antd';
import {
  BankOutlined,
  LockOutlined,
  MailOutlined,
  MedicineBoxOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import AuthShell from '../../components/layouts/AuthShell';
import AuthSubmitButton from '../../components/auth/AuthSubmitButton';
import RouterLink from '../../components/auth/RouterLink';
import PhoneField from '../../components/auth/PhoneField';
import PasswordStrength from '../../components/auth/PasswordStrength';
import SuccessIcon from '../../components/auth/SuccessIcon';
import { PASSWORD_PATTERN, applyServerFieldErrors, setRememberedEmail } from '../../components/auth/authUtils';
import { DEFAULT_PHONE_COUNTRY, phoneValidator, toInternationalPhone } from '../../components/auth/phone';
import { authApi } from '../../services/auth';
import { getErrorMessage } from '../../services/api';
import { fullName } from '../../utils/format';
import { useSpecialties } from '../../hooks/useSpecialties';
import { clinicKeys, clinicsApi } from '../../services/clinics';
import { subscriptionsApi } from '../../services/subscriptions';
import { cityLabel } from '../../components/public/cities';
import { useLanguage } from '../../hooks/useLanguage';

const FIELDS = ['firstName', 'lastName', 'email', 'password', 'phone', 'specialisation', 'clinicSlug'];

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
        <AuthSubmitButton onClick={() => navigate('/login', { state: { role: 'doctor', email: doctor.email } })}>
          {t('auth.doctorRegister.goToLogin')}
        </AuthSubmitButton>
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

  // The specialities admins have added (Admin → Specialities).
  const specialties = useSpecialties();
  const { language } = useLanguage();
  const clinicName = (c) => (language === 'ar' && c.nameAr) || c.name;

  // A clinic's join link (?clinic=<slug>) names the clinic the doctor applies to;
  // without one the doctor may pick a listed clinic.
  const [params] = useSearchParams();
  const joinSlug = (params.get('clinic') || '').trim().toLowerCase();
  const joinQuery = useQuery({
    queryKey: ['clinics', 'join', joinSlug],
    queryFn: () => subscriptionsApi.joinableClinic(joinSlug),
    enabled: !!joinSlug,
    retry: false,
  });
  const joinClinic = joinQuery.data?.clinic ?? null;
  // New clinics are listed too, before they have an approved doctor.
  const clinicsQuery = useQuery({ queryKey: clinicKeys.doctorSignup(), queryFn: clinicsApi.forDoctorSignup, enabled: !joinSlug });
  const clinicOptions = useMemo(
    () =>
      (clinicsQuery.data?.clinics ?? []).map((c) => ({
        value: c.slug,
        label: `${(language === 'ar' && c.nameAr) || c.name} · ${cityLabel(t, c.city)}`,
      })),
    [clinicsQuery.data, language, t]
  );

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

  const onFinish = ({ firstName, lastName, phone, email, password: pwd, specialisation, clinicSlug, remember }) => {
    const body = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      phone: toInternationalPhone(phone),
      email: email.trim(),
      password: pwd,
      specialisation,
    };
    const slug = joinClinic?.slug ?? clinicSlug;
    if (slug) body.clinicSlug = slug;
    register.mutate({ body, remember });
  };

  return (
    <AuthShell
      width={540}
      title={t('auth.doctorRegister.title')}
      subtitle={t('auth.doctorRegister.subtitle')}
      prompt={<>{t('auth.doctorRegister.haveAccount')} <RouterLink to="/login" state={{ role: 'doctor' }}>{t('auth.doctorRegister.login')}</RouterLink></>}
      more={<>{t('auth.doctorRegister.patientPrompt')} <RouterLink to="/register">{t('auth.doctorRegister.patientLink')}</RouterLink></>}
    >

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
            options={specialties.options}
            loading={specialties.isLoading}
            showSearch={{ optionFilterProp: 'label' }}
            notFoundContent={specialties.isError ? t('auth.doctorRegister.specialtiesFailed') : undefined}
            prefix={<MedicineBoxOutlined />}
          />
        </Form.Item>

        {joinSlug ? (
          joinClinic ? (
            <Alert
              type="info"
              showIcon
              icon={<BankOutlined />}
              style={{ marginBottom: 16 }}
              title={t('auth.doctorRegister.joining', { clinic: clinicName(joinClinic), city: cityLabel(t, joinClinic.city) })}
            />
          ) : joinQuery.isError ? (
            <Alert type="warning" showIcon style={{ marginBottom: 16 }} title={t('auth.doctorRegister.joinInvalid')} />
          ) : null
        ) : (
          <Form.Item
            label={t('auth.doctorRegister.clinic')}
            name="clinicSlug"
            extra={t('auth.doctorRegister.clinicHint')}
          >
            <Select
              size="large"
              allowClear
              placeholder={t('auth.doctorRegister.clinicPlaceholder')}
              options={clinicOptions}
              loading={clinicsQuery.isLoading}
              showSearch={{ optionFilterProp: 'label' }}
              prefix={<BankOutlined />}
            />
          </Form.Item>
        )}

        <Form.Item name="remember" valuePropName="checked" style={{ marginBottom: 16 }}>
          <Checkbox>{t('auth.fields.rememberMe')}</Checkbox>
        </Form.Item>

        {register.isError && (
          <Alert type="error" showIcon title={getErrorMessage(register.error, t('auth.doctorRegister.failed'))} className="login-card__error" />
        )}

        <AuthSubmitButton htmlType="submit" loading={register.isPending}>
          {t('auth.doctorRegister.submit')}
        </AuthSubmitButton>
      </Form>
    </AuthShell>
  );
}
