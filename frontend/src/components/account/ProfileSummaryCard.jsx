import { Button, Typography } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import DoctorAvatar from '../common/DoctorAvatar';
import { formatDate, fullName } from '../../utils/format';
import { ageFrom } from './profileUtils';

// Header card of the patient profile, styled like the doctor profile's: avatar, name, contact
// line, the "Patient account" badge and the Edit link, with age and member-since figures.
export default function ProfileSummaryCard({ patient, onEdit, editing }) {
  const { t } = useTranslation();
  const age = ageFrom(patient.dateOfBirth);

  const stats = [
    { key: 'age', value: age != null ? String(age) : '—', label: t('account.profile.age') },
    {
      key: 'since',
      value: patient.createdAt ? formatDate(patient.createdAt, 'MMM YYYY') : '—',
      label: t('account.profile.memberSinceLabel'),
    },
  ];

  return (
    <div className="gradient-banner patient-profile__hero" data-testid="profile-summary">
      <div className="patient-profile__photo">
        <DoctorAvatar person={patient} size={68} />
      </div>
      <div className="patient-profile__identity">
        <Typography.Title level={4} className="patient-profile__name">{fullName(patient)}</Typography.Title>
        <Typography.Text type="secondary" className="patient-profile__meta">
          <span className="text-ltr">{patient.email}</span>
          {patient.address && <> · {patient.address}</>}
        </Typography.Text>
        <div className="patient-profile__badges">
          <span className="patient-profile__chip">
            <UserOutlined aria-hidden="true" />
            {t('account.profile.patientBadge')}
          </span>
          {!editing && (
            <Button type="link" onClick={onEdit} className="patient-profile__edit-link">
              {t('account.profile.edit')}
            </Button>
          )}
        </div>
      </div>
      <div className="patient-profile__stats">
        {stats.map((stat) => (
          <div key={stat.key} className="patient-profile__stat">
            <div className="patient-profile__stat-value">{stat.value}</div>
            <div className="patient-profile__stat-label">{stat.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
