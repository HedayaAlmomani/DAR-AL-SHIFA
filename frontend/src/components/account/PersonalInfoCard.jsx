import { Button, Card, Col, Flex, Row, Typography, theme } from 'antd';
import { CalendarOutlined, EditOutlined, EnvironmentOutlined, GiftOutlined, MailOutlined, PhoneOutlined, UserOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { formatDate, fullName } from '../../utils/format';
import { ageFrom, dobToDay } from './profileUtils';

function InfoItem({ icon, label, children, empty }) {
  const { token } = theme.useToken();
  return (
    <Flex
      gap={14}
      align="center"
      style={{ padding: 14, borderRadius: token.borderRadiusLG, border: `1px solid ${token.colorBorderSecondary}`, height: '100%' }}
    >
      <span
        style={{
          width: 40,
          height: 40,
          flexShrink: 0,
          borderRadius: 12,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 18,
          color: token.colorPrimary,
          background: token.colorPrimaryBg,
        }}
      >
        {icon}
      </span>
      <div style={{ minWidth: 0 }}>
        <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>{label}</Typography.Text>
        <Typography.Text strong={!empty} type={empty ? 'secondary' : undefined} style={{ wordBreak: 'break-word' }}>
          {children}
        </Typography.Text>
      </div>
    </Flex>
  );
}

// Read-only "Personal Information" grid of the patient profile.
export default function PersonalInfoCard({ patient, onEdit }) {
  const { t } = useTranslation();
  const dob = dobToDay(patient.dateOfBirth);
  const age = ageFrom(patient.dateOfBirth);
  const none = t('account.profile.notProvided');

  const items = [
    { key: 'name', icon: <UserOutlined />, label: t('account.profile.name'), value: fullName(patient) },
    { key: 'email', icon: <MailOutlined />, label: t('account.profile.email'), value: patient.email && <span className="text-ltr">{patient.email}</span> },
    { key: 'phone', icon: <PhoneOutlined />, label: t('account.profile.phone'), value: patient.phone && <span className="text-ltr">{patient.phone}</span> },
    { key: 'dob', icon: <CalendarOutlined />, label: t('account.profile.dateOfBirth'), value: dob && formatDate(dob, 'DD MMMM YYYY') },
    { key: 'age', icon: <GiftOutlined />, label: t('account.profile.age'), value: age != null && t('account.profile.years', { count: age }) },
    { key: 'address', icon: <EnvironmentOutlined />, label: t('account.profile.address'), value: patient.address },
  ];

  return (
    <Card
      className="surface-card"
      title={t('account.profile.personalInfo')}
      extra={
        <Button type="link" icon={<EditOutlined />} onClick={onEdit} style={{ paddingInline: 0 }}>
          {t('account.profile.edit')}
        </Button>
      }
      style={{ height: '100%' }}
    >
      <Typography.Paragraph type="secondary" style={{ marginTop: -4 }}>{t('account.profile.personalInfoHint')}</Typography.Paragraph>
      <Row gutter={[14, 14]}>
        {items.map((item) => (
          <Col key={item.key} xs={24} md={12}>
            <InfoItem icon={item.icon} label={item.label} empty={!item.value}>
              {item.value || none}
            </InfoItem>
          </Col>
        ))}
      </Row>
    </Card>
  );
}
