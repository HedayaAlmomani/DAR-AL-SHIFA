import { Button, Card, Col, Divider, Flex, Row, Typography } from 'antd';
import { CalendarOutlined, EditOutlined, EnvironmentOutlined, GiftOutlined, PhoneOutlined, UserOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { formatDate, fullName } from '../../utils/format';
import { ageFrom, dobToDay } from './profileUtils';

function InfoItem({ icon, label, children, empty }) {
  return (
    <div className="patient-profile__info">
      <span className="patient-profile__info-icon" aria-hidden="true">{icon}</span>
      <div className="patient-profile__info-body">
        <span className="patient-profile__info-label">{label}</span>
        <span className={`patient-profile__info-value${empty ? ' is-empty' : ''}`}>{children}</span>
      </div>
    </div>
  );
}

// Read-only "Personal Information" of the patient profile. The login email sits in the Account card.
export default function PersonalInfoCard({ patient, onEdit }) {
  const { t } = useTranslation();
  const dob = dobToDay(patient.dateOfBirth);
  const age = ageFrom(patient.dateOfBirth);
  const none = t('account.profile.notProvided');

  const items = [
    // Name and address are typed by the patient, often in English: <bdi> keeps their own direction in Arabic.
    { key: 'name', icon: <UserOutlined />, label: t('account.profile.name'), value: fullName(patient) && <bdi>{fullName(patient)}</bdi> },
    { key: 'phone', icon: <PhoneOutlined />, label: t('account.profile.phone'), value: patient.phone && <span className="text-ltr">{patient.phone}</span> },
    { key: 'dob', icon: <CalendarOutlined />, label: t('account.profile.dateOfBirth'), value: dob && formatDate(dob, 'DD MMMM YYYY') },
    { key: 'age', icon: <GiftOutlined />, label: t('account.profile.age'), value: age != null && t('account.profile.years', { count: age }) },
    { key: 'address', icon: <EnvironmentOutlined />, label: t('account.profile.address'), value: patient.address && <bdi>{patient.address}</bdi>, wide: true },
  ];

  return (
    <Card className="surface-card patient-profile__main-card">
      <div className="patient-profile__section-head">
        <Typography.Title level={5}>{t('account.profile.personalInfo')}</Typography.Title>
        <Typography.Text type="secondary">{t('account.profile.personalInfoHint')}</Typography.Text>
      </div>
      <Row gutter={[12, 12]}>
        {items.map((item) => (
          <Col key={item.key} xs={24} sm={item.wide ? 24 : 12}>
            <InfoItem icon={item.icon} label={item.label} empty={!item.value}>
              {item.value || none}
            </InfoItem>
          </Col>
        ))}
      </Row>
      <div className="patient-profile__footer">
        <Divider />
        <Flex justify="end">
          <Button type="primary" icon={<EditOutlined />} onClick={onEdit}>
            {t('account.profile.edit')}
          </Button>
        </Flex>
      </div>
    </Card>
  );
}
