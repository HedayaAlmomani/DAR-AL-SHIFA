import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Alert, Button, Col, Flex, Form, Input, Row, Segmented, Select, Skeleton, Steps, Typography } from 'antd';
import { BankOutlined, EnvironmentOutlined, LockOutlined, MailOutlined, UserOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import AuthShell from '../../components/layouts/AuthShell';
import AuthSubmitButton from '../../components/auth/AuthSubmitButton';
import RouterLink from '../../components/auth/RouterLink';
import PhoneField from '../../components/auth/PhoneField';
import PasswordStrength from '../../components/auth/PasswordStrength';
import ErrorState from '../../components/common/ErrorState';
import PlanCard from '../../components/subscription/PlanCard';
import { PASSWORD_PATTERN, applyServerFieldErrors } from '../../components/auth/authUtils';
import { phoneValidator, toInternationalPhone } from '../../components/auth/phone';
import { JORDAN_CITIES, cityLabel } from '../../components/public/cities';
import { useAuth } from '../../contexts/authContext';
import { subscriptionKeys, subscriptionsApi } from '../../services/subscriptions';
import { getErrorMessage } from '../../services/api';
import '../../components/subscription/subscription.css';

// Form fields per step, so "Next" validates only what is on screen and a
// server error sends the user back to the step that holds the field.
const STEP_FIELDS = [
  ['planCode'],
  ['clinicName', 'clinicNameAr', 'city', 'address', 'clinicPhone', 'clinicEmail'],
  ['firstName', 'lastName', 'email', 'password'],
];
const ALL_FIELDS = STEP_FIELDS.flat();

// The plan cards as one form control (value = plan code).
function PlanPicker({ id, value, onChange, plans, cycle, label }) {
  return (
    <div id={id} className="plan-grid" role="radiogroup" aria-label={label}>
      {plans.map((plan) => (
        <PlanCard key={plan.id} plan={plan} cycle={cycle} selected={value === plan.code} onSelect={(p) => onChange?.(p.code)} />
      ))}
    </div>
  );
}

export default function ClinicRegistrationPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { login } = useAuth();
  const [params] = useSearchParams();
  const [form] = Form.useForm();
  const [step, setStep] = useState(0);
  const [cycle, setCycle] = useState(params.get('cycle') === 'YEARLY' ? 'YEARLY' : 'MONTHLY');
  const password = Form.useWatch('password', form);

  const plansQuery = useQuery({ queryKey: subscriptionKeys.plans(), queryFn: subscriptionsApi.plans });
  const plans = useMemo(() => plansQuery.data?.plans ?? [], [plansQuery.data]);
  const trialDays = plansQuery.data?.trialDays ?? 14;
  const wanted = params.get('plan');
  const initialPlan = plans.some((p) => p.code === wanted) ? wanted : undefined;

  const cityOptions = useMemo(
    () => JORDAN_CITIES.map((c) => ({ value: c.value, label: cityLabel(t, c.value) })),
    [t]
  );

  const register = useMutation({
    mutationFn: (body) => subscriptionsApi.registerClinic(body),
    onSuccess: (data) => {
      login({ token: data.token, role: 'admin', user: data.admin });
      navigate('/admin/subscription', { replace: true, state: { welcome: true } });
    },
    onError: (error) => {
      applyServerFieldErrors(form, error, ALL_FIELDS);
      const field = error?.response?.data?.errors?.[0]?.field;
      const back = STEP_FIELDS.findIndex((names) => names.includes(field));
      if (back >= 0 && back < step) setStep(back);
    },
  });

  const next = async () => {
    try {
      await form.validateFields(STEP_FIELDS[step]);
      setStep((s) => s + 1);
    } catch {
      /* the form shows what is missing */
    }
  };

  const submit = async () => {
    try {
      await form.validateFields(STEP_FIELDS[2]);
    } catch {
      return;
    }
    const v = form.getFieldsValue(true);
    register.mutate({
      planCode: v.planCode,
      billingCycle: cycle,
      clinicName: v.clinicName.trim(),
      clinicNameAr: v.clinicNameAr?.trim() || undefined,
      city: v.city,
      address: v.address?.trim() || undefined,
      clinicPhone: toInternationalPhone(v.clinicPhone),
      clinicEmail: v.clinicEmail?.trim() || undefined,
      firstName: v.firstName.trim(),
      lastName: v.lastName.trim(),
      email: v.email.trim(),
      password: v.password,
    });
  };

  const stepItems = [
    { title: t('auth.clinicRegister.steps.plan') },
    { title: t('auth.clinicRegister.steps.clinic') },
    { title: t('auth.clinicRegister.steps.account') },
  ];

  return (
    <AuthShell
      width={step === 0 ? 860 : 560}
      wide
      audience="clinic"
      title={t('auth.clinicRegister.title')}
      subtitle={t('auth.clinicRegister.subtitle', { count: trialDays })}
      prompt={<>{t('auth.clinicRegister.haveAccount')} <RouterLink to="/admin/login">{t('auth.clinicRegister.login')}</RouterLink></>}
      more={<>{t('auth.clinicRegister.doctorPrompt')} <RouterLink to="/doctor/register">{t('auth.clinicRegister.doctorLink')}</RouterLink></>}
    >
      <Steps current={step} size="small" items={stepItems} style={{ marginBottom: 24 }} responsive={false} />

      <Form
        form={form}
        layout="vertical"
        requiredMark="optional"
        noValidate
        initialValues={{ clinicPhone: { country: 'JO', number: '' } }}
        onValuesChange={() => register.isError && register.reset()}
      >
        {step === 0 && (
          <>
            <Flex justify="space-between" align="center" wrap gap={8} style={{ marginBottom: 12 }}>
              <Typography.Text type="secondary">{t('auth.clinicRegister.planHint', { count: trialDays })}</Typography.Text>
              <Segmented
                value={cycle}
                onChange={setCycle}
                options={[
                  { value: 'MONTHLY', label: t('admin.subscription.monthly') },
                  { value: 'YEARLY', label: t('admin.subscription.yearly') },
                ]}
                aria-label={t('admin.subscription.billingCycle')}
              />
            </Flex>
            {plansQuery.isLoading ? (
              <Skeleton active />
            ) : plansQuery.isError ? (
              <ErrorState error={plansQuery.error} onRetry={() => plansQuery.refetch()} title={t('auth.clinicRegister.plansFailed')} />
            ) : (
              <Form.Item
                name="planCode"
                initialValue={initialPlan}
                rules={[{ required: true, message: t('auth.clinicRegister.validation.plan') }]}
                label={t('auth.clinicRegister.choosePlan')}
                required={false}
              >
                <PlanPicker plans={plans} cycle={cycle} label={t('auth.clinicRegister.choosePlan')} />
              </Form.Item>
            )}
            <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
              {t('auth.clinicRegister.trialNote', { count: trialDays })}
            </Typography.Paragraph>
          </>
        )}

        {step === 1 && (
          <>
            <Form.Item
              label={t('auth.clinicRegister.fields.clinicName')}
              name="clinicName"
              rules={[
                { required: true, whitespace: true, message: t('auth.clinicRegister.validation.clinicName') },
                { min: 2, max: 100, message: t('auth.clinicRegister.validation.clinicNameLength') },
              ]}
            >
              <Input size="large" prefix={<BankOutlined />} placeholder={t('auth.clinicRegister.fields.clinicNamePlaceholder')} maxLength={100} />
            </Form.Item>
            <Form.Item label={t('auth.clinicRegister.fields.clinicNameAr')} name="clinicNameAr" rules={[{ max: 100 }]}>
              <Input size="large" dir="rtl" lang="ar" placeholder={t('auth.clinicRegister.fields.clinicNameArPlaceholder')} maxLength={100} />
            </Form.Item>
            <Row gutter={12}>
              <Col xs={24} sm={12}>
                <Form.Item
                  label={t('auth.clinicRegister.fields.city')}
                  name="city"
                  rules={[{ required: true, message: t('auth.clinicRegister.validation.city') }]}
                >
                  <Select
                    size="large"
                    showSearch={{ optionFilterProp: 'label' }}
                    options={cityOptions}
                    placeholder={t('auth.clinicRegister.fields.cityPlaceholder')}
                    prefix={<EnvironmentOutlined />}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item label={t('auth.clinicRegister.fields.address')} name="address" rules={[{ max: 200 }]}>
                  <Input size="large" placeholder={t('auth.clinicRegister.fields.addressPlaceholder')} maxLength={200} />
                </Form.Item>
              </Col>
            </Row>
            <Form.Item label={t('auth.clinicRegister.fields.clinicPhone')} name="clinicPhone" required rules={[phoneValidator(t)]}>
              <PhoneField placeholder={t('auth.fields.phonePlaceholder')} />
            </Form.Item>
            <Form.Item
              label={t('auth.clinicRegister.fields.clinicEmail')}
              name="clinicEmail"
              rules={[{ type: 'email', message: t('auth.validation.emailInvalid') }]}
            >
              <Input type="email" size="large" dir="ltr" prefix={<MailOutlined />} placeholder={t('auth.clinicRegister.fields.clinicEmailPlaceholder')} />
            </Form.Item>
          </>
        )}

        {step === 2 && (
          <>
            <Typography.Paragraph type="secondary" style={{ marginTop: -8 }}>{t('auth.clinicRegister.accountHint')}</Typography.Paragraph>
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
            <Form.Item
              label={t('auth.clinicRegister.fields.email')}
              name="email"
              rules={[
                { required: true, whitespace: true, message: t('auth.validation.emailRequired') },
                { type: 'email', message: t('auth.validation.emailInvalid') },
              ]}
            >
              <Input type="email" size="large" autoComplete="email" dir="ltr" prefix={<MailOutlined />} placeholder={t('auth.fields.emailPlaceholder')} />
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
          </>
        )}

        {register.isError && (
          <Alert type="error" showIcon title={getErrorMessage(register.error, t('auth.clinicRegister.failed'))} className="login-card__error" />
        )}

        <Flex gap={10} justify="space-between">
          {step > 0 ? (
            <Button size="large" onClick={() => setStep((s) => s - 1)} disabled={register.isPending}>
              {t('auth.clinicRegister.back')}
            </Button>
          ) : (
            <span />
          )}
          {step < 2 ? (
            <AuthSubmitButton block={false} onClick={next} disabled={step === 0 && !plans.length}>
              {t('auth.clinicRegister.next')}
            </AuthSubmitButton>
          ) : (
            <AuthSubmitButton block={false} onClick={submit} loading={register.isPending}>
              {t('auth.clinicRegister.submit', { count: trialDays })}
            </AuthSubmitButton>
          )}
        </Flex>
      </Form>
    </AuthShell>
  );
}
