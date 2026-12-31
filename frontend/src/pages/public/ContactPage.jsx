import { App, Button, Card, Col, Flex, Form, Input, Row, Select, Typography } from 'antd';
import { EnvironmentOutlined, MailOutlined, PhoneOutlined, SendOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import PageHero from '../../components/public/PageHero';
import { CONTACT_EMAIL, CONTACT_PHONE, buildMailto, openMailClient } from '../../components/public/contact';
import '../../components/public/public.css';

const PHONE_PATTERN = /^\+?[\d\s()-]{7,20}$/;

const SERVICES = [
  { value: 'general', label: 'public.contact.form.services.general' },
  { value: 'appointments', label: 'public.contact.form.services.appointments' },
  { value: 'billing', label: 'public.contact.form.services.billing' },
  { value: 'doctors', label: 'public.contact.form.services.doctors' },
  { value: 'technical', label: 'public.contact.form.services.technical' },
];

export default function ContactPage() {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const [form] = Form.useForm();

  const items = [
    { key: 'address', icon: <EnvironmentOutlined />, label: t('public.contact.address'), value: <span className="pub-contact-item__value">{t('public.contact.addressValue')}</span> },
    { key: 'phone', icon: <PhoneOutlined />, label: t('public.contact.phone'), value: <a href={`tel:${CONTACT_PHONE.replace(/\s/g, '')}`} dir="ltr">{CONTACT_PHONE}</a> },
    { key: 'email', icon: <MailOutlined />, label: t('public.contact.email'), value: <a href={`mailto:${CONTACT_EMAIL}`} dir="ltr">{CONTACT_EMAIL}</a> },
  ];

  const onFinish = (values) => {
    const service = SERVICES.find((s) => s.value === values.service);
    const body = [
      `${t('public.contact.form.name')}: ${values.name}`,
      `${t('public.contact.form.email')}: ${values.email}`,
      values.phone ? `${t('public.contact.form.phone')}: ${values.phone}` : null,
      service ? `${t('public.contact.form.service')}: ${t(service.label)}` : null,
      '',
      values.message,
    ].filter((line) => line !== null).join('\n');
    openMailClient(buildMailto(CONTACT_EMAIL, t('public.contact.form.mailSubject', { name: values.name }), body));
    message.success(t('public.contact.form.sent'));
    form.resetFields();
  };

  return (
    <div className="pub-page">
      <PageHero title={t('public.contact.title')} subtitle={t('public.contact.subtitle')} crumbs={[{ title: t('public.contact.title') }]} />

      <section className="pub-section">
        <div className="site-container">
          <Row gutter={[40, 32]}>
            <Col xs={24} lg={9}>
              <span className="section-eyebrow">{t('public.contact.eyebrow')}</span>
              <Typography.Title level={2} className="pub-heading__title">{t('public.contact.heading')}</Typography.Title>
              <Typography.Paragraph className="pub-muted" style={{ fontSize: 15, marginBottom: 24 }}>
                {t('public.contact.intro')}
              </Typography.Paragraph>
              <Flex vertical gap={14}>
                {items.map((item) => (
                  <div key={item.key} className="pub-contact-item">
                    <span className="pub-icon-box">{item.icon}</span>
                    <div style={{ minWidth: 0 }}>
                      <span className="pub-contact-item__label">{item.label}</span>
                      {item.value}
                    </div>
                  </div>
                ))}
              </Flex>
            </Col>

            <Col xs={24} lg={15}>
              <Card className="surface-card" variant="borderless">
                <Typography.Title level={4} style={{ marginTop: 0 }}>{t('public.contact.form.title')}</Typography.Title>
                <Typography.Paragraph type="secondary">{t('public.contact.form.subtitle')}</Typography.Paragraph>
                <Form form={form} layout="vertical" requiredMark="optional" onFinish={onFinish} size="large">
                  <Row gutter={16}>
                    <Col xs={24} md={12}>
                      <Form.Item
                        name="name"
                        label={t('public.contact.form.name')}
                        rules={[
                          { required: true, whitespace: true, message: t('public.contact.form.nameRequired') },
                          { min: 2, message: t('public.contact.form.nameShort') },
                          { max: 100, message: t('public.contact.form.nameLong') },
                        ]}
                      >
                        <Input autoComplete="name" placeholder={t('public.contact.form.namePlaceholder')} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item
                        name="email"
                        label={t('public.contact.form.email')}
                        rules={[
                          { required: true, message: t('public.contact.form.emailRequired') },
                          { type: 'email', message: t('public.contact.form.emailInvalid') },
                        ]}
                      >
                        <Input type="email" autoComplete="email" dir="ltr" placeholder="name@example.com" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item
                        name="phone"
                        label={t('public.contact.form.phone')}
                        rules={[{ pattern: PHONE_PATTERN, message: t('public.contact.form.phoneInvalid') }]}
                      >
                        <Input type="tel" autoComplete="tel" dir="ltr" placeholder="+94 77 123 4567" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="service" label={t('public.contact.form.service')}>
                        <Select
                          allowClear
                          placeholder={t('public.contact.form.servicePlaceholder')}
                          options={SERVICES.map((s) => ({ value: s.value, label: t(s.label) }))}
                        />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item
                        name="message"
                        label={t('public.contact.form.message')}
                        rules={[
                          { required: true, whitespace: true, message: t('public.contact.form.messageRequired') },
                          { min: 10, message: t('public.contact.form.messageShort') },
                        ]}
                      >
                        <Input.TextArea rows={5} maxLength={1000} showCount placeholder={t('public.contact.form.messagePlaceholder')} />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Button type="primary" htmlType="submit" icon={<SendOutlined />} shape="round">
                    {t('public.contact.form.submit')}
                  </Button>
                </Form>
              </Card>
            </Col>
          </Row>
        </div>
      </section>
    </div>
  );
}
