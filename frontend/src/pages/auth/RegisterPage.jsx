import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Alert, App, Checkbox, Col, Form, Input, Row } from 'antd';
import { LockOutlined, MailOutlined, UserOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import AuthShell from '../../components/layouts/AuthShell';
import AuthSubmitButton from '../../components/auth/AuthSubmitButton';
import RouterLink from '../../components/auth/RouterLink';
import PhoneField from '../../components/auth/PhoneField';
import PasswordStrength from '../../components/auth/PasswordStrength';
import { PASSWORD_PATTERN, applyServerFieldErrors, setRememberedEmail } from '../../components/auth/authUtils';
import { DEFAULT_PHONE_COUNTRY, phoneValidator, toInternationalPhone } from '../../components/auth/phone';
import { authApi } from '../../services/auth';
import { getErrorMessage } from '../../services/api';

const FIELDS = ['firstName', 'lastName', 'email', 'password', 'phone'];

export default function RegisterPage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const password = Form.useWatch('password', form);

  const register = useMutation({
    mutationFn: ({ body }) => authApi.registerPatient(body),
    // The backend returns no token on sign-up: send the new patient to the login page.
    onSuccess: (_data, { body, remember }) => {
      if (remember) setRememberedEmail(body.email, true);
      message.success(t('auth.register.success'));
      navigate('/login', { replace: true, state: { notice: 'registered', email: body.email, role: 'patient' } });
    },
    onError: (error) => {
      applyServerFieldErrors(form, error, FIELDS);
      if (error?.response?.status === 409) form.setFields([{ name: 'email', errors: [getErrorMessage(error)] }]);
    },
  });

  const onFinish = ({ firstName, lastName, email, password: pwd, phone, remember }) => {
    const body = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      password: pwd,
      phone: toInternationalPhone(phone),
    };
    register.mutate({ body, remember });
  };

  return (
    <AuthShell
      width={520}
      title={t('auth.register.title')}
      subtitle={t('auth.register.subtitle')}
      prompt={<>{t('auth.register.haveAccount')} <RouterLink to="/login">{t('auth.register.login')}</RouterLink></>}
      more={
        <>
          <RouterLink to="/doctor/register">{t('auth.register.asDoctor')}</RouterLink>
          <span className="login-sep" aria-hidden="true">·</span>
          <RouterLink to="/register/clinic">{t('auth.register.asClinic')}</RouterLink>
        </>
      }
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

        <Form.Item name="remember" valuePropName="checked" style={{ marginBottom: 16 }}>
          <Checkbox>{t('auth.fields.rememberMe')}</Checkbox>
        </Form.Item>

        {register.isError && (
          <Alert type="error" showIcon title={getErrorMessage(register.error, t('auth.register.failed'))} className="login-card__error" />
        )}

        <AuthSubmitButton htmlType="submit" loading={register.isPending}>
          {t('auth.register.submit')}
        </AuthSubmitButton>
      </Form>
    </AuthShell>
  );
}
